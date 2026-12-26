"""Append-only SQLite decision audit log."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock

from nexus.domain.models import Decision, DecisionOutcome


class SqliteDecisionStore:
    def __init__(self, db_path: str | Path = "artifacts/decisions.db") -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._writer = Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with closing(self._connect()) as conn, conn:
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
            columns = {row["name"] for row in conn.execute("PRAGMA table_info(decisions)")}
            migrations = {
                "plan": "ALTER TABLE decisions ADD COLUMN plan TEXT",
                "request_key": "ALTER TABLE decisions ADD COLUMN request_key TEXT",
                "tenant_id": (
                    "ALTER TABLE decisions ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'local'"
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
            conn.execute("CREATE INDEX IF NOT EXISTS idx_decisions_person ON decisions(person_id)")
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_tenant_person "
                "ON decisions(tenant_id, person_id)"
            )
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_decisions_request "
                "ON decisions(tenant_id, request_key)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_history "
                "ON decisions(tenant_id, person_id, created_at DESC, decision_id DESC)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_person_status "
                "ON decisions(tenant_id, person_id, outcome, created_at DESC, decision_id DESC)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_status "
                "ON decisions(tenant_id, outcome, created_at DESC, decision_id DESC)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_guarantee "
                "ON decisions(tenant_id, outcome, json_extract(plan, '$.guarantee_required'), "
                "created_at DESC, decision_id DESC) WHERE plan IS NOT NULL"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_decisions_recent "
                "ON decisions(tenant_id, created_at DESC, decision_id DESC)"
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
            conn.execute("""
                CREATE TABLE IF NOT EXISTS guarantee_events (
                    tenant_id TEXT NOT NULL, decision_id TEXT NOT NULL,
                    revision INTEGER NOT NULL, actor TEXT NOT NULL,
                    status TEXT NOT NULL CHECK(status IN ('received','verified','correction')),
                    recorded_at TEXT NOT NULL,
                    PRIMARY KEY(tenant_id, decision_id, revision)
                )
            """)
            for action in ("UPDATE", "DELETE"):
                conn.execute(f"""
                    CREATE TRIGGER IF NOT EXISTS guarantee_no_{action}
                    BEFORE {action} ON guarantee_events BEGIN
                    SELECT RAISE(ABORT, 'guarantee events are append-only');
                    END
                """)
            conn.commit()

    def guarantee_history(self, tenant_id: str, decision_id: str) -> list[dict]:
        with closing(self._connect()) as conn:
            return [
                dict(row)
                for row in conn.execute(
                    "SELECT revision, status, recorded_at FROM guarantee_events "
                    "WHERE tenant_id=? AND decision_id=? ORDER BY revision",
                    (tenant_id, decision_id),
                )
            ]

    def record_guarantee(
        self, tenant_id: str, decision_id: str, actor: str, status: str, revision: int
    ) -> bool:
        # Competing reviewers cannot both append the same next revision.
        with self._writer, closing(self._connect()) as conn, conn:
            cursor = conn.execute(
                """INSERT INTO guarantee_events
                (tenant_id, decision_id, revision, actor, status, recorded_at)
                SELECT tenant_id, decision_id, ?, ?, ?, ? FROM decisions
                WHERE tenant_id=? AND decision_id=? AND outcome='approve'
                AND json_extract(plan, '$.guarantee_required')=1
                ON CONFLICT(tenant_id, decision_id, revision) DO NOTHING""",
                (
                    revision + 1,
                    actor,
                    status,
                    datetime.now(UTC).isoformat(),
                    tenant_id,
                    decision_id,
                ),
            )
            return cursor.rowcount == 1

    def save(self, decision: Decision) -> None:
        """Append a decision. Same decision_id twice is an error (append-only)."""
        self.save_once(decision, None)

    def get_request(self, tenant_id: str, key: str) -> Decision | None:
        with closing(self._connect()) as conn:
            row = conn.execute(
                "SELECT * FROM decisions WHERE tenant_id = ? AND request_key = ?",
                (tenant_id, key),
            ).fetchone()
        return self._row_to_decision(row) if row else None

    def save_once(self, decision: Decision, key: str | None) -> Decision:
        # Queue local writers before opening connections. SQLite still arbitrates
        # other processes and the unique request index handles duplicate retries.
        with self._writer, closing(self._connect()) as conn, conn:
            cursor = conn.execute(
                """
                INSERT INTO decisions (
                    request_key, plan,
                    decision_id, person_id, tenant_id, model_version,
                    model_artifact_sha256, feature_transform_version, score, probability,
                    outcome, reason_codes, features,
                    lgd, ead, expected_loss, policy_version, policy_config,
                    policy_config_sha256,
                    override, override_by, override_reason, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(tenant_id, request_key) DO NOTHING
                """,
                (
                    key,
                    decision.plan.model_dump_json() if decision.plan else None,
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
            if cursor.rowcount:
                return decision
            row = conn.execute(
                "SELECT * FROM decisions WHERE tenant_id = ? AND request_key = ?",
                (decision.tenant_id, key),
            ).fetchone()
            return self._row_to_decision(row)

    def get(self, decision_id: str, tenant_id: str = "local") -> Decision | None:
        with closing(self._connect()) as conn, conn:
            row = conn.execute(
                "SELECT * FROM decisions WHERE decision_id = ? AND tenant_id = ?",
                (decision_id, tenant_id),
            ).fetchone()
        if row is None:
            return None
        return self._row_to_decision(row)

    def recent(self, tenant_id: str, limit: int) -> list[dict]:
        return self.search(tenant_id, limit)

    def search(
        self,
        tenant_id: str,
        limit: int,
        *,
        person_id: str | None = None,
        decision_id: str | None = None,
        outcome: str | None = None,
        guarantee_required: bool | None = None,
        before: tuple[str, str] | None = None,
    ) -> list[dict]:
        clauses = ["tenant_id = ?"]
        values: list[str | int] = [tenant_id]
        for column, value in (
            ("person_id", person_id),
            ("decision_id", decision_id),
            ("outcome", outcome),
        ):
            if value is not None:
                clauses.append(f"{column} = ?")
                values.append(value)
        if guarantee_required is not None:
            clauses.append("plan IS NOT NULL AND json_extract(plan, '$.guarantee_required') = ?")
            values.append(int(guarantee_required))
        if before:
            clauses.append("(created_at, decision_id) < (?, ?)")
            values.extend(before)
        with closing(self._connect()) as conn:
            return self._case_rows(conn, clauses, values, limit)

    def dashboard(self, tenant_id: str) -> dict:
        """Read tenant totals and the six visible rows from the same snapshot."""
        with closing(self._connect()) as conn, conn:
            conn.execute("BEGIN")
            counts = {outcome.value: 0 for outcome in DecisionOutcome}
            counts.update(conn.execute(
                "SELECT outcome, COUNT(*) FROM decisions WHERE tenant_id = ? GROUP BY outcome",
                (tenant_id,),
            ).fetchall())
            guaranteed = conn.execute(
                "SELECT COUNT(*) FROM decisions WHERE tenant_id = ? AND outcome = 'approve' "
                "AND plan IS NOT NULL AND json_extract(plan, '$.guarantee_required') = 1",
                (tenant_id,),
            ).fetchone()[0]
            items = self._case_rows(conn, ["tenant_id = ?"], [tenant_id], 6)
        return {"counts": counts, "guaranteed": guaranteed, "items": items}

    @staticmethod
    def _case_rows(
        conn: sqlite3.Connection, clauses: list[str], values: list[str | int], limit: int
    ) -> list[dict]:
        rows = conn.execute(
            "SELECT decision_id, person_id, created_at, outcome, probability, model_version, "
            "json_extract(plan, '$.guarantee_required') AS guarantee_required, "
            "(SELECT status FROM guarantee_events g WHERE g.tenant_id=decisions.tenant_id "
            "AND g.decision_id=decisions.decision_id ORDER BY revision DESC LIMIT 1) "
            "AS guarantee_status "
            "FROM decisions WHERE "
            + " AND ".join(clauses)
            + " ORDER BY created_at DESC, decision_id DESC LIMIT ?",
            [*values, limit],
        ).fetchall()
        results = [dict(row) for row in rows]
        for item in results:
            if item["guarantee_required"] is not None:
                item["guarantee_required"] = bool(item["guarantee_required"])
        return results

    def list_by_person(
        self, person_id: str, limit: int = 100, tenant_id: str = "local"
    ) -> list[Decision]:
        with closing(self._connect()) as conn, conn:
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
                row["model_artifact_sha256"] if "model_artifact_sha256" in keys else None
            ),
            feature_transform_version=(
                row["feature_transform_version"] if "feature_transform_version" in keys else None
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
            policy_config=(json.loads(row["policy_config"]) if "policy_config" in keys else {}),
            policy_config_sha256=(
                row["policy_config_sha256"] if "policy_config_sha256" in keys else None
            ),
            plan=json.loads(row["plan"]) if "plan" in keys and row["plan"] else None,
            override=bool(row["override"]),
            override_by=row["override_by"],
            override_reason=row["override_reason"],
            created_at=datetime.fromisoformat(row["created_at"]),
        )
