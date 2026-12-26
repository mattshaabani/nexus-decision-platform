"""Out-of-time diagnostics by training membership and decision band."""

from dataclasses import dataclass

import numpy as np

from nexus.domain.evaluation import brier_score, gini_coefficient
from nexus.domain.models import DecisionOutcome
from nexus.domain.monitoring import expected_calibration_error
from nexus.domain.policy import PolicyConfig, classify_probability


@dataclass(frozen=True)
class CohortMetrics:
    group: str
    applications: int
    people: int
    defaults: int
    predicted: float | None
    observed: float | None
    gini: float | None
    brier: float | None
    baseline_brier: float | None
    ece: float | None


def evaluate_cohorts(
    *,
    training_people: np.ndarray,
    training_labels: np.ndarray,
    people: np.ndarray,
    labels: np.ndarray,
    probabilities: np.ndarray,
    policy: PolicyConfig,
) -> list[CohortMetrics]:
    """Weight each application equally. Use training prevalence as the constant prediction."""
    for ids, y in ((training_people, training_labels), (people, labels)):
        if ids.ndim != 1 or y.shape != ids.shape or not len(ids):
            raise ValueError("Expected paired nonempty person and outcome vectors")
        if not np.isin(y, [0, 1]).all():
            raise ValueError("Expected binary outcomes")
    if (
        probabilities.shape != labels.shape
        or not ((probabilities >= 0) & (probabilities <= 1)).all()
    ):
        raise ValueError("Expected one probability in [0, 1] per outcome")

    baseline = float(training_labels.mean())
    returning = np.isin(people, training_people)
    outcomes = np.array([classify_probability(p, policy).value for p in probabilities])
    groups = [
        ("all", np.ones(len(labels), dtype=bool)),
        ("unseen in training", ~returning),
        ("seen in training", returning),
        *((band.value, outcomes == band.value) for band in DecisionOutcome),
    ]
    rows = []
    for group, mask in groups:
        y, p = labels[mask], probabilities[mask]
        rows.append(
            CohortMetrics(
                group=group,
                applications=len(y),
                people=len(np.unique(people[mask])),
                defaults=int(y.sum()),
                predicted=float(p.mean()) if len(y) else None,
                observed=float(y.mean()) if len(y) else None,
                gini=gini_coefficient(y, p) if len(np.unique(y)) == 2 else None,
                brier=brier_score(y, p) if len(y) else None,
                baseline_brier=brier_score(y, np.full(len(y), baseline)) if len(y) else None,
                ece=expected_calibration_error(y, p) if len(y) else None,
            )
        )
    return rows


def render_cohorts(rows: list[CohortMetrics]) -> str:
    def number(value: float | None) -> str:
        return "N/A" if value is None else f"{value:.4f}"

    lines = [
        "## Synthetic out-of-time diagnostics",
        "",
        "Applications have equal weight. The baseline predicts the training default rate.",
        "Training membership and policy outcome are separate breakdowns. People may span bands.",
        "Small groups give unstable estimates. Gini requires both outcome classes.",
        "",
        "| Group | Applications | People | Defaults | Mean PD | Default rate | "
        "Gini | Brier | Baseline Brier | ECE |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for row in rows:
        scores = [row.predicted, row.observed, row.gini, row.brier, row.baseline_brier, row.ece]
        lines.append(
            f"| {row.group} | {row.applications} | {row.people} | {row.defaults} | "
            + " | ".join(map(number, scores))
            + " |"
        )
    return "\n".join(lines) + "\n"
