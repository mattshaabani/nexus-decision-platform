import runpy
import sys
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace

import pytest

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/run_scorecard_experiment.py"


def test_experiment_uses_policy_and_preserves_baseline(tmp_path, monkeypatch):
    experiment = runpy.run_path(str(SCRIPT))
    monkeypatch.chdir(tmp_path)
    Path("config").mkdir()
    Path("config/policy_v1.yaml").write_text(
        "approve_max_pd: 0.0\nrefer_max_pd: 1.0\npolicy_version: test-policy\n"
    )
    baseline = Path("artifacts/scorecard_scorecard-v0.1.0.pkl")
    baseline.parent.mkdir()
    baseline.write_bytes(b"existing")
    monkeypatch.setattr(sys, "argv", [str(SCRIPT), "--evaluate-only"])
    assert experiment["main"]() == 1
    assert list(baseline.parent.iterdir()) == [baseline]
    with pytest.raises(ValueError, match="Different model"):
        experiment["save_candidate"](baseline, b"other")
    logged = {}
    monkeypatch.setitem(
        sys.modules,
        "nexus.adapters.mlflow_registry",
        SimpleNamespace(
            start_run=lambda **kw: nullcontext(), log_scorecard_run=lambda **kw: logged.update(kw)
        ),
    )
    monkeypatch.setattr(sys, "argv", [str(SCRIPT)])
    assert experiment["main"]() == 1
    assert baseline.read_bytes() == b"existing"
    assert "four_fifths_ratio" not in logged["metrics"]
    assert "| unseen in training |" in logged["model_card_markdown"]
    assert "| approve | 0 | 0 | 0 | N/A" in logged["model_card_markdown"]
    assert not Path("artifacts/champion.json").exists()
    store = SqliteDecisionStore()
    rows = store.recent("local", 100)
    assert len(rows) == 20
    for row in rows:
        decision = store.get(row["decision_id"])
        assert decision.outcome.value == "refer"
        assert decision.policy_version == "test-policy"
        assert decision.model_artifact_sha256 == logged["gate"].candidate_artifact_hash
        assert decision.policy_config_sha256
