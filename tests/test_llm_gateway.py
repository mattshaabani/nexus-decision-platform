"""LLM gateway + echo adapter tests."""

import pytest

from nexus.adapters.llm_echo import EchoLLM, InMemoryCache, build_default_llm
from nexus.adapters.llm_openai import OpenAICompatibleLLM
from nexus.domain.llm_gateway import LLMMessage, LLMRequest, cache_key


def test_echo_and_cache():
    cache = InMemoryCache()
    llm = EchoLLM(cache)
    req = LLMRequest(messages=(LLMMessage(role="user", content="why was I declined?"),))
    r1 = llm.complete(req)
    r2 = llm.complete(req)
    assert r1.cached is False
    assert r2.cached is True
    assert "does not change the credit decision" in r1.content
    assert r1.model == "echo"
    assert r1.cost_usd == 0.0
    assert r2.cost_usd == 0.0
    assert llm.provider == "echo"
    assert llm.mode == "demo"


def test_cache_key_stable():
    req = LLMRequest(messages=(LLMMessage(role="user", content="x"),), model_hint="cheap")
    assert cache_key(req) == cache_key(req)


def test_default_llm_reports_demo_or_external_mode(monkeypatch):
    monkeypatch.delenv("NEXUS_LLM_API_KEY", raising=False)
    monkeypatch.delenv("NEXUS_ALLOW_LLM_DATA_EGRESS", raising=False)
    demo = build_default_llm()
    assert demo.provider == "echo"
    assert demo.mode == "demo"

    monkeypatch.setenv("NEXUS_LLM_API_KEY", "test-key")
    with pytest.raises(RuntimeError, match="external LLM data egress is disabled"):
        build_default_llm()

    monkeypatch.setenv("NEXUS_ALLOW_LLM_DATA_EGRESS", "true")
    live = build_default_llm()
    assert isinstance(live, OpenAICompatibleLLM)
    assert live.provider == "openai-compatible"
    assert live.mode == "external-configured"


def test_default_llm_does_not_hide_initialization_errors(monkeypatch):
    def fail_initialization(*args, **kwargs):
        raise RuntimeError("configuration failed")

    monkeypatch.setenv("NEXUS_LLM_API_KEY", "test-key")
    monkeypatch.setenv("NEXUS_ALLOW_LLM_DATA_EGRESS", "true")
    monkeypatch.setattr(
        "nexus.adapters.llm_openai.OpenAICompatibleLLM",
        fail_initialization,
    )

    with pytest.raises(RuntimeError, match="configuration failed"):
        build_default_llm()


def test_guide_only_routing(monkeypatch):
    from nexus.adapters.llm_echo import build_llm_routes

    monkeypatch.setenv("NEXUS_LLM_API_KEY", "fixture")
    monkeypatch.setenv("NEXUS_LLM_SCOPE", "guide-only")
    monkeypatch.setenv("NEXUS_LLM_MODEL", "pilot-model")
    monkeypatch.setenv("NEXUS_ALLOW_LLM_DATA_EGRESS", "true")
    manager, guide = build_llm_routes(InMemoryCache())
    assert isinstance(manager, EchoLLM)
    assert isinstance(guide, OpenAICompatibleLLM)
    assert guide.model_cheap == "pilot-model"
    assert manager.cache is not guide.cache
    monkeypatch.setenv("NEXUS_LLM_SCOPE", "guide")
    with pytest.raises(RuntimeError, match="NEXUS_LLM_SCOPE"):
        build_llm_routes(InMemoryCache())
    monkeypatch.setenv("NEXUS_LLM_SCOPE", "all")
    assert all(c.mode == "external-configured" for c in build_llm_routes(InMemoryCache()))
