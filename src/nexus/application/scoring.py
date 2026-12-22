"""Score a single application and optionally audit it."""

from __future__ import annotations

import uuid

import pandas as pd

from nexus.domain.models import Decision
from nexus.domain.policy import (
    PolicyConfig,
    apply_policy,
    policy_config_fingerprint,
    policy_config_payload,
)
from nexus.domain.ports import DecisionStorePort
from nexus.domain.scorecard.scorecard import Scorecard


def score_application(
    scorecard: Scorecard,
    features: dict[str, float],
    *,
    person_id: str,
    model_version: str,
    tenant_id: str = "local",
    model_artifact_sha256: str | None = None,
    feature_transform_version: str = "raw-features-v1",
    ead: float = 10_000.0,
    policy: PolicyConfig | None = None,
    policy_version: str | None = None,
    store: DecisionStorePort | None = None,
) -> Decision:
    row = pd.Series(features)
    result = scorecard.score_one(row)

    version = policy_version
    if policy is None:
        policy = PolicyConfig()

    pol = apply_policy(
        result.probability,
        ead=ead,
        config=policy,
        policy_version=version,
    )
    decision = Decision(
        decision_id=str(uuid.uuid4()),
        person_id=person_id,
        tenant_id=tenant_id,
        model_version=model_version,
        model_artifact_sha256=model_artifact_sha256,
        feature_transform_version=feature_transform_version,
        score=result.score,
        probability=result.probability,
        outcome=pol.outcome,
        reason_codes=list(result.reason_codes),
        features=dict(features),
        lgd=pol.lgd,
        ead=pol.ead,
        expected_loss=pol.expected_loss,
        policy_version=pol.policy_version,
        policy_config=policy_config_payload(policy),
        policy_config_sha256=policy_config_fingerprint(policy),
    )
    if store is not None:
        store.save(decision)
    return decision