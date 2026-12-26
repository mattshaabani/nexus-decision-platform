import numpy as np
import pytest

from nexus.domain.cohorts import evaluate_cohorts, render_cohorts
from nexus.domain.policy import PolicyConfig


def evaluate(**overrides):
    data = dict(
        training_people=np.array([1, 2, 1, 3]),
        training_labels=np.array([0, 0, 1, 0]),
        people=np.array([1, 1, 4, 5]),
        labels=np.array([0, 1, 1, 1]),
        probabilities=np.array([0.07, 0.08, 0.18, 0.5]),
        policy=PolicyConfig(),
    )
    return {row.group: row for row in evaluate_cohorts(**(data | overrides))}


def test_membership_and_thresholds():
    rows = evaluate()
    assert rows["all"].people == 3
    assert rows["all"].applications == 4
    assert rows["seen in training"].people == 1
    assert rows["seen in training"].gini == 1
    assert rows["unseen in training"].gini is None
    assert rows["unseen in training"].baseline_brier == pytest.approx(0.75**2)
    assert rows["unseen in training"].observed == 1
    assert rows["unseen in training"].predicted == pytest.approx(0.34)
    assert rows["approve"].applications == 1
    assert rows["refer"].applications == 1
    assert rows["decline"].applications == 2


def test_empty_groups_do_not_claim_perfect_calibration():
    rows = evaluate(probabilities=np.ones(4))
    assert rows["approve"].ece is None
    assert rows["refer"].brier is None
    assert "N/A" in render_cohorts(list(rows.values()))


@pytest.mark.parametrize(
    "bad",
    [
        {"probabilities": np.array([0, 1, np.nan, 0])},
        {"labels": np.array([0, 1, 2, 1])},
        {"training_labels": np.array([0, 1])},
        {"people": np.array([1])},
    ],
)
def test_bad_inputs(bad):
    with pytest.raises(ValueError):
        evaluate(**bad)
