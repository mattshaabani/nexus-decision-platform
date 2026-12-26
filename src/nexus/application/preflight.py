"""Stream an offline input check. Never return a source value or validation message."""

from pydantic import ValidationError

from nexus.domain.ports import ProviderSource
from nexus.domain.provider import COLUMNS, DemoRow


def check_provider(source: ProviderSource) -> dict[str, int | str]:
    total = invalid = missing = unexpected = 0
    for row in source.rows():
        total += 1
        if set(row) - set(COLUMNS):
            unexpected += 1
        if any(row.get(key) in (None, "") for key in COLUMNS):
            missing += 1
        try:
            DemoRow.model_validate(row)
        except ValidationError:
            invalid += 1
    return {
        "schema": "demo-v1",
        "status": "pass" if total and not invalid else "fail",
        "rows": total,
        "invalid_rows": invalid,
        "rows_with_missing_values": missing,
        "rows_with_extra_fields": unexpected,
    }
