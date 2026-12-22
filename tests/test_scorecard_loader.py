import hashlib
import pickle
from pathlib import Path

import pandas as pd
import pytest

from nexus.adapters.champion_store import ChampionStore
from nexus.adapters.scorecard_loader import ScorecardLoader
from nexus.domain.scorecard import fit_scorecard


def _scorecard(seed: int):
    rows = pd.DataFrame(
        {
            "income": [20_000 + seed, 30_000, 40_000, 50_000, 60_000, 70_000],
            "age": [20, 25, 30, 35, 40, 45],
            "utilisation": [0.9, 0.7, 0.5, 0.4, 0.2, 0.1],
            "default": [1, 1, 0, 1, 0, 0],
        }
    )
    return fit_scorecard(
        rows,
        "default",
        ["income", "age", "utilisation"],
        min_bin_size=1,
        max_bins=2,
    )


def test_loader_refreshes_cached_model_after_champion_promotion(tmp_path: Path):
    baseline_path = tmp_path / "scorecard_baseline.pkl"
    baseline_path.write_bytes(pickle.dumps(_scorecard(0)))
    registry = ChampionStore(tmp_path / "champion.json")
    loader = ScorecardLoader(registry, baseline_path, "baseline")

    baseline = loader.load_current()
    artifact = pickle.dumps(_scorecard(1))
    digest = hashlib.sha256(artifact).hexdigest()
    (tmp_path / "scorecard_candidate.pkl").write_bytes(artifact)
    registry.set("candidate", {"gini": 0.5}, artifact_hash=digest)

    promoted = loader.load_current()

    assert promoted.model_version == "candidate"
    assert promoted.artifact_sha256 == digest
    assert promoted.scorecard is not baseline.scorecard


def test_registered_champion_missing_artifact_fails_instead_of_falling_back(
    tmp_path: Path,
):
    baseline_path = tmp_path / "scorecard_baseline.pkl"
    baseline_path.write_bytes(pickle.dumps(_scorecard(0)))
    registry = ChampionStore(tmp_path / "champion.json")
    registry.set("missing", {"gini": 0.5}, artifact_hash="0" * 64)

    with pytest.raises(FileNotFoundError, match="missing"):
        ScorecardLoader(registry, baseline_path, "baseline").load_current()


def test_registered_champion_hash_mismatch_fails_closed(tmp_path: Path):
    baseline_path = tmp_path / "scorecard_baseline.pkl"
    baseline_path.write_bytes(pickle.dumps(_scorecard(0)))
    artifact_path = tmp_path / "scorecard_candidate.pkl"
    artifact_path.write_bytes(pickle.dumps(_scorecard(1)))
    registry = ChampionStore(tmp_path / "champion.json")
    registry.set("candidate", {"gini": 0.5}, artifact_hash="0" * 64)

    with pytest.raises(ValueError, match="hash mismatch"):
        ScorecardLoader(registry, baseline_path, "baseline").load_current()
