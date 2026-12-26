"""Answer guarantee questions from immutable decision terms, without provider calls."""

import re
import unicodedata

from nexus.domain.models import Decision, DecisionOutcome


def guarantee_answer(question: str, decision: Decision) -> dict | None:
    normalized = unicodedata.normalize("NFKC", question).casefold()
    normalized = "".join(c for c in normalized if not unicodedata.combining(c)).replace("ي", "ی")
    if not re.search(r"ضمانت|ضامن|تضمین|وثیقه|guarantee|guarantor|collateral", normalized):
        return None

    plan = decision.plan
    citations = []
    if not plan:
        text = (
            "شرایط طرح در این پرونده ثبت نشده است. "
            "برای بررسی نیاز به ضمانت، قرارداد طرح را بررسی کنید."
        )
    else:
        count = str(plan.installments).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))
        title = f"طرح آزمایشی {count} قسطی"
        requirement = "با ضمانت" if plan.guarantee_required else "بدون ضمانت"
        citations.append(
            {
                "chunk_id": plan.plan_id,
                "title": title,
                "source": "decision.plan",
                "excerpt": f"{title} · {requirement}",
            }
        )
        if not plan.guarantee_required:
            text = f"طبق شرایط ثبت‌شده، {title} به ضمانت نیاز ندارد."
        else:
            text = f"ضمانت از شرایط {title} است و به امتیاز متقاضی بستگی ندارد. "
            text += (
                "پس از تأیید اعتبار، بررسی ضمانت باقی می‌ماند. در نسخه آزمایشی مدرکی دریافت نمی‌شود."
                if decision.outcome == DecisionOutcome.APPROVE
                else "در این مرحله نیازی به ارائه ضمانت نیست."
            )
    return {
        "decision_id": decision.decision_id,
        "outcome": decision.outcome.value,
        "explanation": text,
        "citations": citations,
        "model": "plan-terms-v1",
        "provider": "local",
        "provider_mode": "local",
        "cached": False,
        "cost_usd": 0.0,
        "grounding": "recorded-plan" if plan else "plan-unavailable",
        "retrieval_status": "recorded" if plan else "no-match",
        "citation_status": "recorded-plan" if plan else "no-policy-context",
        "cited_chunk_ids": [plan.plan_id] if plan else [],
    }
