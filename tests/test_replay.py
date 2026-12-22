import numpy as np
import pandas as pd

from nexus.application.replay import replay_decision
from nexus.application.scoring import score_application
from nexus.domain.scorecard import fit_scorecard


def test_replay_stable():
    rng = np.random.default_rng(0)
    n = 120
    df = pd.DataFrame(
        {
            "income": rng.normal(50_000, 8_000, n),
            "age": rng.integers(25, 55, n),
            "utilisation": rng.uniform(0, 1, n),
            "default": rng.integers(0, 2, n),
        }
    )
    sc = fit_scorecard(df, "default", ["income", "age", "utilisation"], min_bin_size=10)
    d = score_application(
        sc,
        {"income": 48_000, "age": 40, "utilisation": 0.3},
        person_id="r1",
        model_version="v-test",
        model_artifact_sha256="a" * 64,
    )
    r = replay_decision(
        d, sc, mode="historical", model_version="v-test", model_artifact_sha256="a" * 64
    )
    assert abs(r.score_delta) < 1e-6
    assert r.outcome_changed is False
