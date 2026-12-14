"""Tests for investor demo orchestration."""

from scripts import run_investor_demo


def test_demo_stops_when_experiment_fails(monkeypatch, capsys):
    monkeypatch.setattr(
        run_investor_demo.subprocess,
        "call",
        lambda *_args, **_kwargs: 7,
    )

    assert run_investor_demo.main() == 7
    assert "FAIL: experiment did not complete successfully" in capsys.readouterr().out
