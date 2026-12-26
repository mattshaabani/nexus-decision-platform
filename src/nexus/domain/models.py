"""Core domain value objects and entities."""

from __future__ import annotations

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class DecisionOutcome(StrEnum):
    APPROVE = "approve"
    REFER = "refer"
    DECLINE = "decline"


class ModelStatus(StrEnum):
    CANDIDATE = "candidate"
    CHAMPION = "champion"
    RETIRED = "retired"
    REJECTED = "rejected"


class GateStatus(StrEnum):
    PASS = "pass"
    FAIL = "fail"
    INCOMPLETE = "incomplete"
    ERROR = "error"


class PlanSnapshot(BaseModel):
    """Fictional contract terms captured independently of credit risk."""

    plan_id: str
    installments: int
    guarantee_required: bool


class Decision(BaseModel):
    """A single regulated decision with full audit context."""

    decision_id: str
    person_id: str
    tenant_id: str = "local"
    model_version: str
    model_artifact_sha256: str | None = None
    feature_transform_version: str | None = None
    score: float
    probability: float  # PD
    outcome: DecisionOutcome
    reason_codes: list[str] = Field(default_factory=list)
    features: dict[str, Any] = Field(default_factory=dict)
    lgd: float = 0.45
    ead: float = 10_000.0
    expected_loss: float = 0.0
    policy_version: str = "policy-v1"
    policy_config: dict[str, float] = Field(default_factory=dict)
    policy_config_sha256: str | None = None
    plan: PlanSnapshot | None = None
    override: bool = False
    override_by: str | None = None
    override_reason: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class MetricResult(BaseModel):
    name: str
    value: float
    threshold: float | None = None
    passed: bool | None = None
    person_level: bool = True
    n_persons: int | None = None
    n_observations: int | None = None
    notes: str | None = None


class GateResult(BaseModel):
    """Result of the quality / promotion gate."""

    status: GateStatus
    model_version: str
    metrics: list[MetricResult]
    blockers: list[str] = Field(default_factory=list)
    candidate_artifact_hash: str | None = None
    metrics_fingerprint: str | None = None
    generated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))

    @property
    def passed(self) -> bool:
        return self.status == GateStatus.PASS


class ModelCard(BaseModel):
    """Machine- and human-readable model card produced by the gate."""

    model_version: str
    status: ModelStatus
    training_window: str | None = None
    evaluation_window: str | None = None
    metrics: list[MetricResult] = Field(default_factory=list)
    fairness_summary: dict[str, Any] = Field(default_factory=dict)
    limitations: list[str] = Field(default_factory=list)
    gate_result: GateResult | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
