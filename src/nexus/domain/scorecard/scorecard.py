"""Sign-constrained logistic scorecard + PDO scaling + reason codes."""

from __future__ import annotations

from dataclasses import dataclass, field
from itertools import pairwise

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit

from nexus.domain.scorecard.binning import BinningResult, fit_woe_bins


@dataclass(frozen=True)
class ScorecardResult:
    """One scored observation."""

    score: float
    probability: float
    reason_codes: tuple[str, ...]

@dataclass
class Scorecard:
    """Fitted WoE logistic scorecard with PDO scaling."""

    features: tuple[str, ...]
    binnings: dict[str, BinningResult]
    coefficients: dict[str, float]  # feature → beta
    intercept: float
    # PDO scaling
    base_score: float = 600.0
    pdo: float = 20.0  # points to double the odds
    base_odds: float = 50.0  # odds at base_score

    # derived
    factor: float = field(init=False)
    offset: float = field(init=False)

    def __post_init__(self) -> None:
        # score = offset - factor * log(odds)
        # factor = pdo / log(2)
        object.__setattr__(self, "factor", self.pdo / np.log(2))
        object.__setattr__(
            self,
            "offset",
            self.base_score - self.factor * np.log(self.base_odds),
        )

    def _woe_matrix(self, df: pd.DataFrame) -> np.ndarray:
        cols = []
        for f in self.features:
            cols.append(self.binnings[f].transform(df[f]))
        return np.column_stack(cols)

    def predict_proba(self, df: pd.DataFrame) -> np.ndarray:
        """P(bad) for each row."""
        return self._probabilities(self._woe_matrix(df))

    def _probabilities(self, X: np.ndarray) -> np.ndarray:
        logits = self.intercept + X @ np.array([self.coefficients[f] for f in self.features])
        return np.asarray(expit(logits), dtype=float)

    def score(self, df: pd.DataFrame) -> np.ndarray:
        """Scaled score (higher = better / lower risk)."""
        return self._scaled(self.predict_proba(df))

    def _scaled(self, p: np.ndarray) -> np.ndarray:
        # avoid 0/1
        p = np.clip(p, 1e-6, 1 - 1e-6)
        odds = (1 - p) / p  # good:bad
        return np.asarray(self.offset + self.factor * np.log(odds), dtype=float)

    def reason_codes(self, row: pd.Series, top_k: int = 3) -> tuple[str, ...]:
        """Top-k adverse drivers with human-readable codes."""
        return self._reasons(self._woe_matrix(row.to_frame().T)[0], top_k)

    def _reasons(self, values: np.ndarray, top_k: int) -> tuple[str, ...]:
        contribs: list[tuple[str, float]] = []
        for f, woe in zip(self.features, values, strict=True):
            beta = self.coefficients[f]
            # higher beta*woe → higher P(bad) → more adverse
            contribs.append((f, beta * woe))
        contribs.sort(key=lambda t: t[1], reverse=True)
        codes: list[str] = []
        for name, contrib in contribs[:top_k]:
            if contrib <= 0:
                continue  # skip non-adverse
            label = self._reason_label(name)
            codes.append(f"RC:{label}")
        return tuple(codes)

    def _reason_label(self, name: str) -> str:
        """Only describe a direction supported by the fitted log-odds curve."""
        if name == "age":
            return "AGE_BAND"
        if name not in ("income", "utilisation"):
            return name.upper()
        # Binning learns either direction. A positive contribution alone does
        # not tell us whether the applicant is at the low or high end.
        beta = self.coefficients[name]
        effects = [beta * b.woe for b in self.binnings[name].bins]
        if name == "income":
            effects.reverse()
        if effects[0] < effects[-1] and all(a <= b for a, b in pairwise(effects)):
            return "LOW_INCOME" if name == "income" else "HIGH_UTILISATION"
        return name.upper() + "_BAND"

    def score_one(self, row: pd.Series, top_k: int = 3) -> ScorecardResult:
        matrix = self._woe_matrix(row.to_frame().T)
        probabilities = self._probabilities(matrix)
        sc = float(self._scaled(probabilities)[0])
        pr = float(probabilities[0])
        rc = self._reasons(matrix[0], top_k)
        return ScorecardResult(score=sc, probability=pr, reason_codes=rc)

def fit_scorecard(
    df: pd.DataFrame,
    target: str,
    features: list[str],
    *,
    max_bins: int = 10,
    min_bin_size: int = 50,
    base_score: float = 600.0,
    pdo: float = 20.0,
    base_odds: float = 50.0,
    C: float = 1.0,
) -> Scorecard:
    """Fit a WoE logistic scorecard with non-negative coefficients.

    Sign constraint: after WoE transform, coefficients are forced ≥ 0
    during fitting so higher WoE (more bad-like) always increases P(bad).
    """
    y = df[target].astype(int).to_numpy(dtype=int)

    binnings: dict[str, BinningResult] = {}
    woe_cols = {}
    for f in features:
        br = fit_woe_bins(
            f, df[f], y, max_bins=max_bins, min_bin_size=min_bin_size, monotonic=True
        )
        binnings[f] = br
        woe_cols[f] = br.transform(df[f])

    X = np.column_stack([woe_cols[f] for f in features])
    raw_coef, intercept = _fit_sign_constrained_logistic(X, y, C=C)
    coefs = {
        f: float(c) for f, c in zip(features, raw_coef, strict=True)
    }

    return Scorecard(
        features=tuple(features),
        binnings=binnings,
        coefficients=coefs,
        intercept=intercept,
        base_score=base_score,
        pdo=pdo,
        base_odds=base_odds,
    )


def _fit_sign_constrained_logistic(
    X: np.ndarray,
    y: np.ndarray,
    *,
    C: float,
) -> tuple[np.ndarray, float]:
    """Optimize logistic loss with non-negative coefficients and free intercept."""
    n_rows, n_features = X.shape

    def objective(parameters: np.ndarray) -> tuple[float, np.ndarray]:
        coefficients = parameters[:n_features]
        intercept = parameters[n_features]
        logits = X @ coefficients + intercept
        probabilities = expit(logits)
        loss = np.mean(np.logaddexp(0.0, logits) - y * logits)
        loss += np.dot(coefficients, coefficients) / (2.0 * C * n_rows)
        residual = probabilities - y
        gradient = np.empty(n_features + 1, dtype=float)
        gradient[:n_features] = X.T @ residual / n_rows
        gradient[:n_features] += coefficients / (C * n_rows)
        gradient[n_features] = residual.mean()
        return float(loss), gradient

    result = minimize(
        objective,
        np.zeros(n_features + 1, dtype=float),
        method="L-BFGS-B",
        jac=True,
        bounds=[(0.0, None)] * n_features + [(None, None)],
        options={"maxiter": 1000, "ftol": 1e-12},
    )
    if not result.success:
        raise RuntimeError(f"Constrained logistic fit failed: {result.message}")
    return result.x[:n_features], float(result.x[n_features])