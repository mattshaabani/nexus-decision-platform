"""Policies that decide whether a retrain candidate should be started."""

from __future__ import annotations

from dataclasses import dataclass

from nexus.domain.monitoring import MonitoringReport


@dataclass(frozen=True)
class RetrainDecision:
    should_retrain: bool
    reasons: tuple[str, ...]


def evaluate_retrain_triggers(
    report: MonitoringReport,
    *,
    psi_trigger: float = 0.20,
    gini_drop_trigger: float = 0.05,
) -> RetrainDecision:
    """Recommend retrain when live monitoring breaches policy thresholds.

    Uses MonitoringReport alerts plus explicit numeric checks so policy
    stays testable even if alert text changes.
    """
    reasons: list[str] = []

    psi_triggered = report.psi_score > psi_trigger
    gini_drop = (
        report.gini_baseline - report.gini_live
        if report.gini_baseline is not None
        else None
    )
    gini_triggered = (
        gini_drop is not None and gini_drop > gini_drop_trigger
    )

    if psi_triggered:
        reasons.append(
            f"PSI {report.psi_score:.4f} exceeds trigger {psi_trigger}"
        )

    if gini_triggered:
        assert gini_drop is not None
        reasons.append(
            f"Gini drop {gini_drop:.4f} exceeds trigger {gini_drop_trigger}"
        )

    # Also surface any monitoring alerts not already covered
    for alert in report.alerts:
        if psi_triggered and alert.startswith("PSI "):
            continue
        if gini_triggered and alert.startswith("Gini drop "):
            continue
        if alert not in reasons:
            reasons.append(alert)

    return RetrainDecision(
        should_retrain=len(reasons) > 0,
        reasons=tuple(reasons),
    )