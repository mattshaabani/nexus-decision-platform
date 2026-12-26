"""Deterministic echo adapter for tests and offline demos (no external API)."""

from __future__ import annotations

import os
import time

from nexus.domain.llm_gateway import (
    LLMPort,
    LLMRequest,
    LLMResponse,
    SemanticCachePort,
    cache_key,
)


class InMemoryCache:
    def __init__(self) -> None:
        self._store: dict[str, LLMResponse] = {}

    def get(self, key: str) -> LLMResponse | None:
        return self._store.get(key)

    def set(self, key: str, value: LLMResponse) -> None:
        self._store[key] = value


class EchoLLM:
    """Returns a fixed demo reply without calling an external model."""

    mode = "demo"
    provider = "echo"

    def __init__(self, cache: SemanticCachePort | None = None) -> None:
        self.cache = cache

    def complete(self, request: LLMRequest) -> LLMResponse:
        key = cache_key(request)
        if self.cache is not None:
            hit = self.cache.get(key)
            if hit is not None:
                return LLMResponse(
                    content=hit.content,
                    model=hit.model,
                    prompt_tokens=hit.prompt_tokens,
                    completion_tokens=hit.completion_tokens,
                    cost_usd=0.0,
                    cached=True,
                    latency_ms=0.0,
                )

        t0 = time.perf_counter()
        last_user = next(
            (m.content for m in reversed(request.messages) if m.role == "user"),
            "",
        )
        content = (
            "Demo response: This support reply does not change the credit decision. "
            f"Query summary: {last_user[:200]}"
        )
        model = "echo"
        prompt_tokens = sum(len(m.content.split()) for m in request.messages)
        completion_tokens = len(content.split())
        latency_ms = (time.perf_counter() - t0) * 1000
        resp = LLMResponse(
            content=content,
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            cost_usd=0.0,
            cached=False,
            latency_ms=latency_ms,
        )
        if self.cache is not None:
            self.cache.set(key, resp)
        return resp



def build_default_llm(cache: SemanticCachePort | None = None) -> LLMPort:
    """Use an external LLM only when credentials and explicit egress opt-in exist."""
    from nexus.adapters.llm_openai import OpenAICompatibleLLM

    real = OpenAICompatibleLLM(cache, model_cheap=os.getenv("NEXUS_LLM_MODEL") or "gpt-4o-mini")
    if real.available:
        return real
    return EchoLLM(cache)


def build_llm_routes(cache: SemanticCachePort) -> tuple[LLMPort, LLMPort]:
    """Return manager and applicant clients, keeping their response caches separate."""
    scope = os.getenv("NEXUS_LLM_SCOPE", "all").strip().lower()
    if scope not in {"guide-only", "all"}:
        raise RuntimeError("NEXUS_LLM_SCOPE must be guide-only or all")
    guide = build_default_llm(InMemoryCache())
    manager = EchoLLM(cache) if scope == "guide-only" else build_default_llm(cache)
    return manager, guide
