import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import type {
  DecisionDetail as DecisionDetailType,
  ExplainResponse,
  SupportStatus,
} from "../api";
import { demoDecisionDetails, formatNumber, outcomeLabel, outcomeTone } from "../demoData";

type EvidenceLayer = "model" | "policy" | "inputs";
type AgentAction = "replay" | "explain" | null;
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
  running: AgentAction;
};
type LoadedSupportStatus = {
  id: string;
  data: SupportStatus | null;
  error: string | null;
  loading: boolean;
};

const suggestedQuestions = [
  "کدام دلیل‌ها در این تصمیم بیشترین نقش را داشتند؟",
  "چه شواهد سیاستی به این تصمیم مربوط است؟",
  "محدودیت‌های این توضیح چیست؟",
];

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

function providerLabel(status: SupportStatus): string {
  if (status.llm_mode === "demo") return `نمایشی · ${status.llm_provider}`;
  if (status.llm_mode === "external-configured") {
    return `پیکربندی‌شده · ${status.llm_provider}`;
  }
  return `${status.llm_mode} · ${status.llm_provider}`;
}

function retrievalLabel(backend: string): string {
  if (backend === "keyword-overlap") return "هم‌پوشانی واژگانی";
  if (backend.startsWith("jina")) return "بازیابی برداری · Jina";
  return backend;
}

function groundingLabel(value: string): string {
  if (value === "policy-citation-ids-validated") return "ارجاع سیاستی بررسی شد";
  if (value === "policy-context-not-cited") return "منبع بازیابی شد، اما در پاسخ ارجاع نشد";
  if (value === "decision-context-only") return "فقط بر پایه اطلاعات تصمیم";
  return value;
}

function citationLabel(value: string): string {
  if (value === "matches-retrieved-chunks") return "شناسه‌ها با منابع بازیابی‌شده تطبیق داشت";
  if (value === "no-citations") return "پاسخ به منابع بازیابی‌شده ارجاع نداد";
  if (value === "no-policy-context") return "منبع سیاستی بازیابی نشد";
  return value;
}

function explainErrorMessage(reason: unknown): string {
  if (reason instanceof Error) {
    if (reason.message.includes("citation IDs not present")) {
      return "پاسخ به منبعی خارج از متن‌های بازیابی‌شده ارجاع داده بود؛ برای جلوگیری از نمایش ارجاع نامعتبر، پاسخ پذیرفته نشد.";
    }
    const status = reason.message.match(/^(\d{3}):/);
    if (status) {
      return `دریافت توضیح ناموفق بود (کد ${status[1]}). لطفاً بعدتر دوباره تلاش کنید.`;
    }
  }
  return "دریافت توضیح ناموفق بود. لطفاً بعدتر دوباره تلاش کنید.";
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
    running: null,
  });
  const [supportRuntime, setSupportRuntime] = useState<LoadedSupportStatus>({
    id: "",
    data: null,
    error: null,
    loading: true,
  });
  const [question, setQuestion] = useState("");
  const [layer, setLayer] = useState<EvidenceLayer>("model");
  const sample = demoDecisionDetails[id] ?? null;
  const isDemo = sample !== null;
  const data = sample ?? (loaded.id === id ? loaded.data : null);
  const loading = !isDemo && (loaded.id !== id || loaded.loading);
  const error = isDemo ? null : loaded.id === id ? loaded.error : null;
  const actionState = actions.id === id ? actions : null;
  const currentSupport = supportRuntime.id === id ? supportRuntime : null;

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

  useEffect(() => {
    if (demoDecisionDetails[id]) return;
    let active = true;
    api
      .supportStatus()
      .then((result) => {
        if (active) setSupportRuntime({ id, data: result, error: null, loading: false });
      })
      .catch(() => {
        if (active) {
          setSupportRuntime({
            id,
            data: null,
            error: "وضعیت اجرا در دسترس نیست.",
            loading: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function replayDecision() {
    setActions({
      id,
      replay: null,
      explanation: null,
      error: null,
      busy: true,
      running: "replay",
    });
    try {
      const replay = await api.replay(id);
      setActions({
        id,
        replay,
        explanation: null,
        error: null,
        busy: false,
        running: null,
      });
    } catch (reason) {
      setActions({
        id,
        replay: null,
        explanation: null,
        error: reason instanceof Error ? reason.message : String(reason),
        busy: false,
        running: null,
      });
    }
  }

  async function explainDecision(prompt: string) {
    const normalizedQuestion = prompt.trim();
    if (!normalizedQuestion) return;

    setActions({
      id,
      replay: null,
      explanation: null,
      error: null,
      busy: true,
      running: "explain",
    });
    try {
      const explanation = await api.explain(id, normalizedQuestion);
      setActions({
        id,
        replay: null,
        explanation,
        error: null,
        busy: false,
        running: null,
      });
    } catch (reason) {
      setActions({
        id,
        replay: null,
        explanation: null,
        error: explainErrorMessage(reason),
        busy: false,
        running: null,
      });
    }
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void explainDecision(question);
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

      <section className="workspace-panel audit-panel agent-panel" aria-labelledby="agent-title">
        <div className="agent-panel-heading">
          <div>
            <h2 id="agent-title">دستیار توضیح تصمیم</h2>
            <p>پاسخ فقط برای بررسی است و نتیجه ثبت‌شده را تغییر نمی‌دهد.</p>
          </div>
          {!isDemo && (
            <button
              className="button button-secondary"
              type="button"
              disabled={actionState?.busy}
              onClick={replayDecision}
            >
              {actionState?.running === "replay" ? "در حال بازپخش…" : "بازپخش تصمیم"}
            </button>
          )}
        </div>
        {isDemo ? (
          <div className="agent-demo-state">
            <p>پرسش از دستیار برای رکوردهای نمایشی غیرفعال است تا پاسخ ساختگی به‌عنوان تحلیل واقعی نمایش داده نشود.</p>
            <Link className="text-link" to="/decisioning">ایجاد یک تصمیم از API محلی</Link>
          </div>
        ) : (
          <>
            <div className="agent-runtime">
              <div className="agent-runtime-grid" aria-live="polite">
                <div className="agent-runtime-cell">
                  <span>وضعیت مدل</span>
                  <strong>
                    {!currentSupport || currentSupport.loading
                      ? "در حال دریافت…"
                      : currentSupport?.data
                        ? providerLabel(currentSupport.data)
                        : "نامشخص"}
                  </strong>
                </div>
                <div className="agent-runtime-cell">
                  <span>روش بازیابی سیاست</span>
                  <strong>
                    {currentSupport?.data
                      ? retrievalLabel(currentSupport.data.retrieval_backend)
                      : "—"}
                  </strong>
                </div>
                <div className="agent-runtime-cell">
                  <span>قطعه‌های سیاست در دسترس</span>
                  <strong>
                    {currentSupport?.data
                      ? formatNumber(currentSupport.data.policy_chunk_count, 0)
                      : "—"}
                  </strong>
                </div>
              </div>
              {currentSupport?.error && (
                <p className="inline-error" role="status">{currentSupport.error}</p>
              )}
              <p className="agent-runtime-note">
                این وضعیت، دسترس‌پذیری ارائه‌دهنده یا تأیید محتوای سیاست را تضمین نمی‌کند.
              </p>
            </div>

            <p className="agent-privacy-note">
              اطلاعات هویتی یا داده حساس را وارد نکنید؛ اگر ارائه‌دهنده خارجی فعال باشد، پرسش و جزئیات ثبت‌شده این تصمیم برای تولید پاسخ ارسال می‌شود.
            </p>

            <div className="agent-suggestions" role="group" aria-label="پرسش‌های پیشنهادی">
              {suggestedQuestions.map((suggestion) => (
                <button
                  className="agent-suggestion"
                  key={suggestion}
                  type="button"
                  disabled={actionState?.busy}
                  onClick={() => setQuestion(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form className="agent-question-form" onSubmit={submitQuestion}>
              <label htmlFor="agent-question">پرسش درباره این تصمیم</label>
              <textarea
                id="agent-question"
                maxLength={500}
                value={question}
                disabled={actionState?.busy}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="برای نمونه: کدام دلیل ثبت‌شده بیشترین اثر را داشت؟"
              />
              <div className="agent-question-footer">
                <span className="agent-char-count">{question.length} از ۵۰۰ نویسه</span>
                <button
                  className="button button-primary"
                  type="submit"
                  disabled={actionState?.busy || !question.trim()}
                >
                  {actionState?.running === "explain" ? "در حال تهیه توضیح…" : "دریافت توضیح"}
                </button>
              </div>
            </form>
          </>
        )}
        {actionState?.error && <p className="inline-error" role="alert">{actionState.error}</p>}
        {actionState?.replay && (
          <div className="replay-result" aria-live="polite">
            <strong>نتیجه بازپخش</strong>
            <span>بازپخش خلاف‌واقع با مدل و سیاست فعلی؛ نه بازسازی تاریخی.</span>
            <span>نتیجه تغییر کرد: {String(actionState.replay.outcome_changed) === "true" ? "بله" : "خیر"}</span>
            <span>امتیاز بازپخش: {typeof actionState.replay.replay_score === "number" ? formatNumber(actionState.replay.replay_score, 2) : "—"}</span>
          </div>
        )}
        {actionState?.explanation && (
          <article className="agent-answer" aria-live="polite">
            <div className="agent-answer-heading">
              <h3>پاسخ دستیار</h3>
              <span className="agent-answer-mode">
                {actionState.explanation.provider_mode === "demo"
                  ? "پاسخ نمایشی"
                  : actionState.explanation.provider_mode === "external-configured"
                    ? "ارائه‌دهنده خارجی پیکربندی‌شده"
                    : actionState.explanation.provider_mode}
              </span>
            </div>
            <p className="agent-answer-text" dir="auto">{actionState.explanation.explanation}</p>
            <dl className="agent-response-meta">
              <div>
                <dt>پشتوانه پاسخ</dt>
                <dd>{groundingLabel(actionState.explanation.grounding)}</dd>
              </div>
              <div>
                <dt>وضعیت ارجاع</dt>
                <dd>{citationLabel(actionState.explanation.citation_status)}</dd>
                {actionState.explanation.cited_chunk_ids.length > 0 && (
                  <small dir="ltr">{actionState.explanation.cited_chunk_ids.join(", ")}</small>
                )}
              </div>
              <div>
                <dt>مدل و هزینه تخمینی</dt>
                <dd dir="ltr">
                  {actionState.explanation.model} ·{" "}
                  {new Intl.NumberFormat("en-US", {
                    style: "currency",
                    currency: "USD",
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  }).format(actionState.explanation.cost_usd)}
                </dd>
              </div>
            </dl>
            {actionState.explanation.citations.length > 0 ? (
              <section className="agent-sources" aria-labelledby="agent-sources-title">
                <div>
                  <h4 id="agent-sources-title">قطعه‌های سیاست بازیابی‌شده</h4>
                  <p>این متن‌ها به مدل ارائه شدند؛ وضعیت ارجاع پاسخ در بخش بالا جداگانه آمده است.</p>
                </div>
                {actionState.explanation.citations.map((citation) => (
                  <details className="agent-source" key={citation.chunk_id}>
                    <summary>
                      <span>{citation.title}</span>
                      <code dir="ltr">{citation.chunk_id}</code>
                    </summary>
                    <p dir="auto">{citation.excerpt}</p>
                    <small dir="auto">{citation.source}</small>
                  </details>
                ))}
              </section>
            ) : (
              <p className="agent-no-sources">برای این پرسش قطعه سیاستی بازیابی نشد.</p>
            )}
          </article>
        )}
      </section>
    </div>
  );
}
