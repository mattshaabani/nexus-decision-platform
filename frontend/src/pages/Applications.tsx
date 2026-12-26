import { guaranteeLabels } from "../guaranteeLabels";
import { decisionTime } from "../decisionTime";
import {useAccess} from "../access";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, type CaseRow, type Cursor, type CaseFilter } from "../api";
import { formatNumber, outcomeLabel, outcomeTone } from "../demoData";

const tones = { approve: "#08746c", refer: "#d79b24", decline: "#ad4456" };
export type QueuePosition = {
  key: string;
  filter: CaseFilter;
  kind: "decision_id" | "person_id";
  pages: Cursor[];
};

export default function ApplicationsPage({
  position,
  remember,
  overview = false,
}: {
  overview?: boolean;
  position?: QueuePosition;
  remember?: (position: QueuePosition) => void;
}) {
  const {can}=useAccess();
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof api.dashboard>> | null>(null);
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [revision, refresh] = useState(0);
  const location = useLocation();
  const queueKey = location.state?.queueKey ?? location.key;
  const saved = position?.key === queueKey ? position : undefined;
  const outcome = location.state?.outcome;
  const [query, setQuery] = useState(saved?.filter.person_id ?? saved?.filter.decision_id ?? "");
  const [kind, setKind] = useState<QueuePosition["kind"]>(saved?.kind ?? "decision_id");
  const guaranteed = { outcome: "approve", guarantee_required: true };
  const [filter, setFilter] = useState<CaseFilter>(() =>
    saved?.filter ?? (location.state?.guarantee === true ? guaranteed :
      Object.hasOwn(tones, outcome) ? { outcome } : {}),
  );
  const [pages, setPages] = useState<Cursor[]>(saved?.pages ?? []);
  useEffect(() => {
    remember?.({key: queueKey, filter, kind, pages});
  }, [remember, queueKey, filter, kind, pages]);

  const [next, setNext] = useState<Cursor | null>(null);

  function search(criteria: CaseFilter) {
    setState("loading");
    setFilter(criteria);
    setPages([]);
  }

  useEffect(() => {
    let controller: AbortController;
    function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const request = overview
        ? api.dashboard(signal).then(summary => ({ items: summary.items, next: null, summary }))
        : api.search(filter, pages.at(-1) ?? null, signal).then(data => ({...data, summary: null}));
      request
        .then((data) => {
          if (signal.aborted) return;
          setSummary(data.summary);
          setRows(data.items);
          setNext(data.next);
          setState("ready");
        })
        .catch(() => {
          if (signal.aborted) return;
          setRows([]);
          setState("error");
        });
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
    };
  }, [revision, filter, pages, overview]);
  function submittedReference() {
    const value = query.trim();
    return value ? { [kind]: value } : {};
  }

  const counts = (Object.keys(tones) as (keyof typeof tones)[]).map(key => ({
    key,
    color: tones[key],
    count: summary?.counts[key] ?? 0,
  }));
  return (
    <div className="page-stack">
      <header className="ledger-heading">
        <h1>{overview ? "وضعیت درخواست‌ها" : "جست‌وجوی درخواست‌ها"}</h1>
        <button
          className="button button-secondary"
          disabled={state === "loading"}
          onClick={() => {
            setState("loading");
            refresh(revision + 1);
          }}
        >
          به‌روزرسانی
        </button>
      </header>
      {!overview && (
        <form
          className="workspace-panel case-search"
          onSubmit={(e) => {
            e.preventDefault();
            search({ outcome: filter.outcome, guarantee_required: filter.guarantee_required, ...submittedReference() });
          }}
        >
          <label>
            جست‌وجو بر اساس
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as typeof kind);
                setQuery("");
                search({ outcome: filter.outcome, guarantee_required: filter.guarantee_required });
              }}
            >
              <option value="decision_id">شناسه پیگیری</option>
              <option value="person_id">شناسه متقاضی</option>
            </select>
          </label>
          <label className="search-control">
            شناسه کامل
            <input
              dir="ltr"
              autoComplete="off"
              maxLength={128}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label>
            وضعیت
            <select
              value={filter.guarantee_required ? "guarantee" : filter.outcome ?? ""}
              onChange={(e) =>
                search({
                  ...submittedReference(),
                  ...(e.target.value === "guarantee" ? guaranteed : { outcome: e.target.value || undefined }),
                })
              }
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="guarantee">تأیید با شرط ضمانت</option>
              {counts.map((c) => (
                <option key={c.key} value={c.key}>
                  {outcomeLabel(c.key)}
                </option>
              ))}
            </select>
          </label>
          <button className="button button-primary">جست‌وجو</button>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setQuery("");
              search({});
            }}
          >
            پاک کردن
          </button>
        </form>
      )}
      {state === "loading" ? (
        <p role="status">در حال دریافت درخواست‌ها…</p>
      ) : state === "error" ? (
        <p role="alert">
          دریافت اطلاعات ممکن نشد. اتصال و دسترسی خود را بررسی کنید و
          به‌روزرسانی را بزنید.
        </p>
      ) : !rows.length && overview ? (
        <section className="workspace-panel">
          <h2>هنوز درخواستی ثبت نشده است</h2>
          {can("application:create")&&<Link to="/apply">ثبت درخواست آزمایشی</Link>}
        </section>
      ) : (
        <>
          {overview && (
            <section className="workspace-panel">
              <h2>{formatNumber(counts.reduce((sum, item) => sum + item.count, 0))} درخواست ثبت‌شده</h2>
              <div className="ledger-band" aria-hidden="true">
                {counts.map((c) => (
                  <span
                    key={c.key}
                    style={{ flex: c.count, background: c.color }}
                  />
                ))}
              </div>
              <small>برای دیدن همه درخواست‌های هر وضعیت، آن را انتخاب کنید.</small>
              <div className="ledger-key">
                {counts.map((c) => (
                  <Link key={c.key} to="/applications" state={{ outcome: c.key }}
                    aria-label={`مشاهده همه درخواست‌ها با وضعیت ${outcomeLabel(c.key)}`}>
                    <i style={{ background: c.color }} />
                    {outcomeLabel(c.key)} · {formatNumber(c.count)}
                  </Link>
                ))}
              </div>
              <Link className="text-link guarantee-link" to="/applications" state={{guarantee:true}}>
                مشاهده همه تأییدها با شرط ضمانت · {formatNumber(summary?.guaranteed ?? 0)}
              </Link>
            </section>
          )}
          <section className="workspace-panel">
            {!overview && filter.guarantee_required && (
              <p className="guarantee-note">این فهرست شرط ضمانت را هنگام ثبت درخواست نشان می‌دهد. وضعیت بررسی آزمایشی هر پرونده زیر شناسه آن آمده است.</p>
            )}
            {overview ? (
              <div className="ledger-heading">
                <h2>تازه‌ترین درخواست‌ها</h2>
                <Link className="text-link" to="/applications">
                  مشاهده و جست‌وجو
                </Link>
              </div>
            ) : (
              <div className="ledger-heading">
                <h2>{filter.person_id ? "سابقه متقاضی" : "نتیجه جست‌وجو"}</h2>
                <span role="status">
                  {formatNumber(rows.length)} درخواست · صفحه{" "}
                  {formatNumber(pages.length + 1)}
                </span>
              </div>
            )}
            {!overview && (filter.person_id || filter.decision_id) && (
              <p className="case-reference">
                {filter.person_id ? "شناسه متقاضی" : "شناسه پیگیری"} ·{" "}
                <bdi>{filter.person_id ?? filter.decision_id}</bdi>
              </p>
            )}
            {!rows.length && (
              <p>
                درخواستی با این مشخصات پیدا نشد. شناسه کامل و وضعیت را بررسی
                کنید.
              </p>
            )}
            {rows.map((row) => (
              <div className="case-entry" key={row.decision_id}>
                <Link
                  className="ledger-row"
                  state={overview ? undefined : { queueKey }}
                  to={"/decisions/" + encodeURIComponent(row.decision_id)}
                >
                  <span>
                    <bdi>{row.decision_id}</bdi>
                    <small>{decisionTime(row.created_at)}</small>
                    {row.outcome === "approve" && row.guarantee_required && (
                      <small className="guarantee-label">{guaranteeLabels[row.guarantee_status ?? "pending"]}</small>
                    )}
                  </span>
                  <span className={"status-pill " + outcomeTone(row.outcome)}>
                    {outcomeLabel(row.outcome)}
                  </span>
                  <small>
                    احتمال نکول {formatNumber(row.probability * 100, 1)}٪
                  </small>
                  <span className="text-link">بررسی پرونده</span>
                </Link>
                {!overview && row.person_id.startsWith("applicant-demo-") && (
                  <small className="one-off">
                    درخواست آزمایشی مستقل · بدون سابقه مشترک
                  </small>
                )}
                {!overview &&
                  !filter.person_id &&
                  !row.person_id.startsWith("applicant-demo-") && (
                    <button
                      type="button"
                      className="history-link"
                      onClick={() => {
                        setKind("person_id");
                        setQuery(row.person_id);
                        search({ person_id: row.person_id });
                        window.scrollTo({ top: 0 });
                      }}
                    >
                      سابقه متقاضی · <bdi>{row.person_id}</bdi>
                    </button>
                  )}
              </div>
            ))}
            {!overview && (pages.length > 0 || next) && (
              <nav className="ledger-heading" aria-label="صفحه‌های درخواست‌ها">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={!pages.length}
                  onClick={() => {
                    setState("loading");
                    setPages(pages.slice(0, -1));
                    window.scrollTo({ top: 0 });
                  }}
                >
                  صفحه قبل
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={!next}
                  onClick={() => {
                    if (next) {
                      setState("loading");
                      setPages([...pages, next]);
                      window.scrollTo({ top: 0 });
                    }
                  }}
                >
                  صفحه بعد
                </button>
              </nav>
            )}
          </section>
        </>
      )}
    </div>
  );
}
