import GuaranteeReview from "../GuaranteeReview";
import { PlanTerms } from "../PlanTerms";
import { decisionTime } from "../decisionTime";
import {useAccess} from "../access";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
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
  "آیا این طرح به ضمانت نیاز دارد؟",
  "کدام دلیل‌ها در این تصمیم بیشترین نقش را داشتند؟",
  "چه شواهد سیاستی به این تصمیم مربوط است؟",
  "محدودیت‌های این توضیح چیست؟",
];

const factors = new Map([
  ["RC:LOW_INCOME", "درآمد ماهانه"],
  ["RC:INCOME_BAND", "درآمد ماهانه"],
  ["RC:HIGH_UTILISATION", "نسبت اعتبار مصرف‌شده"],
  ["RC:UTILISATION_BAND", "نسبت اعتبار مصرف‌شده"],
  ["RC:AGE_BAND", "بازه سنی"],
]);

function DecisionBasis({data}: {data: DecisionDetailType}) {
  const policy = data.policy_config;
  const pd = data.probability;
  const result = !policy ? null : pd < policy.approve_max_pd ? "approve"
    : pd < policy.refer_max_pd ? "refer" : "decline";
  // Increase precision only when rounding would conceal a policy boundary.
  let digits = 2;
  const values = policy ? [pd, policy.approve_max_pd, policy.refer_max_pd] : [pd];
  const percent = (value: number) => formatNumber(value * 100, digits);
  while (digits < 15 && new Set(values.map(percent)).size < new Set(values).size) digits++;
  const labels = [...new Set(data.reason_codes.map(code => factors.get(code) ?? code))];

  return (
    <section className="workspace-panel decision-basis">
      <h2>مبنای تصمیم</h2>
      <p>عوامل نامساعد ثبت‌شده در مدل</p>
      {labels.length ? (
        <ul>{labels.map(label => <li key={label}><bdi>{label}</bdi></li>)}</ul>
      ) : <p>عامل نامساعدی ثبت نشده است.</p>}
      {policy && result ? (
        <p className="threshold-result">
          نتیجه بر اساس آستانه‌های زمان درخواست: <strong>{outcomeLabel(result)}</strong>
          <br />
          احتمال نکول {percent(pd)}٪
          {result === "approve" ? ` کمتر از حد تأیید ${percent(policy.approve_max_pd)}٪ است.`
            : result === "refer" ? ` در بازه ارجاع از ${percent(policy.approve_max_pd)}٪ تا کمتر از ${percent(policy.refer_max_pd)}٪ است.`
            : ` برابر یا بیشتر از حد رد ${percent(policy.refer_max_pd)}٪ است.`}
        </p>
      ) : <p>آستانه‌های زمان درخواست قابل تأیید نیستند.</p>}
      {data.override ? (
        <p className="basis-notice">تغییر دستی ثبت شده است. نتیجه نهایی: {outcomeLabel(data.outcome)}</p>
      ) : result && result !== data.outcome ? (
        <p className="basis-notice" role="alert">نتیجه ثبت‌شده با آستانه‌ها همخوانی ندارد. سوابق تصمیم را بررسی کنید.</p>
      ) : null}
    </section>
  );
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
  if (value === "recorded-plan") return "شرایط طرح در زمان درخواست";
  if (value === "plan-unavailable") return "طرح ثبت نشده است";
  if (value === "policy-citation-ids-validated") return "ارجاع سیاستی بررسی شد";
  if (value === "policy-context-not-cited") return "منبع بازیابی شد، اما در پاسخ ارجاع نشد";
  if (value === "decision-context-only") return "فقط بر پایه اطلاعات تصمیم";
  return value;
}

function citationLabel(value: string): string {
  if (value === "recorded-plan") return "مستقیم از پرونده";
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
  const {can,session}=useAccess();
  const canExplain = can("support:explain") && can("support:status");
  const canReplay = can("decision:replay");
  const { id = "" } = useParams();
  const queueKey = useLocation().state?.queueKey;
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
  const sample = session.development && Object.hasOwn(demoDecisionDetails, id) ? demoDecisionDetails[id] : null;
  const isDemo = sample !== null;
  const data = sample ?? (loaded.id === id ? loaded.data : null);
  const loading = !isDemo && (loaded.id !== id || loaded.loading);
  const error = isDemo ? null : loaded.id === id ? loaded.error : null;
  const actionState = actions.id === id ? actions : null;
  const currentSupport = supportRuntime.id === id ? supportRuntime : null;

  useEffect(() => {
    if (isDemo) return;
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
  }, [id,isDemo]);

  useEffect(() => {
    if (isDemo || !canExplain) return;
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
  }, [id,isDemo,canExplain]);

  async function replayDecision(mode: "historical" | "counterfactual") {
    setActions({
      id,
      replay: null,
      explanation: null,
      error: null,
      busy: true,
      running: "replay",
    });
    try {
      const replay = await api.replay(id,mode);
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
        <Link className="button button-secondary" to="/applications" state={{ queueKey }}>بازگشت به صف</Link>
      </section>
    );
  }
  if (!data) return <p className="empty-state">رکورد تصمیمی برای این شناسه پیدا نشد.</p>;

  const featureRows = Object.entries(data.features ?? {});
  const currentTime = decisionTime(data.created_at);

  return (
    <div className="page-stack">
      <section className="page-heading decision-heading">
        <div>
          <Link className="back-link" to="/applications" state={{ queueKey }}>بازگشت به صف درخواست‌ها</Link>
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
      <section className="decision-facts">
        <div><span>احتمال نکول</span><strong>{formatNumber(data.probability * 100, 2)}٪</strong></div>
        <div><span>امتیاز</span><strong>{formatNumber(data.score, 1)}</strong></div>
        <div><span>مدل</span><strong dir="ltr">{data.model_version}</strong></div>
        <div><span>سیاست</span><strong dir="ltr">{data.policy_version ?? "—"}</strong></div>
        <div><span>زیان مورد انتظار</span><strong>{data.expected_loss == null ? "—" : `${formatNumber(data.expected_loss, 0)} واحد نمونه`}</strong></div>
        <div><span>زمان ثبت به وقت تهران</span><strong>{currentTime}</strong></div>
      </section>

      <DecisionBasis data={data} />
      {data.plan?.guarantee_required && data.outcome === "approve" && data.guarantee_history &&
        <GuaranteeReview key={id} id={id} history={data.guarantee_history}
          onUpdate={events => setLoaded(previous =>
            previous.id === id && previous.data && events.length > (previous.data.guarantee_history?.length ?? 0)
              ? {...previous, data: {...previous.data, guarantee_history: events}}
              : previous
          )} />}
      {data.plan && <PlanTerms plan={data.plan} outcome={data.outcome} />}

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
              <div><dt>احتمال نکول در زمان درخواست</dt><dd>{formatNumber(data.probability * 100, 4)}٪</dd></div>
              {data.policy_config ? (
                <>
                  <div><dt>تأیید</dt><dd>کمتر از {formatNumber(data.policy_config.approve_max_pd * 100, 6)}٪</dd></div>
                  <div><dt>ارجاع برای بررسی</dt><dd>از {formatNumber(data.policy_config.approve_max_pd * 100, 6)}٪ تا کمتر از {formatNumber(data.policy_config.refer_max_pd * 100, 6)}٪</dd></div>
                  <div><dt>رد</dt><dd>{formatNumber(data.policy_config.refer_max_pd * 100, 6)}٪ و بیشتر</dd></div>
                </>
              ) : <div><dt>آستانه‌های زمان درخواست</dt><dd>قابل تأیید نیست</dd></div>}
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

      {(canExplain||canReplay) && <section className="workspace-panel audit-panel agent-panel" aria-labelledby="agent-title">
        <div className="agent-panel-heading">
          <div>
            <h2 id="agent-title">{canExplain?"دستیار توضیح تصمیم":"بازپخش تصمیم"}</h2>
            <p>پاسخ فقط برای بررسی است و نتیجه ثبت‌شده را تغییر نمی‌دهد.</p>
          </div>
          {!isDemo && canReplay && (
            <div className="form-actions">
              <button className="button button-secondary" type="button" disabled={actionState?.busy}
                onClick={()=>replayDecision("historical")}>بازسازی تصمیم اصلی</button>
              <button className="button button-secondary" type="button" disabled={actionState?.busy}
                onClick={()=>replayDecision("counterfactual")}>مقایسه با شرایط فعلی</button>
            </div>
          )}
        </div>
        {!canExplain ? null : isDemo ? (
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
            <span>{actionState.replay.mode === "historical" ? "مدل و سیاست زمان درخواست" : "مدل و سیاست فعلی"}</span>
            <span>نتیجه تغییر کرد: {String(actionState.replay.outcome_changed) === "true" ? "بله" : "خیر"}</span>
            <span>امتیاز بازپخش: {typeof actionState.replay.replay_score === "number" ? formatNumber(actionState.replay.replay_score, 2) : "—"}</span>
          </div>
        )}
        {actionState?.explanation?.guarantee_revision != null &&
          actionState.explanation.guarantee_revision !== data.guarantee_history?.length ? (
          <p role="status">وضعیت ضمانت تغییر کرده است. آخرین وضعیت پرونده را بررسی کنید و دوباره بپرسید.</p>
        ) : actionState?.explanation && (
          <article className="agent-answer" aria-live="polite">
            <div className="agent-answer-heading">
              <h3>پاسخ دستیار</h3>
              <span className="agent-answer-mode">
                {actionState.explanation.provider_mode === "demo"
                  ? "پاسخ نمایشی"
                  : actionState.explanation.provider_mode === "external-configured"
                    ? "ارائه‌دهنده خارجی پیکربندی‌شده"
                    : actionState.explanation.provider_mode === "local" ? "پاسخ محلی" : actionState.explanation.provider_mode}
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
                  <h4 id="agent-sources-title">منابع پاسخ</h4>
                  {actionState.explanation.grounding === "recorded-plan" ?
                    <p>شرایط طرح از همین پرونده خوانده شد.</p> :
                  <p>این متن‌ها به مدل ارائه شدند؛ وضعیت ارجاع پاسخ در بخش بالا جداگانه آمده است.</p>}
                </div>
                {actionState.explanation.citations.map((citation) => (
                  <details className="agent-source" key={citation.chunk_id}>
                    <summary>
                      <span>{citation.title}</span>
                      <code dir="ltr">{citation.chunk_id}</code>
                    </summary>
                    <p dir="auto">{citation.excerpt}</p>
                    {citation.recorded_at && <time>{decisionTime(citation.recorded_at)}</time>}
                    <small dir="auto">{citation.source}</small>
                  </details>
                ))}
              </section>
            ) : (
              <p className="agent-no-sources">برای این پرسش قطعه سیاستی بازیابی نشد.</p>
            )}
          </article>
        )}
      </section>}
    </div>
  );
}
