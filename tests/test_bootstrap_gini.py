import numpy as np

from nexus.domain.evaluation import bootstrap_gini_person_clustered


def test_bootstrap_returns_interval():
    rng = np.random.default_rng(0)
    n = 400
    person_ids = rng.integers(0, 80, n)
    scores = rng.normal(0, 1, n)
    y = (scores + rng.normal(0, 0.5, n) > 0).astype(int)
    boot = bootstrap_gini_person_clustered(y, scores, person_ids, n_boot=50, seed=1)
    assert boot.n_persons == 80
    assert boot.low <= boot.point <= boot.high