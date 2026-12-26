import { useState } from "react";
import { api } from "../api";
import type { FPAResponse } from "../api";

export default function FpaPage() {
  const [form, setForm] = useState({
    metric_name: "default_rate",
    actual: "0.042",
    plan: "0.035",
    period: "2026-Q3",
  });
  const [result, setResult] = useState<FPAResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.fpaInvestigate({
        metric_name: form.metric_name.trim(),
        period: form.period.trim(),
        actual: Number(form.actual),
        plan: Number(form.plan),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>تحلیل انحراف برنامه</h1>
          <p>خلاصه متنی برای مقایسه مقدار واقعی و برنامه</p>
        </div>
        <span className="status-pill neutral">تحلیل کمکی</span>
      </section>
      <div className="demo-banner" role="note">
        خروجی فقط برای توضیح است؛ برنامه مالی را ثبت نمی‌کند و تصمیم اعتباری را تغییر نمی‌دهد.
      </div>
      <div className="sandbox-layout">
        <section className="workspace-panel">
          <h2>ورودی تحلیل</h2>
          <form className="form-grid" onSubmit={submit} onChange={() => { setResult(null); setError(null); }}>
            <label>
              نام شاخص
              <input
                disabled={busy}
                required
                pattern=".*\S.*"
                value={form.metric_name}
                onChange={(event) => setForm({ ...form, metric_name: event.target.value })}
              />
            </label>
            <label>
              مقدار واقعی
              <input
                disabled={busy}
                type="number"
                required
                step="0.001"
                value={form.actual}
                onChange={(event) => setForm({ ...form, actual: event.target.value })}
              />
            </label>
            <label>
              مقدار برنامه
              <input
                disabled={busy}
                type="number"
                required
                step="0.001"
                value={form.plan}
                onChange={(event) => setForm({ ...form, plan: event.target.value })}
              />
            </label>
            <label>
              دوره
              <input
                disabled={busy}
                required
                pattern=".*\S.*"
                value={form.period}
                onChange={(event) => setForm({ ...form, period: event.target.value })}
              />
            </label>
            <button className="button button-primary form-submit" type="submit" disabled={busy}>
              {busy ? "در حال تحلیل…" : "تحلیل انحراف"}
            </button>
          </form>
          {error && <p className="inline-error" role="alert">تحلیل ناموفق بود: {error}</p>}
        </section>
        <section className="workspace-panel result-panel" aria-live="polite">
          <h2>خلاصه تحلیل</h2>
          {result ? (
            <>
              <p className="analysis-copy">{result.summary}</p>
              <p className="muted-copy">{result.grounding} · {result.model}</p>
            </>
          ) : (
            <div className="empty-state">
              {busy ? "درخواست به API محلی ارسال شد…" : "پس از تحلیل، خلاصه و منبع پاسخ در اینجا نمایش داده می‌شود."}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
