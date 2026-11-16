import numpy as np

from nexus.domain.evaluation import person_split_overlap


def test_overlap_counts():
    train = np.array([1, 1, 2, 3])
    oot = np.array([3, 3, 4])
    ov = person_split_overlap(train, oot)
    assert ov.n_train_persons == 3
    assert ov.n_oot_persons == 2
    assert ov.n_overlap_persons == 1
    assert abs(ov.overlap_rate_oot - 0.5) < 1e-9