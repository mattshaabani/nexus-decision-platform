"""Historical reconstruction and explicitly identified counterfactual replay."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import pandas as pd

from nexus.domain.models import Decision
from nexus.domain.policy import (
    PolicyConfig,
    apply_policy,
    policy_config_fingerprint,
)
from nexus.domain.scorecard.scorecard import Scorecard


ReplayMode = Literal["historical", "counterfactual"]


@dataclass(frozen=True)
class ReplayResult:
    mode: ReplayMode
    original: Decision
    model_version: str
    model_artifact_sha256: str
    policy_version: str
    policy_config_sha256: str
    replay_score: float
    replay_probability: float
    replay_outcome: str
    replay_expected_loss: float
    score_delta: float
    probability_delta: float
    outcome_changed: bool


def replay_decision(
    original: Decision,
    scorecard: Scorecard,
    *,
    mode: ReplayMode,
    model_version: str,
    model_artifact_sha256: str,
    policy: PolicyConfig | None = None,
    policy_version: str | None = None,
) -> ReplayResult:
    if mode == "historical":
        if (
            original.model_artifact_sha256 is None
            or original.feature_transform_version != "raw-features-v1"
            or original.model_version != model_version
            or original.model_artifact_sha256 != model_artifact_sha256
        ):
            raise ValueError("Historical model or feature-transform identity is unavailable")
        if not original.policy_config or original.policy_config_sha256 is None:
            raise ValueError("Historical policy configuration is unavailable")
        policy = PolicyConfig(**original.policy_config)
        resolved_policy_version = original.policy_version
        if policy_config_fingerprint(policy) != original.policy_config_sha256:
            raise ValueError("Stored historical policy configuration fingerprint is invalid")
    elif mode == "counterfactual":
        if policy is None or not policy_version:
            raise ValueError("Counterfactual replay requires an explicit current policy")
        resolved_policy_version = policy_version
    else:
        raise ValueError(f"Unsupported replay mode: {mode}")

    row_result = scorecard.score_one(pd.Series(original.features))
    pol = apply_policy(
        row_result.probability,
        ead=original.ead,
        config=policy,
        policy_version=resolved_policy_version,
    )
    return ReplayResult(
        mode=mode,
        original=original,
        model_version=model_version,
        model_artifact_sha256=model_artifact_sha256,
        policy_version=pol.policy_version,
        policy_config_sha256=policy_config_fingerprint(policy),
        replay_score=float(row_result.score),
        replay_probability=float(row_result.probability),
        replay_outcome=pol.outcome.value,
        replay_expected_loss=float(pol.expected_loss),
        score_delta=float(row_result.score) - float(original.score),
        probability_delta=float(row_result.probability) - float(original.probability),
        outcome_changed=pol.outcome.value != original.outcome.value,
    )
