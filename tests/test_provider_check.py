import json
import sqlite3
from contextlib import closing
from pathlib import Path

from typer.testing import CliRunner

from nexus.adapters.provider_sources import ApiSource, CsvSource, SqliteSource
from nexus.application.preflight import check_provider
from nexus.entrypoints.cli import app

FIXTURE = Path(__file__).parent / "fixtures/provider-demo.csv"


def test_projection_parity(tmp_path):
    rows = list(CsvSource(FIXTURE).rows())
    db = tmp_path / "sample.db"
    with closing(sqlite3.connect(db)) as conn, conn:
        conn.execute("CREATE TABLE nexus_demo_v1(income,age,utilisation,ead,schema_version)")
        conn.executemany(
            "INSERT INTO nexus_demo_v1 VALUES (?,?,?,?,?)", [tuple(row.values()) for row in rows]
        )
    original = db.read_bytes()
    expected = check_provider(CsvSource(FIXTURE))
    assert expected["status"] == "pass" and expected["rows"] == 2
    assert check_provider(SqliteSource(db)) == expected
    assert check_provider(ApiSource(lambda: [rows[:1], rows[1:]])) == expected
    assert db.read_bytes() == original


def test_invalid_rows_never_echo_values():
    row = next(CsvSource(FIXTURE).rows())
    invalid = [
        dict(row, **update)
        for update in [
            {"income": "PRIVATE"},
            {"age": ""},
            {"utilisation": "nan"},
            {"utilisation": True},
            {"extra": "PRIVATE"},
            {"schema_version": "future"},
        ]
    ]
    result = check_provider(ApiSource(lambda: [invalid]))
    assert result["status"] == "fail"
    assert result["invalid_rows"] == len(invalid)
    assert result["rows_with_extra_fields"] == result["rows_with_missing_values"] == 1
    assert "PRIVATE" not in str(result)
    assert check_provider(ApiSource(lambda: []))["status"] == "fail"


def test_provider_cli_rejects_extra_columns_and_values(tmp_path):
    f = tmp_path / "PRIVATE.csv"
    for text, code in [
        ("income,age,utilisation,ead,schema_version,PRIVATE", 2),
        (FIXTURE.read_text().replace("62000", "PRIVATE"), 1),
        (FIXTURE.read_text(), 0),
    ]:
        f.write_text(text)
        result = CliRunner().invoke(app, ["provider-check", str(f)])
        assert result.exit_code == code
        assert "PRIVATE" not in result.stdout
        assert json.loads(result.stdout)["status"] == {2: "error", 1: "fail", 0: "pass"}[code]
