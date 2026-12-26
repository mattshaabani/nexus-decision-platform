import numpy as np
import pandas as pd
import pytest

from nexus.domain.scorecard import fit_scorecard
from nexus.domain.scorecard.calibration import calibrate_intercept


def model_and_data():
    data = pd.DataFrame(
        {
            "feature": np.repeat([1, 2, 3, 4], 20),
            "default": np.concatenate([[1] * i + [0] * (20 - i) for i in [2, 5, 10, 15]]),
        }
    )
    model = fit_scorecard(data, "default", ["feature"], min_bin_size=10, max_bins=4)
    return model, data


def test_recalibration_preserves_order_reasons_and_original():
    model, data = model_and_data()
    original = model.predict_proba(data)
    window = data.assign(default=[0, 0, 0, 1] * 20)
    candidate = calibrate_intercept(model, window, "default")
    adjusted = candidate.predict_proba(window)
    assert adjusted.mean() == pytest.approx(0.25)
    assert not np.allclose(adjusted, original)
    np.testing.assert_array_equal(original, model.predict_proba(data))
    np.testing.assert_array_equal(np.argsort(original), np.argsort(adjusted))
    for _, row in data.drop_duplicates("feature").iterrows():
        assert candidate.score_one(row).reason_codes == model.score_one(row).reason_codes
        assert candidate.score_one(row).probability == pytest.approx(adjusted[row.name])


@pytest.mark.parametrize("value", [0, 1, 2, np.nan])
def test_invalid_calibration_labels(value):
    model, data = model_and_data()
    with pytest.raises(ValueError, match="binary outcomes"):
        calibrate_intercept(model, data.assign(default=value), "default")
