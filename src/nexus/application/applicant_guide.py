"""Assemble Persian guidance from the decision's actual adverse drivers."""

import logging
from threading import BoundedSemaphore

from nexus.domain.llm_gateway import LLMMessage, LLMPort, LLMRequest
from nexus.domain.rag import PolicyRetrieverPort

# Keep slow guide calls from consuming the entire API worker pool.
_provider_slots = BoundedSemaphore(3)

TOPICS = {
    "RC:LOW_INCOME": "بررسی درآمد",
    "RC:INCOME_BAND": "بررسی درآمد",
    "RC:HIGH_UTILISATION": "اعتبار مصرف‌شده",
    "RC:UTILISATION_BAND": "اعتبار مصرف‌شده",
    "RC:AGE_BAND": "بررسی سن",
}


def guidance(codes: list[str], retriever: PolicyRetrieverPort) -> list[dict[str, str]]:
    topics = dict.fromkeys(TOPICS[c] for c in codes if c in TOPICS)
    items = []
    for title in [*topics, "بازبینی درخواست"]:
        for hit in retriever.retrieve(title, top_k=4):
            chunk = hit.chunk
            if chunk.title == title and chunk.source.endswith("/guide-fa-v1.md"):
                items.append({"title": title, "text": chunk.text, "source": chunk.chunk_id})
                break
    return items


QUESTIONS = {
    "improve": "چگونه امتیازم را بهتر کنم؟",
    "amount": "آیا مبلغ کمتر نتیجه را تغییر می‌دهد؟",
    "review": "چگونه درخواست بازبینی بدهم؟",
}


def answer_question(topic: str, retriever: PolicyRetrieverPort, llm: LLMPort) -> dict | None:
    """Extract an answer to a fixed question. Never send case data to the model."""
    title = QUESTIONS[topic]
    passages = [
        hit.chunk
        for hit in retriever.retrieve(title, top_k=8)
        if hit.chunk.title == title and hit.chunk.source.endswith("/guide-fa-v1.md")
    ]
    if not passages:
        return None
    source = passages[0]
    answer = source.text
    method = "local"
    if llm.mode == "external-configured":
        # Only verbatim sentences from this topic may be displayed. Preserve
        # the closing qualification even when the model selects a shorter answer.
        sentences = answer.split(". ")
        request = LLMRequest(
            messages=(
                LLMMessage(
                    "system", "Select the most relevant sentence. Return its zero-based index only."
                ),
                LLMMessage(
                    "user",
                    title + "\n" + "\n".join(f"{i}: {s}" for i, s in enumerate(sentences[:-1])),
                ),
            ),
            max_tokens=8,
        )
        if len(sentences) > 1 and _provider_slots.acquire(blocking=False):
            try:
                choice = llm.complete(request).content.strip()
                if choice in {str(i) for i in range(len(sentences) - 1)}:
                    answer = sentences[int(choice)] + ". " + sentences[-1]
                    method = "extractive"
            except Exception:
                logging.getLogger(__name__).warning("Using local applicant guidance")
            finally:
                _provider_slots.release()
    return {"text": answer, "source": source.chunk_id, "method": method}
