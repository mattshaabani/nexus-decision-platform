"""FastAPI entrypoint — health + score."""

from __future__ import annotations

import pickle
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from nexus import __version__
from nexus.adapters.champion_store import ChampionStore
from nexus.adapters.config_loader import load_policy_config
from nexus.adapters.llm_echo import InMemoryCache, build_default_llm
from nexus.adapters.policy_retriever import MarkdownPolicyRetriever
from nexus.adapters.sqlite_agent_audit import SqliteAgentAuditStore
from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.application.fpa_investigate import investigate_variance
from nexus.application.replay import replay_decision
from nexus.application.scoring import score_application
from nexus.domain.llm_gateway import LLMMessage, LLMRequest
from nexus.domain.policy import PolicyConfig
from nexus.domain.scorecard.scorecard import Scorecard

app = FastAPI(
    title="Nexus Decision Platform",
    description="Governed Decision Intelligence for regulated financial decisions",
    version=__version__,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SCORECARD_PATH = Path("artifacts/scorecard_scorecard-v0.1.0.pkl")
MODEL_VERSION = "scorecard-v0.1.0"
_store = SqliteDecisionStore("artifacts/decisions.db")
_llm_cache = InMemoryCache()
_llm = build_default_llm(_llm_cache)
_agent_audit = SqliteAgentAuditStore("artifacts/agent_audit.db")
_retriever = MarkdownPolicyRetriever("data/policy")
_champion_store = ChampionStore("artifacts/champion.json")
_scorecard: Scorecard | None = None


def _resolve_scorecard_path() -> tuple[Path, str]:
    data = _champion_store.get()
    if data and data.get("model_version"):
        version = str(data["model_version"])
        path = Path(f"artifacts/scorecard_{version}.pkl")
        if path.exists():
            return path, version
    # fallback
    return SCORECARD_PATH, MODEL_VERSION


def _load_scorecard() -> Scorecard:
    global _scorecard
    path, _version = _resolve_scorecard_path()
    if _scorecard is not None:
        return _scorecard
    if not path.exists():
        raise HTTPException(
            status_code=503,
            detail=f"Scorecard not found at {path}. Run the experiment first.",
        )
    with open(path, "rb") as f:
        _scorecard = pickle.load(f)
    return _scorecard


class ScoreRequest(BaseModel):
    person_id: str = Field(..., min_length=1, max_length=128)
    income: float = Field(..., gt=0, le=10_000_000)
    age: float = Field(..., ge=18, le=100)
    utilisation: float = Field(..., ge=0, le=1)
    ead: float = Field(default=10_000.0, gt=0, le=50_000_000)


class ScoreResponse(BaseModel):
    decision_id: str
    person_id: str
    model_version: str
    score: float
    probability: float
    outcome: str
    reason_codes: list[str]
    lgd: float
    ead: float
    expected_loss: float
    policy_version: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": __version__}


@app.get("/champion")
def get_champion() -> dict:
    data = _champion_store.get()
    if data is None:
        raise HTTPException(status_code=404, detail="No champion registered yet")
    return data


@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "nexus-decision-platform",
        "version": __version__,
        "docs": "/docs",
    }


@app.get("/decisions/{decision_id}")
def get_decision(decision_id: str) -> dict:
    decision = _store.get(decision_id)
    if decision is None:
        raise HTTPException(status_code=404, detail="Decision not found")
    return {
        "decision_id": decision.decision_id,
        "person_id": decision.person_id,
        "model_version": decision.model_version,
        "score": decision.score,
        "probability": decision.probability,
        "outcome": decision.outcome.value,
        "reason_codes": list(decision.reason_codes),
        "features": decision.features,
        "override": decision.override,
        "created_at": decision.created_at.isoformat(),
        "lgd": decision.lgd,
        "ead": decision.ead,
        "expected_loss": decision.expected_loss,
        "policy_version": decision.policy_version,
    }


@app.post("/score", response_model=ScoreResponse)
def score(req: ScoreRequest) -> ScoreResponse:
    path, version = _resolve_scorecard_path()
    sc = _load_scorecard()
    policy_config = load_policy_config()
    decision = score_application(
        sc,
        {
            "income": req.income,
            "age": req.age,
            "utilisation": req.utilisation,
        },
        person_id=req.person_id,
        model_version=version,
        ead=req.ead,
        policy=PolicyConfig(
            approve_max_pd=float(policy_config["approve_max_pd"]),
            refer_max_pd=float(policy_config["refer_max_pd"]),
            default_lgd=float(policy_config["default_lgd"]),
        ),
        policy_version=str(policy_config["policy_version"]),
        store=_store,
    )
    return ScoreResponse(
        decision_id=decision.decision_id,
        person_id=decision.person_id,
        model_version=decision.model_version,
        score=decision.score,
        probability=decision.probability,
        outcome=decision.outcome.value,
        reason_codes=list(decision.reason_codes),
        lgd=decision.lgd,
        ead=decision.ead,
        expected_loss=decision.expected_loss,
        policy_version=decision.policy_version,
    )


class FPARequest(BaseModel):
    metric_name: str
    actual: float
    plan: float
    period: str = "current"


@app.post("/support/fpa-investigate")
def fpa_investigate(req: FPARequest) -> dict:
    result = investigate_variance(
        metric_name=req.metric_name,
        actual=req.actual,
        plan=req.plan,
        period=req.period,
        llm=_llm,
        retriever=_retriever,
    )
    return {
        "summary": result.summary,
        "citations": result.citations,
        "model": result.model,
        "cached": result.cached,
        "cost_usd": result.cost_usd,
        "grounding": "fpa-narrative-only",
    }


class ExplainRequest(BaseModel):
    decision_id: str
    question: str = "Why was this decision made?"


@app.post("/decisions/{decision_id}/replay")
def replay(decision_id: str) -> dict:
    original = _store.get(decision_id)
    if original is None:
        raise HTTPException(status_code=404, detail="Decision not found")
    sc = _load_scorecard()
    r = replay_decision(original, sc)
    return {
        "decision_id": decision_id,
        "original_outcome": original.outcome.value,
        "replay_outcome": r.replay_outcome,
        "original_score": original.score,
        "replay_score": r.replay_score,
        "score_delta": r.score_delta,
        "probability_delta": r.probability_delta,
        "outcome_changed": r.outcome_changed,
        "replay_expected_loss": r.replay_expected_loss,
    }


@app.post("/support/explain")
def support_explain(req: ExplainRequest) -> dict:
    """Subordinate explanation — never changes the decision outcome."""
    decision = _store.get(req.decision_id)
    if decision is None:
        raise HTTPException(status_code=404, detail="Decision not found")

    context = (
        f"decision_id={decision.decision_id} outcome={decision.outcome.value} "
        f"score={decision.score:.1f} probability={decision.probability:.4f} "
        f"reason_codes={list(decision.reason_codes)} features={decision.features}"
    )
    hits = _retriever.retrieve(
        f"{req.question} {' '.join(decision.reason_codes)}",
        top_k=3,
    )
    policy_block = "\n\n".join(
        f"[{h.chunk.chunk_id}] {h.chunk.title}: {h.chunk.text[:400]}"
        for h in hits
    ) or "(no policy chunks retrieved)"

    llm_req = LLMRequest(
        messages=(
            LLMMessage(
                role="system",
                content=(
                    "You are a support assistant. Explain existing credit decisions "
                    "using only the provided decision context and policy chunks. "
                    "You must not approve, decline, or change any decision. "
                    "Cite chunk ids when you use policy text."
                ),
            ),
            LLMMessage(
                role="user",
                content=(
                    f"{req.question}\n\nDecision context:\n{context}\n\n"
                    f"Policy chunks:\n{policy_block}"
                ),
            ),
        ),
        model_hint="cheap",
    )
    resp = _llm.complete(llm_req)

    prompt_text = f"{req.question}\n{context}\n{policy_block}"
    _agent_audit.log_turn(
        turn_id=str(uuid.uuid4()),
        decision_id=decision.decision_id,
        endpoint="/support/explain",
        prompt_text=prompt_text,
        tools=["get_decision", "policy_retrieve", "llm_complete"],
        citations=[
            {
                "chunk_id": h.chunk.chunk_id,
                "title": h.chunk.title,
                "source": h.chunk.source,
                "score": h.score,
            }
            for h in hits
        ],
        model=resp.model,
        cached=resp.cached,
        cost_usd=resp.cost_usd,
        latency_ms=resp.latency_ms,
    )

    return {
        "decision_id": decision.decision_id,
        "outcome": decision.outcome.value,
        "explanation": resp.content,
        "citations": [
            {
                "chunk_id": h.chunk.chunk_id,
                "title": h.chunk.title,
                "source": h.chunk.source,
                "score": h.score,
            }
            for h in hits
        ],
        "model": resp.model,
        "cached": resp.cached,
        "cost_usd": resp.cost_usd,
        "grounding": "policy-rag+echo-v1",
    }