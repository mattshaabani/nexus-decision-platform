"""Compare thresholds on one bounded cohort without rescoring or persisting cases."""

from nexus.domain.models import DecisionOutcome
from nexus.domain.policy import PolicyConfig, classify_probability
from nexus.domain.ports import DecisionStorePort


def compare_thresholds(
    store: DecisionStorePort, tenant_id: str, current: PolicyConfig, proposed: PolicyConfig
) -> dict:
    rows = store.recent(tenant_id, 100)
    matrix = {old.value: {new.value: 0 for new in DecisionOutcome} for old in DecisionOutcome}
    changed = 0
    for row in rows:
        pd = row["probability"]
        if not isinstance(pd, (int, float)) or not 0 <= pd <= 1:
            raise ValueError("Invalid stored probability")
        old = classify_probability(pd, current)
        new = classify_probability(pd, proposed)
        matrix[old.value][new.value] += 1
        changed += int(old != new)
    return {
        "count": len(rows),
        "changed": changed,
        "transitions": matrix,
        "model_count": len({row["model_version"] for row in rows}),
        "first_at": rows[-1]["created_at"] if rows else None,
        "last_at": rows[0]["created_at"] if rows else None,
    }
