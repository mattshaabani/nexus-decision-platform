"""Lending decision policy — separate from the scorecard model."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass

from nexus.domain.models import DecisionOutcome


@dataclass(frozen=True)
class PolicyConfig:
    """Probability of default thresholds (illustrative defaults)."""

    approve_max_pd: float = 0.08
    refer_max_pd: float = 0.18
    default_lgd: float = 0.45  # loss given default
    # EAD ≈ requested exposure; caller supplies amount


@dataclass(frozen=True)
class PolicyDecision:
    outcome: DecisionOutcome
    pd: float
    lgd: float
    ead: float
    expected_loss: float
    policy_version: str = "policy-v1"


def policy_config_payload(config: PolicyConfig) -> dict[str, float]:
    return {
        "approve_max_pd": config.approve_max_pd,
        "refer_max_pd": config.refer_max_pd,
        "default_lgd": config.default_lgd,
    }


def policy_config_fingerprint(config: PolicyConfig) -> str:
    payload = json.dumps(
        policy_config_payload(config),
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def expected_loss(pd: float, lgd: float, ead: float) -> float:
    return float(pd) * float(lgd) * float(ead)


def apply_policy(
    pd: float,
    *,
    ead: float,
    config: PolicyConfig | None = None,
    policy_version: str | None = None,
    force_refer: bool = False,
) -> PolicyDecision:
    """Map PD (+ optional flags) to APPROVE / REFER / DECLINE and EL."""
    cfg = config or PolicyConfig()
    lgd = cfg.default_lgd
    el = expected_loss(pd, lgd, ead)

    outcome = DecisionOutcome.REFER if force_refer else classify_probability(pd, cfg)
    return PolicyDecision(
        outcome=outcome,
        pd=float(pd),
        lgd=lgd,
        ead=float(ead),
        expected_loss=el,
        policy_version=policy_version or "policy-v1",
    )

def classify_probability(pd: float, config: PolicyConfig) -> DecisionOutcome:
    """Apply the same strict boundaries in scoring and policy previews."""
    if pd < config.approve_max_pd:
        return DecisionOutcome.APPROVE
    if pd < config.refer_max_pd:
        return DecisionOutcome.REFER
    return DecisionOutcome.DECLINE
