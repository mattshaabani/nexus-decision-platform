"""Tests for retrain trigger policy."""

import numpy as np

from nexus.domain.monitoring import MonitoringReport, monitor_scores
from nexus.domain.retrain_policy import evaluate_retrain_triggers


def test_no_retrain_when_stable():
    rng = np.random.default_rng(0)
    base = rng.normal(600, 40, 400)
    live = rng.normal(600, 40, 400)
    report = monitor_scores(baseline_scores=base, live_scores=live, psi_threshold=0.25)
    decision = evaluate_retrain_triggers(report, psi_trigger=0.25)
    assert decision.should_retrain is False
    assert decision.reasons == ()


def test_retrain_on_high_psi():
    rng = np.random.default_rng(1)
    base = rng.normal(600, 20, 400)
    live = rng.normal(720, 20, 400)
    report = monitor_scores(baseline_scores=base, live_scores=live, psi_threshold=0.05)
    decision = evaluate_retrain_triggers(report, psi_trigger=0.05)
    assert decision.should_retrain is True
    assert any("PSI" in r for r in decision.reasons)


def test_trigger_reasons_do_not_duplicate_monitoring_alerts():
    report = MonitoringReport(
        psi_score=0.4,
        gini_live=0.2,
        brier_live=0.1,
        gini_baseline=0.5,
        n_live=100,
        alerts=(
            "PSI 0.4000 > 0.2",
            "Gini drop 0.3000 > 0.05 (baseline=0.5000, live=0.2000)",
        ),
    )

    decision = evaluate_retrain_triggers(report)

    assert decision.should_retrain is True
    assert len(decision.reasons) == 2
    assert decision.reasons[0].startswith("PSI ")
    assert decision.reasons[1].startswith("Gini drop ")


def test_stricter_monitoring_alert_still_triggers_retrain():
    alert = "PSI 0.1500 > 0.1"
    report = MonitoringReport(
        psi_score=0.15,
        gini_live=0.0,
        brier_live=0.0,
        gini_baseline=None,
        n_live=100,
        alerts=(alert,),
    )

    decision = evaluate_retrain_triggers(report, psi_trigger=0.2)

    assert decision.should_retrain is True
    assert decision.reasons == (alert,)