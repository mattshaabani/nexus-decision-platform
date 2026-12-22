"""Append-only SQLite decision audit log."""

from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from nexus.domain.models import Decision, DecisionOutcome


class SqliteDecisionStore:
    def __init__(self, db_path: str | Path = "artifacts/decisions.db") -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS decisions (
                    decision_id     TEXT PRIMARY KEY,
                    person_id       TEXT NOT NULL,
                    tenant_id       TEXT NOT NULL DEFAULT 'local',
                    model_version   TEXT NOT NULL,
                    model_artifact_sha256 TEXT,
                    feature_transform_version TEXT,
                    score           REAL NOT NULL,
                    probability     REAL NOT NULL,
                    outcome         TEXT NOT NULL,
                    reason_codes    TEXT NOT NULL,
                    features        TEXT NOT NULL,
                    lgd             REAL NOT NULL DEFAULT 0.45,
                    ead             REAL NOT NULL DEFAULT 10000,
                    expected_loss   REAL NOT NULL DEFAULT 0,
                    policy_version  TEXT NOT NULL DEFAULT 'policy-v1',
                    policy_config   TEXT NOT NULL DEFAULT '{}',
                    policy_config_sha256 TEXT,
                    override        INTEGER NOT NULL DEFAULT 0,
                    override_by     TEXT,
                    override_reason TEXT,
                    created_at      TEXT NOT NULL
                )
                """
            )
            columns = {
                row["name"] for row in conn.execute("PRAGMA table_info(decisions)")
            }
            migrations = {
                "tenant_id": (
                    "ALTER TABLE decisions "
                    "ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'local'"
                ),
                "model_artifact_sha256": (
                    "ALTER TABLE decisions ADD COLUMN model_artifact_sha256 TEXT"
                ),
                "feature_transform_version": (
                    "ALTER TABLE decisions ADD COLUMN feature_transform_version TEXT"
                ),
                "policy_config": (
                    "ALTER TABLE decisions ADD COLUMN policy_config TEXT NOT NULL DEFAULT '{}'"
                ),
                "policy_config_sha256": (
                    "ALTER TABLE decisions ADD COLUMN policy_config_sha256 TEXT"
                ),
            }
            for name, statement in migrations.items():
                if name not in columns:
                    conn.execute(statement)
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_person ON decisions(person_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_tenant_person "
                "ON decisions(tenant_id, person_id)"
            )
            conn.execute(
                """
                CREATE TRIGGER IF NOT EXISTS decisions_no_update
                BEFORE UPDATE ON decisions
                BEGIN
                    SELECT RAISE(ABORT, 'decision records are append-only');
                END
                """
            )
            conn.execute(
                """
                CREATE TRIGGER IF NOT EXISTS decisions_no_delete
                BEFORE DELETE ON decisions
                BEGIN
                    SELECT RAISE(ABORT, 'decision records are append-only');
                END
                """
            )
            conn.commit()

    def save(self, decision: Decision) -> None:
        """Append a decision. Same decision_id twice is an error (append-only)."""
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO decisions (
                    decision_id, person_id, tenant_id, model_version,
                    model_artifact_sha256, feature_transform_version, score, probability,
                    outcome, reason_codes, features,
                    lgd, ead, expected_loss, policy_version, policy_config,
                    policy_config_sha256,
                    override, override_by, override_reason, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    decision.decision_id,
                    decision.person_id,
                    decision.tenant_id,
                    decision.model_version,
                    decision.model_artifact_sha256,
                    decision.feature_transform_version,
                    decision.score,
                    decision.probability,
                    decision.outcome.value,
                    json.dumps(list(decision.reason_codes)),
                    json.dumps(decision.features),
                    decision.lgd,
                    decision.ead,
                    decision.expected_loss,
                    decision.policy_version,
                    json.dumps(decision.policy_config, sort_keys=True),
                    decision.policy_config_sha256,
                    1 if decision.override else 0,
                    decision.override_by,
                    decision.override_reason,
                    decision.created_at.astimezone(UTC).isoformat(),
                ),
            )
            conn.commit()

    def get(self, decision_id: str, tenant_id: str = "local") -> Decision | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM decisions WHERE decision_id = ? AND tenant_id = ?",
                (decision_id, tenant_id),
            ).fetchone()
        if row is None:
            return None
        return self._row_to_decision(row)

    def list_by_person(
        self, person_id: str, limit: int = 100, tenant_id: str = "local"
    ) -> list[Decision]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM decisions
                WHERE person_id = ? AND tenant_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (person_id, tenant_id, limit),
            ).fetchall()
        return [self._row_to_decision(r) for r in rows]

    @staticmethod
    def _row_to_decision(row: sqlite3.Row) -> Decision:
        keys = row.keys()
        return Decision(
            decision_id=row["decision_id"],
            person_id=row["person_id"],
            tenant_id=row["tenant_id"] if "tenant_id" in keys else "local",
            model_version=row["model_version"],
            model_artifact_sha256=(
                row["model_artifact_sha256"]
                if "model_artifact_sha256" in keys
                else None
            ),
            feature_transform_version=(
                row["feature_transform_version"]
                if "feature_transform_version" in keys
                else None
            ),
            score=row["score"],
            probability=row["probability"],
            outcome=DecisionOutcome(row["outcome"]),
            reason_codes=json.loads(row["reason_codes"]),
            features=json.loads(row["features"]),
            lgd=float(row["lgd"]) if "lgd" in keys else 0.45,
            ead=float(row["ead"]) if "ead" in keys else 10_000.0,
            expected_loss=float(row["expected_loss"]) if "expected_loss" in keys else 0.0,
            policy_version=row["policy_version"] if "policy_version" in keys else "policy-v1",
            policy_config=(
                json.loads(row["policy_config"])
                if "policy_config" in keys
                else {}
            ),
            policy_config_sha256=(
                row["policy_config_sha256"]
                if "policy_config_sha256" in keys
                else None
            ),
            override=bool(row["override"]),
            override_by=row["override_by"],
            override_reason=row["override_reason"],
            created_at=datetime.fromisoformat(row["created_at"]),
        )