"""Provider-side sources for one offline demo projection."""

import csv
import sqlite3
from collections.abc import Callable, Iterable, Iterator, Mapping
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path

from nexus.domain.provider import COLUMNS


@dataclass(frozen=True)
class CsvSource:
    path: Path

    def rows(self) -> Iterator[Mapping[str, object]]:
        with self.path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f, strict=True)
            if sorted(reader.fieldnames or []) != sorted(COLUMNS):
                raise ValueError("Expected the demo-v1 columns exactly")
            yield from reader


@dataclass(frozen=True)
class SqliteSource:
    path: Path

    def rows(self) -> Iterator[Mapping[str, object]]:
        uri = self.path.resolve().as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.row_factory = sqlite3.Row
            columns = db.execute("PRAGMA table_info(nexus_demo_v1)")
            if sorted(row["name"] for row in columns) != sorted(COLUMNS):
                raise ValueError("Expected a dedicated demo projection")
            cursor = db.execute(
                "SELECT income, age, utilisation, ead, schema_version FROM nexus_demo_v1"
            )
            for row in cursor:
                yield dict(row)


@dataclass(frozen=True)
class ApiSource:
    """The provider client owns authentication, timeouts and pagination."""

    pages: Callable[[], Iterable[Iterable[Mapping[str, object]]]]

    def rows(self) -> Iterator[Mapping[str, object]]:
        for page in self.pages():
            yield from page
