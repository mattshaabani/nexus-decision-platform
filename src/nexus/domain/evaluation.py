"""Evaluation metrics and OOT split helpers — pure domain."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score


def gini_coefficient(y_true: np.ndarray, y_score: np.ndarray) -> float:
    """Gini = 2 * AUC - 1."""
    y_true = np.asarray(y_true).ravel()
    y_score = np.asarray(y_score).ravel()
    if len(np.unique(y_true)) < 2:
        return 0.0
    auc = roc_auc_score(y_true, y_score)
    return float(2.0 * auc - 1.0)


def brier_score(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    y_true = np.asarray(y_true, dtype=float).ravel()
    y_prob = np.asarray(y_prob, dtype=float).ravel()
    return float(np.mean((y_prob - y_true) ** 2))


def psi(expected: np.ndarray, actual: np.ndarray, n_bins: int = 10) -> float:
    """Population Stability Index between two score distributions."""
    expected = np.asarray(expected, dtype=float)
    actual = np.asarray(actual, dtype=float)
    breakpoints = np.unique(np.quantile(expected, np.linspace(0, 1, n_bins + 1)))
    breakpoints[0] = -np.inf
    breakpoints[-1] = np.inf

    def _share(x: np.ndarray) -> np.ndarray:
        counts = np.histogram(x, bins=breakpoints)[0].astype(float)
        shares = (counts + 0.5) / (counts.sum() + 0.5 * len(counts))
        return shares

    e, a = _share(expected), _share(actual)
    return float(np.sum((a - e) * np.log(a / e)))


@dataclass(frozen=True)
class EvalResult:
    gini: float
    brier: float
    n_obs: int
    n_persons: int | None = None


def evaluate_predictions(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    person_ids: np.ndarray | None = None,
) -> EvalResult:
    """Core metrics. If person_ids given, n_persons is reported (person-level honesty)."""
    y_true = np.asarray(y_true)
    y_prob = np.asarray(y_prob)
    n_persons = None
    if person_ids is not None:
        n_persons = int(len(np.unique(person_ids)))
    return EvalResult(
        gini=gini_coefficient(y_true, y_prob),
        brier=brier_score(y_true, y_prob),
        n_obs=int(len(y_true)),
        n_persons=n_persons,
    )


def out_of_time_split(
    df: pd.DataFrame,
    time_col: str,
    *,
    train_end: str | pd.Timestamp,
    oot_start: str | pd.Timestamp,
    oot_end: str | pd.Timestamp | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Temporal train / OOT split with optional embargo (gap between train_end and oot_start)."""
    t = pd.to_datetime(df[time_col])
    train_end = pd.Timestamp(train_end)
    oot_start = pd.Timestamp(oot_start)
    train = df[t <= train_end].copy()
    oot_mask = t >= oot_start
    if oot_end is not None:
        oot_mask &= t <= pd.Timestamp(oot_end)
    oot = df[oot_mask].copy()
    return train, oot


@dataclass(frozen=True)
class SplitOverlap:
    n_train_persons: int
    n_oot_persons: int
    n_overlap_persons: int
    overlap_rate_oot: float  # overlap / oot persons


def person_split_overlap(
    train_person_ids: np.ndarray,
    oot_person_ids: np.ndarray,
) -> SplitOverlap:
    train_set = set(np.asarray(train_person_ids).tolist())
    oot_set = set(np.asarray(oot_person_ids).tolist())
    overlap = train_set & oot_set
    n_oot = len(oot_set) or 1
    return SplitOverlap(
        n_train_persons=len(train_set),
        n_oot_persons=len(oot_set),
        n_overlap_persons=len(overlap),
        overlap_rate_oot=len(overlap) / n_oot,
    )



@dataclass(frozen=True)
class BootstrapGini:
    point: float
    low: float
    high: float
    n_boot: int
    n_persons: int


def bootstrap_gini_person_clustered(
    y_true: np.ndarray,
    y_score: np.ndarray,
    person_ids: np.ndarray,
    *,
    n_boot: int = 400,
    alpha: float = 0.05,
    seed: int = 42,
) -> BootstrapGini:
    """Resample *persons* with replacement, keep all of each person's rows."""
    y_true = np.asarray(y_true).ravel()
    y_score = np.asarray(y_score).ravel()
    person_ids = np.asarray(person_ids)
    rng = np.random.default_rng(seed)

    persons = np.unique(person_ids)
    ginis: list[float] = []
    for _ in range(n_boot):
        sample_persons = rng.choice(persons, size=len(persons), replace=True)
        mask = np.isin(person_ids, sample_persons)
        # weight rows by how often their person was drawn
        counts = {
            p: c
            for p, c in zip(
                *np.unique(sample_persons, return_counts=True),
                strict=True,
            )
        }
        idx = np.where(mask)[0]
        if len(idx) == 0:
            continue
        reps = np.array([counts[person_ids[i]] for i in idx], dtype=int)
        y_b = np.repeat(y_true[idx], reps)
        s_b = np.repeat(y_score[idx], reps)
        if len(np.unique(y_b)) < 2:
            continue
        ginis.append(gini_coefficient(y_b, s_b))

    if not ginis:
        g = gini_coefficient(y_true, y_score)
        return BootstrapGini(point=g, low=g, high=g, n_boot=0, n_persons=len(persons))

    arr = np.asarray(ginis, dtype=float)
    low, high = np.quantile(arr, [alpha / 2, 1 - alpha / 2])
    return BootstrapGini(
        point=gini_coefficient(y_true, y_score),
        low=float(low),
        high=float(high),
        n_boot=len(arr),
        n_persons=len(persons),
    )



@dataclass(frozen=True)
class PairedGiniDiff:
    delta: float  # challenger - champion
    low: float
    high: float
    n_boot: int
    significant: bool  # CI excludes 0


def paired_gini_diff_bootstrap(
    y_true: np.ndarray,
    score_challenger: np.ndarray,
    score_champion: np.ndarray,
    person_ids: np.ndarray,
    *,
    n_boot: int = 400,
    alpha: float = 0.05,
    seed: int = 42,
) -> PairedGiniDiff:
    y_true = np.asarray(y_true).ravel()
    score_challenger = np.asarray(score_challenger).ravel()
    score_champion = np.asarray(score_champion).ravel()
    person_ids = np.asarray(person_ids)
    rng = np.random.default_rng(seed)
    persons = np.unique(person_ids)

    deltas: list[float] = []
    for _ in range(n_boot):
        sample_persons = rng.choice(persons, size=len(persons), replace=True)
        counts = {
            p: c
            for p, c in zip(
                *np.unique(sample_persons, return_counts=True),
                strict=True,
            )
        }
        idx = np.where(np.isin(person_ids, sample_persons))[0]
        if len(idx) == 0:
            continue
        reps = np.array([counts[person_ids[i]] for i in idx], dtype=int)
        y_b = np.repeat(y_true[idx], reps)
        if len(np.unique(y_b)) < 2:
            continue
        g_ch = gini_coefficient(y_b, np.repeat(score_challenger[idx], reps))
        g_cm = gini_coefficient(y_b, np.repeat(score_champion[idx], reps))
        deltas.append(g_ch - g_cm)

    point = gini_coefficient(y_true, score_challenger) - gini_coefficient(
        y_true, score_champion
    )
    if not deltas:
        return PairedGiniDiff(
            delta=point, low=point, high=point, n_boot=0, significant=False
        )

    arr = np.asarray(deltas, dtype=float)
    low, high = np.quantile(arr, [alpha / 2, 1 - alpha / 2])
    return PairedGiniDiff(
        delta=float(point),
        low=float(low),
        high=float(high),
        n_boot=len(arr),
        significant=bool((low > 0) or (high < 0)),
    )