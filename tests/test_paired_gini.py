import numpy as np

from nexus.domain.evaluation import paired_gini_diff_bootstrap


def test_paired_diff_near_zero_when_identical():
    rng = np.random.default_rng(0)
    n = 300
    pids = rng.integers(0, 60, n)
    scores = rng.normal(0, 1, n)
    y = (scores > 0).astype(int)
    d = paired_gini_diff_bootstrap(y, scores, scores, pids, n_boot=40, seed=1)
    assert abs(d.delta) < 1e-12
    assert not bool (d.significant)