"""Replay a stored decision with current model + policy (audit comparison)."""

from __future__ import annotations

from dataclasses import dataclass

from nexus.domain.models import Decision
from nexus.domain.policy import PolicyConfig, apply_policy
from nexus.domain.scorecard.scorecard import Scorecard


@dataclass(frozen=True)
class ReplayResult:
    original: Decision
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
    policy: PolicyConfig | None = None,
) -> ReplayResult:
    row_result = scorecard.score_one(
        # features dict → series inside score_one expects Series; use DataFrame row via scoring path
        __import__("pandas").Series(original.features)
    )
    pol = apply_policy(
        row_result.probability,
        ead=original.ead,
        config=policy,
        policy_version=original.policy_version,
    )
    return ReplayResult(
        original=original,
        replay_score=float(row_result.score),
        replay_probability=float(row_result.probability),
        replay_outcome=pol.outcome.value,
        replay_expected_loss=float(pol.expected_loss),
        score_delta=float(row_result.score) - float(original.score),
        probability_delta=float(row_result.probability) - float(original.probability),
        outcome_changed=pol.outcome.value != original.outcome.value,
    )