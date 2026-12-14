import numpy as np
import pandas as pd
import pytest

from nexus.domain.uci_credit_benchmark import RAW_FEATURES, engineer_features


def _raw_row(**overrides: float) -> pd.DataFrame:
    values = {feature: 0.0 for feature in RAW_FEATURES}
    values.update(overrides)
    return pd.DataFrame([values])


def test_engineer_features_uses_only_six_month_history():
    row = _raw_row(
        LIMIT_BAL=100,
        PAY_0=2,
        PAY_2=-1,
        BILL_AMT1=50,
        BILL_AMT2=100,
        PAY_AMT1=25,
        PAY_AMT2=50,
    )

    engineered = engineer_features(row).iloc[0]

    assert engineered["DELINQUENCY_MONTHS_6M"] == 1
    assert engineered["WORST_DELINQUENCY_6M"] == 2
    assert engineered["RECENT_DELINQUENCY_FLAG"] == 1
    assert engineered["AVG_BILL_TO_LIMIT_6M"] == pytest.approx(0.25)
    assert engineered["MAX_BILL_TO_LIMIT_6M"] == pytest.approx(1.0)
    assert engineered["AVG_LOG_PAYMENT_TO_BILL_6M"] == pytest.approx(np.log1p(0.5))


def test_engineer_features_handles_zero_limit_and_no_positive_bills():
    row = _raw_row(LIMIT_BAL=0, BILL_AMT1=-10, PAY_AMT1=50)

    engineered = engineer_features(row).iloc[0]

    assert engineered["AVG_BILL_TO_LIMIT_6M"] == 0
    assert engineered["MAX_BILL_TO_LIMIT_6M"] == 0
    assert engineered["AVG_LOG_PAYMENT_TO_BILL_6M"] == 0
    assert np.isfinite(engineered.to_numpy(dtype=float)).all()


def test_engineer_features_rejects_missing_raw_fields():
    with pytest.raises(ValueError, match="missing required features"):
        engineer_features(pd.DataFrame({"LIMIT_BAL": [10]}))
