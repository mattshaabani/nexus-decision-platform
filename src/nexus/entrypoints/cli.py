"""Nexus command-line entrypoint."""

from __future__ import annotations

import csv
import json
import sqlite3
from pathlib import Path
from typing import Annotated, Literal

import typer

from nexus.adapters.champion_store import ChampionStore
from nexus.adapters.provider_policy import read_policy
from nexus.adapters.provider_sources import CsvSource, SqliteSource
from nexus.application.preflight import check_provider
from nexus.domain.policy import policy_config_fingerprint
from nexus.domain.quality_gate import evaluate_gate

app = typer.Typer(help="Nexus Decision Platform CLI", no_args_is_help=True)


@app.command("quality-gate")
def quality_gate_command(
    metrics_file: Annotated[
        Path,
        typer.Option("--metrics", exists=True, readable=True, help="JSON metrics file"),
    ],
    model_version: Annotated[str, typer.Option("--model-version")] = "candidate",
    first_model: Annotated[bool, typer.Option("--first-model")] = False,
) -> None:
    """Evaluate a candidate model against the quality gate."""
    try:
        metrics = json.loads(metrics_file.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        typer.echo(f"Invalid metrics file: {exc}", err=True)
        raise typer.Exit(code=2) from exc

    if not isinstance(metrics, dict):
        typer.echo("Metrics JSON must be an object.", err=True)
        raise typer.Exit(code=2)

    result = evaluate_gate(
        model_version=model_version,
        metrics=metrics,
        is_first_model=first_model,
    )
    typer.echo(f"Model: {result.model_version}")
    typer.echo(f"Gate: {result.status.value.upper()}")
    for blocker in result.blockers:
        typer.echo(f"- {blocker}")
    raise typer.Exit(code=0 if result.passed else 1)


@app.command("champion")
def champion_command(
    registry: Annotated[
        Path,
        typer.Option("--registry", help="Champion JSON path"),
    ] = Path("artifacts/champion.json"),
) -> None:
    """Print the current champion registry snapshot."""
    champion = ChampionStore(registry).get()
    if champion is None:
        typer.echo("No champion registered.")
        raise typer.Exit(code=1)
    typer.echo(json.dumps(champion, indent=2, sort_keys=True))


@app.command("provider-check")
def provider_check(
    path: Path,
    source: Annotated[Literal["csv", "sqlite"], typer.Option("--source")] = "csv",
) -> None:
    """Check a local demo projection and print counts only."""
    try:
        report = check_provider(CsvSource(path) if source == "csv" else SqliteSource(path))
    except (ValueError, OSError, sqlite3.Error, csv.Error):
        typer.echo('{"status":"error","reason":"source_or_schema"}')
        raise typer.Exit(2) from None
    typer.echo(json.dumps(report))
    if report["status"] != "pass":
        raise typer.Exit(1)


@app.command("policy-check")
def policy_check(path: Path) -> None:
    """Validate provider policy locally without activating it."""
    try:
        config, version = read_policy(path)
    except (OSError, ValueError, RecursionError):
        typer.echo('{"status":"error","reason":"invalid_or_missing_policy"}')
        raise typer.Exit(2) from None
    typer.echo(json.dumps({
        "status": "pass",
        "policy_version": version,
        "policy_config_sha256": policy_config_fingerprint(config),
    }))
