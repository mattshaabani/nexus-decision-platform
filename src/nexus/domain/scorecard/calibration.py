"""Intercept-only recalibration for an independently labelled time window."""

from dataclasses import replace

import numpy as np
import pandas as pd
from scipy.optimize import brentq
from scipy.special import expit, logit

from nexus.domain.scorecard.scorecard import Scorecard


def calibrate_intercept(model: Scorecard, window: pd.DataFrame, target: str) -> Scorecard:
    """Match mean predicted risk to calibration prevalence, preserving feature weights."""
    y = window[target].to_numpy()
    if not np.isin(y, [0, 1]).all() or len(np.unique(y)) != 2:
        raise ValueError("Calibration requires binary outcomes with both classes present")
    p = model.predict_proba(window)
    if not ((p > 0) & (p < 1)).all():
        raise ValueError("Calibration requires finite probabilities strictly between zero and one")
    logits = logit(p)
    rate = float(y.mean())
    center = float(logit(rate))
    shift = brentq(
        lambda delta: float(expit(logits + delta).mean()) - rate,
        center - float(logits.max()) - 1,
        center - float(logits.min()) + 1,
    )
    return replace(model, intercept=model.intercept + shift)
