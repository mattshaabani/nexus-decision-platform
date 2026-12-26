import { useDecisionSubmission } from "../useDecisionSubmission";
import {useAccess} from "../access";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { ScoreResponse } from "../api";
import { formatNumber, outcomeLabel, outcomeTone } from "../demoData";

const initialForm = {
  person_id: "demo-applicant-01",
  income: "55000",
  age: "35",
  utilisation: "0.35",
  ead: "10000",
};

export default function DecisioningPage() {
  const {can}=useAccess();
  const score = useDecisionSubmission(api.score);
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState<ScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await score({
        person_id: form.person_id.trim(),
        income: Number(form.income),
        age: Number(form.age),
        utilisation: Number(form.utilisation),
        ead: Number(form.ead),
      }));
    } catch {
      setError("نتیجه دریافت نشد. ممکن است درخواست ثبت شده باشد. بدون تغییر ورودی‌ها در همین صفحه دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>آزمایش تصمیم</h1>
          <p>اجرای یک درخواست نمونه از طریق API محلی</p>
        </div>
        <span className="status-pill neutral">محیط آزمایشی</span>
      </section>
      <div className="demo-banner" role="note">
        این ابزار برای داده ساختگی است. اطلاعات واقعی اشخاص را وارد نکنید.
      </div>
      <div className="sandbox-layout">
        <section className="workspace-panel">
          <h2>ورودی‌های امتیازدهی</h2>
          <p className="panel-intro">فقط شناسه نمونه و ویژگی‌های زیر به سرویس تصمیم‌گیری محلی فرستاده می‌شود.</p>
          <form className="form-grid" onSubmit={submit} onChange={() => { setResult(null); setError(null); }}>
            <label>
              شناسه نمونه
              <input
                disabled={busy}
                required
                maxLength={128}
                pattern=".*\S.*"
                value={form.person_id}
                dir="ltr"
                onChange={(event) => setForm({ ...form, person_id: event.target.value })}
              />
            </label>
            <label>
              درآمد ماهانه نمونه
              <span className="input-with-unit">
                <input
                  disabled={busy}
                  type="number"
                  required
                  min={1}
                  max={10000000}
                  value={form.income}
                  onChange={(event) => setForm({ ...form, income: event.target.value })}
                />
                <span>واحد نمونه</span>
              </span>
            </label>
            <label>
              سن
              <input
                disabled={busy}
                type="number"
                required
                min={18}
                max={100}
                value={form.age}
                onChange={(event) => setForm({ ...form, age: event.target.value })}
              />
            </label>
            <label>
              استفاده از اعتبار جاری
              <span className="input-with-unit">
                <input
                  disabled={busy}
                  type="number"
                  required
                  min={0}
                  max={1}
                  step="0.01"
                  value={form.utilisation}
                  onChange={(event) => setForm({ ...form, utilisation: event.target.value })}
                />
                <span>از ۰ تا ۱</span>
              </span>
            </label>
            <label>
              مبلغ مواجهه نمونه
              <span className="input-with-unit">
                <input
                  disabled={busy}
                  type="number"
                  required
                  min={1}
                  max={50000000}
                  value={form.ead}
                  onChange={(event) => setForm({ ...form, ead: event.target.value })}
                />
                <span>واحد نمونه</span>
              </span>
            </label>
            <button className="button button-primary form-submit" type="submit" disabled={busy}>
              {busy ? "در حال اجرای نمونه…" : error ? "تلاش دوباره" : "اجرای تصمیم"}
            </button>
          </form>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </section>

        <section className="workspace-panel result-panel" aria-live="polite">
          <h2>نتیجه ارزیابی</h2>
          {!result && !busy && (
            <div className="empty-state">
              پس از اجرای نمونه، نتیجه و شناسه تصمیم در این بخش نمایش داده می‌شود.
            </div>
          )}
          {busy && <p className="loading-state">درخواست به API محلی ارسال شد…</p>}
          {result && (
            <div className="decision-result">
              <span className={`status-pill ${outcomeTone(result.outcome)}`}>{outcomeLabel(result.outcome)}</span>
              <dl className="result-list">
                <div><dt>امتیاز</dt><dd>{formatNumber(result.score, 1)}</dd></div>
                <div><dt>احتمال نکول</dt><dd>{formatNumber(result.probability * 100, 2)}٪</dd></div>
                <div><dt>زیان مورد انتظار</dt><dd>{result.expected_loss == null ? "—" : `${formatNumber(result.expected_loss, 0)} واحد نمونه`}</dd></div>
                <div><dt>نسخه سیاست</dt><dd dir="ltr">{result.policy_version ?? "—"}</dd></div>
              </dl>
              <p className="reason-codes">کدهای دلیل: {result.reason_codes.join("، ") || "ثبت نشده"}</p>
              <p className="record-id">شناسه تصمیم <b dir="ltr">{result.decision_id}</b></p>
              {can("decision:read")&&<Link className="button button-secondary" to={`/decisions/${result.decision_id}`}>
                بررسی تصمیم و شواهد
              </Link>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
