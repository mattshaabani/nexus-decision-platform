from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from nexus.adapters.sqlite_decision_store import SqliteDecisionStore
from nexus.entrypoints import api

CASE = {"income": 62000, "age": 38, "utilisation": 0.28, "ead": 10000}


@pytest.mark.parametrize(
    ("code", "sections"),
    [
        ("RC:LOW_INCOME", [1, 4]),
        ("RC:INCOME_BAND", [1, 4]),
        ("RC:HIGH_UTILISATION", [2, 4]),
        ("RC:UTILISATION_BAND", [2, 4]),
        ("RC:AGE_BAND", [3, 4]),
        ("UNKNOWN", [4]),
    ],
)
def test_review_plan_sections(code, sections):
    items = api.guidance([code, code], api._guide)
    assert [item["source"] for item in items] == [f"guide-fa-v1-{n}" for n in sections]


@pytest.fixture
def app_client(tmp_path, monkeypatch):
    def score_one(_row):
        return SimpleNamespace(
            score=500, probability=0.3, reason_codes=["RC:LOW_INCOME", "UNKNOWN", "RC:LOW_INCOME"]
        )

    snapshot = SimpleNamespace(
        scorecard=SimpleNamespace(score_one=score_one), model_version="v1", artifact_sha256="b" * 64
    )
    monkeypatch.setattr(api, "_load_model_snapshot", lambda _principal: snapshot)
    monkeypatch.setattr(api, "_store", SqliteDecisionStore(tmp_path / "sample.db"))
    return TestClient(api.app)


def test_minimal_application_and_retries(app_client, monkeypatch):
    headers = {"Idempotency-Key": str(uuid4())}

    def submit():
        return (
            app_client.post("/applications", json=CASE, headers=headers).raise_for_status().json()
        )

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda _: submit(), range(8)))
    result = results[0]
    assert all(r == result for r in results)
    assert set(result) == {"decision_id", "outcome", "guidance"}
    assert [c["source"] for c in result["guidance"]] == ["guide-fa-v1-1", "guide-fa-v1-4"]
    queue = app_client.get("/decisions").json()
    assert len(queue) == 1 and queue[0]["decision_id"] == result["decision_id"]
    assert "features" not in queue[0]
    assert app_client.get("/decisions?limit=101").status_code == 422
    assert (
        app_client.post("/applications", json=dict(CASE, age=39), headers=headers).status_code
        == 409
    )
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "other")
    assert app_client.get("/decisions").json() == []
    assert submit()["decision_id"] != result["decision_id"]


def test_score_retry_without_reloading_model(app_client, monkeypatch):
    headers = {"Idempotency-Key": str(uuid4())}
    data = dict(CASE, person_id="opaque")
    result = app_client.post("/score", json=data, headers=headers).raise_for_status()
    monkeypatch.setattr(api, "_load_model_snapshot", lambda _: pytest.fail("Unexpected scoring"))
    assert app_client.post("/score", json=data, headers=headers).json() == result.json()
    assert (
        app_client.post("/score", json=dict(data, person_id="other"), headers=headers).status_code
        == 409
    )


def test_reject_identifying_columns(app_client):
    response = app_client.post("/applications", json=dict(CASE, phone="PRIVATE"))
    assert response.status_code == 422
    assert "PRIVATE" not in response.text and "phone" not in response.text
    assert app_client.get("/decisions").json() == []


@pytest.mark.parametrize("model_reply", ["0", "untrusted response", None])
def test_grounded_followup(app_client, monkeypatch, model_reply):
    def complete(request):
        assert "62000" not in str(request)
        if model_reply is None:
            raise TimeoutError()
        return SimpleNamespace(content=model_reply)

    fake = SimpleNamespace(mode="external-configured", complete=complete)
    monkeypatch.setattr(api, "_guide_llm", fake)
    path = "/applications/guidance"
    reply = app_client.post(path, json={"topic": "improve"}).raise_for_status().json()
    assert reply["source"] == "guide-fa-v1-5"
    assert "تضمین نمی‌کند" in reply["text"]
    assert "untrusted" not in reply["text"]
    assert reply["method"] == ("extractive" if model_reply == "0" else "local")
    assert app_client.post(path, json={"topic": "amount", "phone": "private"}).status_code == 422
    assert app_client.get("/decisions").json() == []


def test_history_across_pages_and_tenants(app_client, monkeypatch):
    from nexus.domain.models import Decision, DecisionOutcome

    original = Decision(
        decision_id="case-000",
        person_id="opaque",
        tenant_id="local",
        model_version="v1",
        score=530,
        probability=0.3,
        outcome=DecisionOutcome.DECLINE,
    )
    empty = app_client.get("/dashboard").raise_for_status().json()
    assert empty == {
        "items": [], "counts": {"decline": 0, "approve": 0, "refer": 0}, "guaranteed": 0
    }
    for i in range(103):
        api._store.save(original.model_copy(update={"decision_id": f"case-{i:03d}"}))
    api._store.save(original.model_copy(update={"decision_id": "foreign", "tenant_id": "other"}))
    api._store.save(original.model_copy(update={"decision_id": "different", "person_id": "other"}))

    def search(**params):
        return app_client.post("/decisions/search", json=params).raise_for_status().json()

    overview = app_client.get("/dashboard").raise_for_status().json()
    assert overview["counts"] == {"decline": 104, "approve": 0, "refer": 0}
    assert overview["items"] == search(limit=6)["items"]
    assert all("features" not in item for item in overview["items"])
    page = search(person_id="opaque", limit=100)
    assert len(page["items"]) == 100
    assert page["items"][0]["decision_id"] == "case-102"
    api._store.save(original.model_copy(update={"decision_id": "newer"}))
    tail = search(person_id="opaque", before=page["next"])
    assert [d["decision_id"] for d in tail["items"]] == ["case-002", "case-001", "case-000"]
    assert tail["next"] is None
    assert search(decision_id="case-000")["items"][0]["person_id"] == "opaque"
    assert search(outcome="approve")["items"] == []
    assert search(decision_id="foreign")["items"] == []
    assert app_client.post("/decisions/search", json={"tenant_id": "other"}).status_code == 422
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "other")
    assert [d["decision_id"] for d in search(person_id="opaque")["items"]] == ["foreign"]
    assert app_client.get("/dashboard").json()["counts"]["decline"] == 1
    monkeypatch.setenv("NEXUS_DEV_SCOPES", "application:create")
    assert app_client.get("/dashboard").status_code == 403


def test_busy_guide_returns_local_passage(monkeypatch):
    from threading import BoundedSemaphore, Event

    from nexus.application import applicant_guide

    started, release = Event(), Event()

    def slow_provider(request):
        started.set()
        assert release.wait(5)
        return SimpleNamespace(content="0")

    monkeypatch.setattr(applicant_guide, "_provider_slots", BoundedSemaphore(1))
    provider = SimpleNamespace(mode="external-configured", complete=slow_provider)

    def ask():
        return applicant_guide.answer_question("improve", api._guide, provider)

    with ThreadPoolExecutor(max_workers=1) as pool:
        first = pool.submit(ask)
        try:
            assert started.wait(2)
            assert ask()["method"] == "local"
        finally:
            release.set()
        assert first.result()["method"] == "extractive"
    assert ask()["method"] == "extractive"


def test_guide_provider_wire_payload(app_client, monkeypatch):
    import json
    from importlib import import_module

    from openai import DefaultHttpxClient

    from nexus.adapters.llm_echo import InMemoryCache, build_llm_routes
    from nexus.application.applicant_guide import QUESTIONS

    httpx = import_module(
        next(
            c.__module__.split(".")[0] for c in DefaultHttpxClient.__mro__ if c.__name__ == "Client"
        )
    )
    sent = []

    def respond(self, request, **kwargs):
        sent.append((str(request.url), json.loads(request.content)))
        return httpx.Response(
            200,
            request=request,
            json={
                "id": "test",
                "created": 1,
                "object": "chat.completion",
                "model": "pilot",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "0"},
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", respond)
    monkeypatch.setenv("NEXUS_LLM_API_KEY", "fixture")
    monkeypatch.setenv("NEXUS_LLM_BASE_URL", "https://example.invalid/v1")
    monkeypatch.setenv("NEXUS_LLM_MODEL", "pilot")
    monkeypatch.setenv("NEXUS_ALLOW_LLM_DATA_EGRESS", "true")
    monkeypatch.setenv("NEXUS_LLM_SCOPE", "guide-only")
    manager, guide = build_llm_routes(InMemoryCache())
    monkeypatch.setattr(api, "_guide_llm", guide)
    monkeypatch.setattr(api, "_llm", manager)

    for _ in range(2):
        reply = app_client.post("/applications/guidance", json={"topic": "improve"}).json()
        assert reply["method"] == "extractive"
    assert len(sent) == 1
    url, body = sent[0]
    assert url == "https://example.invalid/v1/chat/completions"
    assert body["model"] == "pilot"
    assert body["max_tokens"] == 8
    title = QUESTIONS["improve"]
    passage = next(c.text for c in api._guide.chunks if c.title == title)
    expected = [title, *(f"{i}: {s}" for i, s in enumerate(passage.split(". ")[:-1]))]
    assert body["messages"] == [
        {
            "role": "system",
            "content": "Select the most relevant sentence. Return its zero-based index only.",
        },
        {"role": "user", "content": "\n".join(expected)},
    ]


@pytest.mark.parametrize("field", ["metric_name", "period", "actual", "plan"])
def test_manager_invalid_inputs(app_client, field):
    body = {"metric_name": "rate", "period": "Q4", "actual": 0, "plan": 0}
    body[field] = "   " if field in {"metric_name", "period"} else "NaN"
    assert app_client.post("/support/fpa-investigate", json=body).status_code == 422


def test_manager_invalid_id(app_client):
    assert app_client.post("/score", json=dict(CASE, person_id="   ")).status_code == 422
    assert app_client.get("/decisions").json() == []


def test_plan_terms_are_separate_from_credit_and_bound_to_retry(app_client, monkeypatch):
    snapshot = api._load_model_snapshot(None)
    monkeypatch.setattr(api._scorecard_loader, "load_version", lambda *args: snapshot)
    records = []
    for plan_id, count, guarantee in [("short-v1", 4, False), ("extended-v1", 12, True)]:
        headers = {"Idempotency-Key": str(uuid4())}
        payload = dict(CASE, plan_id=plan_id)
        response = app_client.post("/applications", json=payload, headers=headers)
        receipt = response.raise_for_status().json()
        assert receipt["plan"] == {
            "plan_id": plan_id,
            "installments": count,
            "guarantee_required": guarantee,
        }
        assert app_client.post("/applications", json=payload, headers=headers).json() == receipt
        assert app_client.post("/applications", json=CASE, headers=headers).status_code == 409
        detail = app_client.get("/decisions/" + receipt["decision_id"]).raise_for_status().json()
        assert detail["plan"] == receipt["plan"]
        replay = (
            app_client.post(
                "/decisions/" + receipt["decision_id"] + "/replay", json={"mode": "historical"}
            )
            .raise_for_status()
            .json()
        )
        assert replay["original_plan"] == receipt["plan"]
        assert not replay["outcome_changed"]
        records.append(detail)
    for field in ("probability", "outcome", "features", "score", "reason_codes", "expected_loss"):
        assert records[0][field] == records[1][field]
    assert len(app_client.get("/decisions").json()) == 2
    for extra in [{"plan_id": "unknown"}, {"guarantee_required": False}]:
        assert app_client.post("/applications", json={**CASE, **extra}).status_code == 422


@pytest.mark.parametrize(
    "plan_id,phrase",
    [
        ("short-v1", "به ضمانت نیاز ندارد"),
        ("extended-v1", "در این مرحله نیازی"),
        (None, "ثبت نشده"),
    ],
)
def test_local_plan_explanation(app_client, monkeypatch, plan_id, phrase):
    audit = []
    monkeypatch.setattr(
        api, "_agent_audit", SimpleNamespace(log_turn=lambda **kw: audit.append(kw))
    )
    monkeypatch.setattr(api, "_retriever", None)
    monkeypatch.setattr(api, "_llm", None)
    receipt = app_client.post("/applications", json=dict(CASE, plan_id=plan_id)).json()
    body = {"decision_id": receipt["decision_id"], "question": "چرا ضامن لازم است؟"}
    answer = app_client.post("/support/explain", json=body).raise_for_status().json()
    assert phrase in answer["explanation"]
    assert answer["provider_mode"] == "local"
    assert answer["cited_chunk_ids"] == ([plan_id] if plan_id else [])
    assert audit[0]["citations"] == answer["citations"]
    assert audit[0]["tools"] == ["get_decision", "read_plan_terms"]
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "other")
    assert app_client.post("/support/explain", json=body).status_code == 404
    assert len(audit) == 1


def test_guarantee_search(app_client, monkeypatch):
    snapshot = api._load_model_snapshot(None)
    snapshot.scorecard.score_one = lambda _: SimpleNamespace(
        score=600, probability=0.01, reason_codes=[]
    )
    ids = []
    for plan in ["extended-v1", None, "short-v1", "extended-v1"]:
        receipt = app_client.post("/applications", json=dict(CASE, plan_id=plan)).json()
        ids.append(receipt["decision_id"])
    snapshot.scorecard.score_one = lambda _: SimpleNamespace(
        score=450, probability=0.7, reason_codes=[]
    )
    app_client.post("/applications", json=dict(CASE, plan_id="extended-v1")).raise_for_status()

    overview = app_client.get("/dashboard").raise_for_status().json()
    assert overview["guaranteed"] == 2
    assert overview["counts"] == {"approve": 4, "refer": 0, "decline": 1}

    def search(**kwargs):
        criteria = dict(outcome="approve", limit=1, guarantee_required=True)
        return (
            app_client.post("/decisions/search", json=criteria | kwargs).raise_for_status().json()
        )

    first = search()
    assert first["items"][0]["decision_id"] == ids[3]
    assert first["items"][0]["guarantee_required"] is True
    second = search(before=first["next"])
    assert second["items"][0]["decision_id"] == ids[0]
    assert second["next"] is None
    assert search(decision_id=ids[1])["items"] == []
    without = search(guarantee_required=False)
    assert without["items"][0]["decision_id"] == ids[2]
    assert without["next"] is None
    assert (
        app_client.post("/decisions/search", json={"guarantee_required": "false"}).status_code
        == 422
    )
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "other")
    assert search()["items"] == []


def test_guarantee_review_race_and_access(app_client, monkeypatch):
    snapshot = api._load_model_snapshot(None)
    snapshot.scorecard.score_one = lambda _: SimpleNamespace(
        score=600, probability=0.01, reason_codes=[]
    )

    def create(plan):
        receipt = app_client.post("/applications", json=dict(CASE, plan_id=plan)).json()
        return "/decisions/" + receipt["decision_id"]

    path = create("extended-v1")
    original = app_client.get(path).json()

    def update(status, rev, target=path):
        return app_client.post(target + "/guarantee", json={"status": status, "revision": rev})

    assert update("received", 0, create("short-v1")).status_code == 409
    assert update("verified", 0).status_code == 409
    for scope in ["decision:read", "guarantee:review", "application:create"]:
        monkeypatch.setenv("NEXUS_DEV_SCOPES", scope)
        assert update("received", 0).status_code == 403
    monkeypatch.setenv("NEXUS_DEV_SCOPES", "decision:read guarantee:review")
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "other")
    assert update("received", 0).status_code == 404
    monkeypatch.setenv("NEXUS_DEV_TENANT_ID", "local")
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: update("received", 0).status_code, range(2)))
    assert sorted(results) == [200, 409]
    assert update("correction", 1).status_code == 200
    assert update("verified", 2).status_code == 409
    assert update("received", 2).status_code == 200
    assert update("verified", 3).status_code == 200
    assert update("correction", 4).status_code == 409
    final = app_client.get(path).json()
    history = final.pop("guarantee_history")
    assert [item["status"] for item in history] == [
        "received",
        "correction",
        "received",
        "verified",
    ]
    assert original.pop("guarantee_history") == []
    assert original == final
    rows = app_client.post("/decisions/search", json={"guarantee_required": True}).json()["items"]
    assert rows[0]["guarantee_status"] == "verified"


def test_support_uses_latest_authorized_guarantee_event(app_client, monkeypatch):
    snapshot = api._load_model_snapshot(None)
    snapshot.scorecard.score_one = lambda _: SimpleNamespace(
        score=600, probability=0.01, reason_codes=[]
    )
    receipt = app_client.post("/applications", json=dict(CASE, plan_id="extended-v1")).json()
    decision_id = receipt["decision_id"]
    audit = []
    monkeypatch.setattr(
        api, "_agent_audit", SimpleNamespace(log_turn=lambda **kw: audit.append(kw))
    )
    monkeypatch.setattr(api, "_llm", None)

    def ask():
        body = {"decision_id": decision_id, "question": "وضعیت ضمانت چیست؟"}
        return app_client.post("/support/explain", json=body).raise_for_status().json()

    assert ask()["guarantee_revision"] == 0
    for revision, (status, phrase) in enumerate(
        [
            ("received", "در انتظار بررسی"),
            ("correction", "نیاز به اصلاح"),
            ("received", "در انتظار بررسی"),
            ("verified", "تأیید شده است"),
        ]
    ):
        events = (
            app_client.post(
                f"/decisions/{decision_id}/guarantee", json={"revision": revision, "status": status}
            )
            .raise_for_status()
            .json()
        )
        reply = ask()
        assert reply["guarantee_revision"] == revision + 1
        assert phrase in reply["explanation"]
        assert reply["cited_chunk_ids"] == ["extended-v1", f"guarantee-{revision + 1}"]
        assert reply["citations"][-1]["recorded_at"] == events[-1]["recorded_at"]
        assert audit[-1]["citations"] == reply["citations"]
    monkeypatch.setenv("NEXUS_DEV_SCOPES", "support:explain")
    restricted = ask()
    assert restricted["guarantee_revision"] is None
    assert restricted["cited_chunk_ids"] == ["extended-v1"]
    assert "تأیید شده است" not in restricted["explanation"]
    assert "read_guarantee_history" not in audit[-1]["tools"]
