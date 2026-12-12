"""Policy retriever tests."""

from nexus.adapters.policy_retriever import MarkdownPolicyRetriever


def test_retrieve_utilisation():
    r = MarkdownPolicyRetriever("data/policy")
    hits = r.retrieve("credit utilisation decline", top_k=3)
    assert len(hits) >= 1
    assert any("util" in h.chunk.title.lower() or "util" in h.chunk.text.lower() for h in hits)


def test_retrieve_persian_with_script_and_half_space_variants(tmp_path):
    (tmp_path / "credit.md").write_text(
        "## اعتبار كارت\n\nبازپرداخت اقساطى و سقف‌اعتبار.\n",
        encoding="utf-8",
    )
    retriever = MarkdownPolicyRetriever(tmp_path)

    hits = retriever.retrieve("اعتبار کارت بازپرداخت اقساطی سقف اعتبار")

    assert len(hits) == 1
    assert hits[0].chunk.title == "اعتبار كارت"