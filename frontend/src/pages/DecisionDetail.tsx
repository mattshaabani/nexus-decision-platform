import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import type { DecisionDetail as DecisionDetailType, ExplainResponse } from "../api";
import { demoDecisionDetails, formatNumber, outcomeLabel, outcomeTone } from "../demoData";

type EvidenceLayer = "model" | "policy" | "inputs";
type LoadedDecision = {
  id: string;
  data: DecisionDetailType | null;
  error: string | null;
  loading: boolean;
};
type DecisionActions = {
  id: string;
  replay: Record<string, unknown> | null;
  explanation: ExplainResponse | null;
  error: string | null;
  busy: boolean;
};

function displayTime(value?: string): string {
  if (!value) return "زمان ثبت نشده";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fa-IR-u-ca-gregory", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function DecisionDetailPage() {
  const { id = "" } = useParams();
  const [loaded, setLoaded] = useState<LoadedDecision>({
    id: "",
    data: null,
    error: null,
    loading: true,
  });
  const [actions, setActions] = useState<DecisionActions>({
    id: "",
    replay: null,
    explanation: null,
    error: null,
    busy: false,
  });
  const [layer, setLayer] = useState<EvidenceLayer>("model");
  const sample = demoDecisionDetails[id] ?? null;
  const isDemo = sample !== null;
  const data = sample ?? (loaded.id === id ? loaded.data : null);
  const loading = !isDemo && (loaded.id !== id || loaded.loading);
  const error = isDemo ? null : loaded.id === id ? loaded.error : null;
  const actionState = actions.id === id ? actions : null;

  useEffect(() => {
    if (demoDecisionDetails[id]) return;
    let active = true;
    api
      .decision(id)
      .then((result) => {
        if (active) setLoaded({ id, data: result, error: null, loading: false });
      })
      .catch((reason: unknown) => {
        if (active) {
          setLoaded({
            id,
            data: null,
            error: reason instanceof Error ? reason.message : String(reason),
            loading: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function replayDecision() {
    setActions({ id, replay: null, explanation: null, error: null, busy: true });
    try {
      const replay = await api.replay(id);
      setActions({ id, replay, explanation: null, error: null, busy: false });
    } catch (reason) {
      setActions({
        id,
        replay: null,
        explanation: null,
        error: reason instanceof Error ? reason.message : String(reason),
        busy: false,
      });
    }
  }

  async function explainDecision() {
    setActions({ id, replay: null, explanation: null, error: null, busy: true });
    try {
      const explanation = await api.explain(id, "دلایل این تصمیم چیست؟");
      setActions({ id, replay: null, explanation, error: null, busy: false });
    } catch (reason) {
      setActions({
        id,
        replay: null,
        explanation: null,
        error: reason instanceof Error ? reason.message : String(reason),
        busy: false,
      });
    }
  }

  if (loading) {
    return <p className="loading-state">در حال دریافت رکورد تصمیم…</p>;
  }
  if (error && !data) {
    return (
      <section className="workspace-panel">
        <h1>رکورد تصمیم در دسترس نیست</h1>
        <p className="inline-error" role="alert">{error}</p>
        <Link className="button button-secondary" to="/applications">بازگشت به صف</Link>
      </section>
    );
  }
  if (!data) return <p className="empty-state">رکورد تصمیمی برای این شناسه پیدا نشد.</p>;

  const featureRows = Object.entries(data.features ?? {});
  const currentTime = displayTime(data.created_at);

  return (
    <div className="page-stack">
      <section className="page-heading decision-heading">
        <div>
          <Link className="back-link" to="/applications">بازگشت به صف درخواست‌ها</Link>
          <h1>جزئیات تصمیم</h1>
          <p dir="ltr" className="record-id-heading">{data.decision_id}</p>
        </div>
        <span className={`status-pill ${outcomeTone(data.outcome)}`}>{outcomeLabel(data.outcome)}</span>
      </section>

      {isDemo && (
        <div className="demo-banner" role="note">
          این رکورد برای نمایش رابط کاربری ساخته شده است؛ مشخصات و زمان‌ها ساختگی‌اند.
        </div>
      )}
      {!isDemo && (
        <div className="demo-banner" role="note">
          این رکورد از API محلی خوانده شده است. زمان ثبت موجود است؛ زمان مستقل هر مرحله در پاسخ API ارائه نشده.
        </div>
      )}

      <section className="decision-facts">
        <div><span>احتمال نکول</span><strong>{formatNumber(data.probability * 100, 2)}٪</strong></div>
        <div><span>امتیاز</span><strong>{formatNumber(data.score, 1)}</strong></div>
        <div><span>مدل</span><strong dir="ltr">{data.model_version}</strong></div>
        <div><span>سیاست</span><strong dir="ltr">{data.policy_version ?? "—"}</strong></div>
        <div><span>زیان مورد انتظار</span><strong>{data.expected_loss == null ? "—" : `${formatNumber(data.expected_loss, 0)} واحد نمونه`}</strong></div>
        <div><span>زمان ثبت</span><strong>{currentTime}</strong></div>
      </section>

      <section className="workspace-panel">
        <div className="section-heading">
          <div>
            <h2>مسیر تصمیم</h2>
            <p>{isDemo ? "نمونه مرحله‌ها و زمان‌های نمایشی" : "خلاصه مراحل از رکورد تصمیم موجود"}</p>
          </div>
          <span className="status-pill neutral">{isDemo ? "داده ساختگی" : "رکورد API"}</span>
        </div>
        <ol className="decision-route">
          <li className="route-complete">
            <span className="route-node" aria-hidden="true" />
            <div><strong>ورودی ویژگی‌ها</strong><small>{featureRows.length} ویژگی ثبت‌شده</small></div>
            <time>{isDemo ? "۱۰:۳۸:۰۰" : "زمان جداگانه ثبت نشده"}</time>
          </li>
          <li className="route-complete">
            <span className="route-node" aria-hidden="true" />
            <div><strong>امتیازدهی مدل</strong><small dir="ltr">{data.model_version}</small></div>
            <time>{isDemo ? "۱۰:۳۸:۰۱" : "زمان جداگانه ثبت نشده"}</time>
          </li>
          <li className="route-complete">
            <span className="route-node" aria-hidden="true" />
            <div><strong>اعمال سیاست</strong><small dir="ltr">{data.policy_version ?? "نسخه ثبت نشده"}</small></div>
            <time>{isDemo ? "۱۰:۳۸:۰۲" : "زمان جداگانه ثبت نشده"}</time>
          </li>
          <li className="route-outcome">
            <span className="route-node" aria-hidden="true" />
            <div><strong>نتیجه ثبت‌شده</strong><small>{outcomeLabel(data.outcome)}</small></div>
            <time>{isDemo ? "۱۰:۳۸:۰۲" : currentTime}</time>
          </li>
        </ol>
      </section>

      <section className="workspace-panel evidence-panel">
        <div className="section-heading">
          <div>
            <h2>شواهد تصمیم</h2>
            <p>مدل، سیاست و ورودی‌ها جداگانه بررسی می‌شوند.</p>
          </div>
        </div>
        <div className="evidence-tabs" role="group" aria-label="لایه‌های شواهد">
          {([
            ["model", "خروجی مدل"],
            ["policy", "سیاست"],
            ["inputs", "ویژگی‌های ورودی"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={layer === value}
              className={layer === value ? "evidence-tab active" : "evidence-tab"}
              onClick={() => setLayer(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="evidence-content">
          {layer === "model" && (
            <dl className="result-list">
              <div><dt>نسخه مدل</dt><dd dir="ltr">{data.model_version}</dd></div>
              <div><dt>امتیاز</dt><dd>{formatNumber(data.score, 1)}</dd></div>
              <div><dt>احتمال نکول</dt><dd>{formatNumber(data.probability * 100, 2)}٪</dd></div>
              <div><dt>کدهای دلیل</dt><dd dir="ltr">{data.reason_codes.join(", ") || "—"}</dd></div>
            </dl>
          )}
          {layer === "policy" && (
            <dl className="result-list">
              <div><dt>نسخه سیاست</dt><dd dir="ltr">{data.policy_version ?? "ثبت نشده"}</dd></div>
              <div><dt>نتیجه نهایی</dt><dd>{outcomeLabel(data.outcome)}</dd></div>
              <div><dt>LGD</dt><dd>{data.lgd == null ? "—" : formatNumber(data.lgd, 3)}</dd></div>
              <div><dt>زیان مورد انتظار</dt><dd>{data.expected_loss == null ? "—" : `${formatNumber(data.expected_loss, 0)} واحد نمونه`}</dd></div>
            </dl>
          )}
          {layer === "inputs" && (
            featureRows.length > 0 ? (
              <div className="table-scroll">
                <table className="data-table compact-table">
                  <thead><tr><th scope="col">ویژگی</th><th scope="col">مقدار</th></tr></thead>
                  <tbody>{featureRows.map(([name, value]) => (
                    <tr key={name}><td dir="ltr">{name}</td><td>{formatNumber(value, 2)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="empty-state">ویژگی ورودی در این رکورد موجود نیست.</p>
          )}
        </div>
      </section>

      <section className="workspace-panel audit-panel">
        <div>
          <h2>بازبینی و توضیح</h2>
          <p>بازپخش و توضیح فقط از مسیر API محلی انجام می‌شود؛ پاسخ توضیحی نتیجه را تغییر نمی‌دهد.</p>
        </div>
        {isDemo ? (
          <p className="footnote">بازپخش و توضیح API برای رکوردهای نمایشی ساختگی در دسترس نیست.</p>
        ) : (
          <div className="form-actions">
            <button className="button button-secondary" type="button" disabled={actionState?.busy} onClick={replayDecision}>
              {actionState?.busy ? "در حال اجرا…" : "بازپخش تصمیم"}
            </button>
            <button className="button button-secondary" type="button" disabled={actionState?.busy} onClick={explainDecision}>
              دریافت توضیح مستند
            </button>
          </div>
        )}
        {actionState?.error && <p className="inline-error" role="alert">{actionState.error}</p>}
        {actionState?.replay && (
          <div className="replay-result" aria-live="polite">
            <strong>نتیجه بازپخش</strong>
            <span>نتیجه تغییر کرد: {String(actionState.replay.outcome_changed) === "true" ? "بله" : "خیر"}</span>
            <span>امتیاز بازپخش: {typeof actionState.replay.replay_score === "number" ? formatNumber(actionState.replay.replay_score, 2) : "—"}</span>
          </div>
        )}
        {actionState?.explanation && (
          <div className="explanation-result" aria-live="polite">
            <p>{actionState.explanation.explanation}</p>
            <small>{actionState.explanation.grounding} · {actionState.explanation.model}</small>
          </div>
        )}
      </section>
    </div>
  );
}
