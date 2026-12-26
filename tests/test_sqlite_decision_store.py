"""Tests for SQLite decision audit log."""

from pathlib import Path

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.domain.models import Decision, DecisionOutcome


def test_save_get_list(tmp_path: Path):
    store = SqliteDecisionStore(tmp_path / "test.db")
    d = Decision(
        decision_id="d1",
        person_id="p1",
        model_version="v1",
        score=620.0,
        probability=0.12,
        outcome=DecisionOutcome.APPROVE,
        reason_codes=["RC:utilisation"],
        features={"utilisation": 0.3},
    )
    store.save(d)
    got = store.get("d1")
    assert got is not None
    assert got.person_id == "p1"
    assert got.outcome == DecisionOutcome.APPROVE
    assert store.list_by_person("p1")[0].decision_id == "d1"
    assert store.get("missing") is None

def test_filtered_history_uses_combined_index_after_upgrade(tmp_path: Path):
    from contextlib import closing

    path = tmp_path / "history.db"
    store = SqliteDecisionStore(path)
    with closing(store._connect()) as conn, conn:
        conn.execute("DROP INDEX idx_decisions_person_status")
        conn.executemany(
            """INSERT INTO decisions
            (decision_id, tenant_id, person_id, outcome, created_at, model_version,
             score, probability, reason_codes, features)
            VALUES (?, ?, ?, ?, '2026-01-01', 'v1', 500, 0.3, '[]', '{}')""",
            [
                ("a", "pilot", "p", "refer"),
                ("b", "pilot", "p", "refer"),
                ("c", "pilot", "p", "approve"),
                ("d", "other", "p", "refer"),
                ("e", "pilot", "other", "refer"),
            ],
        )
    store = SqliteDecisionStore(path)
    filters = {"person_id": "p", "outcome": "refer"}
    first = store.search("pilot", 1, **filters)
    assert [row["decision_id"] for row in first] == ["b"]
    cursor = (first[0]["created_at"], first[0]["decision_id"])
    rest = store.search("pilot", 10, before=cursor, **filters)
    assert [row["decision_id"] for row in rest] == ["a"]
    with closing(store._connect()) as conn:
        plan = conn.execute(
            """EXPLAIN QUERY PLAN SELECT decision_id, probability FROM decisions
            WHERE tenant_id=? AND person_id=? AND outcome=?
            ORDER BY created_at DESC, decision_id DESC LIMIT 26""",
            ("pilot", "p", "refer"),
        ).fetchall()
    assert any("idx_decisions_person_status" in row["detail"] for row in plan)
