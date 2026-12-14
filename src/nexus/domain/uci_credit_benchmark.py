"""Feature definitions and training-serving transforms for the UCI benchmark."""

from __future__ import annotations

import numpy as np
import pandas as pd

RAW_FEATURES = (
    "LIMIT_BAL",
    "PAY_0",
    "PAY_2",
    "PAY_3",
    "PAY_4",
    "PAY_5",
    "PAY_6",
    "BILL_AMT1",
    "BILL_AMT2",
    "BILL_AMT3",
    "BILL_AMT4",
    "BILL_AMT5",
    "BILL_AMT6",
    "PAY_AMT1",
    "PAY_AMT2",
    "PAY_AMT3",
    "PAY_AMT4",
    "PAY_AMT5",
    "PAY_AMT6",
)
STATUS_FEATURES = ("PAY_0", "PAY_2", "PAY_3", "PAY_4", "PAY_5", "PAY_6")
BILL_FEATURES = tuple(f"BILL_AMT{i}" for i in range(1, 7))
PAYMENT_FEATURES = tuple(f"PAY_AMT{i}" for i in range(1, 7))
DERIVED_FEATURES = (
    "DELINQUENCY_MONTHS_6M",
    "WORST_DELINQUENCY_6M",
    "RECENT_DELINQUENCY_FLAG",
    "AVG_BILL_TO_LIMIT_6M",
    "MAX_BILL_TO_LIMIT_6M",
    "AVG_LOG_PAYMENT_TO_BILL_6M",
)
MODEL_FEATURES = RAW_FEATURES + DERIVED_FEATURES


def engineer_features(frame: pd.DataFrame) -> pd.DataFrame:
    """Create decision-time behavior features from the six-month history."""
    missing = sorted(set(RAW_FEATURES) - set(frame.columns))
    if missing:
        raise ValueError(f"Benchmark input is missing required features: {missing}")

    engineered = frame.loc[:, list(RAW_FEATURES)].astype(float).copy()
    statuses = frame.loc[:, list(STATUS_FEATURES)].to_numpy(dtype=float)
    bills = frame.loc[:, list(BILL_FEATURES)].to_numpy(dtype=float)
    payments = frame.loc[:, list(PAYMENT_FEATURES)].to_numpy(dtype=float)
    limits = frame["LIMIT_BAL"].to_numpy(dtype=float)
    bill_to_limit = np.divide(
        bills,
        limits[:, None],
        out=np.zeros_like(bills),
        where=limits[:, None] > 0,
    )
    engineered["DELINQUENCY_MONTHS_6M"] = (statuses > 0).sum(axis=1)
    engineered["WORST_DELINQUENCY_6M"] = np.maximum(statuses, 0).max(axis=1)
    engineered["RECENT_DELINQUENCY_FLAG"] = (frame["PAY_0"].to_numpy() > 0).astype(int)
    engineered["AVG_BILL_TO_LIMIT_6M"] = bill_to_limit.mean(axis=1)
    engineered["MAX_BILL_TO_LIMIT_6M"] = bill_to_limit.max(axis=1)

    positive_bill = bills > 0
    payment_to_bill = np.divide(
        payments,
        bills,
        out=np.zeros_like(payments),
        where=positive_bill,
    )
    logged_ratio = np.log1p(np.maximum(payment_to_bill, 0.0))
    ratio_count = positive_bill.sum(axis=1)
    engineered["AVG_LOG_PAYMENT_TO_BILL_6M"] = np.divide(
        (logged_ratio * positive_bill).sum(axis=1),
        ratio_count,
        out=np.zeros(len(frame), dtype=float),
        where=ratio_count > 0,
    )
    return engineered.loc[:, list(MODEL_FEATURES)]
