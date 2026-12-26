import { useEffect, useState } from "react";
import { api, type PolicyPreview, type Thresholds } from "../api";
import { formatNumber, outcomeLabel } from "../demoData";

const categories = ["approve", "refer", "decline"] as const;
const date = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeZone: "Asia/Tehran",
});
function percent(value: number) {
  return String(Number((value * 100).toFixed(10)));
}
function parsePercent(text: string) {
  const input = text
    .trim()
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace("٫", ".");
  return /^\d+(?:\.\d+)?$/.test(input) ? Number(input + "e-2") : NaN;
}

function Comparison({ data }: { data: PolicyPreview }) {
  if (!data.count)
    return <p role="status">برای مقایسه، ابتدا یک درخواست آزمایشی ثبت کنید.</p>;
  const matrix = data.transitions;
  const changes = categories.flatMap((from) =>
    categories
      .filter((to) => to !== from && matrix[from][to] > 0)
      .map((to) => ({ from, to, count: matrix[from][to] })),
  );
  return (
    <>
      <div className="impact-summary" role="status">
        <strong>
          {data.changed
            ? formatNumber(data.changed) + " تغییر نتیجه"
            : "نتیجه‌ای تغییر نکرد"}
        </strong>
        <span>از مجموع {formatNumber(data.count)} درخواست بررسی‌شده</span>
      </div>
      <div className="impact-table">
        <div>
          <span>نتیجه</span>
          <span>فعلی</span>
          <span>پیشنهادی</span>
          <span>تفاوت</span>
        </div>
        {categories.map((key) => {
          const old = categories.reduce((n, k) => n + matrix[key][k], 0);
          const next = categories.reduce((n, k) => n + matrix[k][key], 0);
          return (
            <div key={key}>
              <strong>{outcomeLabel(key)}</strong>
              <span>{formatNumber(old)}</span>
              <span>{formatNumber(next)}</span>
              <bdi>
                {next > old ? "+" : ""}
                {formatNumber(next - old)}
              </bdi>
            </div>
          );
        })}
      </div>
      {changes.length > 0 && (
        <section className="moves">
          <h3>تغییر مسیر درخواست‌ها</h3>
          {changes.map((c) => (
            <p key={c.from + c.to}>
              از {outcomeLabel(c.from)} به {outcomeLabel(c.to)} ·{" "}
              <b>{formatNumber(c.count)} درخواست</b>
            </p>
          ))}
        </section>
      )}
      {data.first_at && data.last_at && (
        <small>
          از {date.format(new Date(data.first_at))} تا{" "}
          {date.format(new Date(data.last_at))} · حداکثر ۱۰۰ درخواست اخیر
        </small>
      )}
      {data.model_count > 1 && (
        <p role="note">
          احتمال‌های این نمونه از {formatNumber(data.model_count)} نسخه مدل
          آمده‌اند.
        </p>
      )}
    </>
  );
}

export default function PolicyPreviewPage() {
  const [data, setData] = useState<PolicyPreview | null>(null);
  const [approve, setApprove] = useState("");
  const [refer, setRefer] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [request, setRequest] = useState<{ proposed?: Thresholds }>({});
  function run(compare: boolean) {
    const a = parsePercent(approve);
    const r = parsePercent(refer);
    if (compare && !(a >= 0 && a < r && r <= 1)) {
      setError(
        "مرز تأیید باید کمتر از مرز رد باشد. هر دو مقدار را بین صفر و صد وارد کنید.",
      );
      return;
    }
    setError("");
    setBusy(true);
    setRequest(
      compare ? { proposed: { approve_max_pd: a, refer_max_pd: r } } : {},
    );
  }
  useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;
    api
      .previewPolicy(request.proposed, signal)
      .then((response) => {
        if (signal.aborted) return;
        setData(response);
        setApprove(percent(response.proposed.approve_max_pd));
        setRefer(percent(response.proposed.refer_max_pd));
        setDirty(false);
      })
      .catch(() => {
        if (signal.aborted) return;
        setError("مقایسه انجام نشد. دسترسی و سیاست فعال سازمان را بررسی کنید.");
        setDirty(true);
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [request]);
  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>آزمایش سیاست اعتباری</h1>
          <p>
            اگر مرزهای تصمیم تغییر کنند، چند درخواست نتیجه متفاوتی می‌گیرند؟
          </p>
        </div>
      </section>
      <div className="policy-lab">
        <section className="workspace-panel">
          <h2>مرزهای احتمال نکول</h2>
          {data && (
            <p>
              سیاست فعال <bdi>{data.version}</bdi> ·{" "}
              {formatNumber(data.current.approve_max_pd * 100, 6)}٪ و{" "}
              {formatNumber(data.current.refer_max_pd * 100, 6)}٪
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(true);
            }}
            onChange={() => {
              setDirty(true);
              setError("");
            }}
          >
            <label>
              تأیید زیر این درصد
              <input
                value={approve}
                onChange={(e) => setApprove(e.target.value)}
                dir="ltr"
                inputMode="decimal"
                required
                disabled={busy || !data}
              />
            </label>
            <label>
              رد از این درصد به بالا
              <input
                value={refer}
                onChange={(e) => setRefer(e.target.value)}
                dir="ltr"
                inputMode="decimal"
                required
                disabled={busy || !data}
              />
            </label>
            <small>درخواست‌های بین این دو مرز برای بررسی ارجاع می‌شوند.</small>
            {error && <p role="alert">{error}</p>}
            <button className="button button-primary" disabled={busy || !data}>
              مقایسه نتایج
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={() => run(false)}
            >
              {data ? "بازگشت به سیاست فعلی" : "تلاش مجدد"}
            </button>
          </form>
        </section>
        <section className="workspace-panel">
          <h2>اثر تغییر سیاست</h2>
          {busy ? (
            <p role="status">در حال محاسبه…</p>
          ) : dirty || !data ? (
            <p>برای دیدن اثر مرزهای جدید، مقایسه را اجرا کنید.</p>
          ) : (
            <Comparison data={data} />
          )}
        </section>
      </div>
      <p>
        هر دو سیاست روی احتمال نکول ثبت‌شده اجرا می‌شوند. این آزمایش تصمیم‌های
        قبلی یا سیاست فعال را تغییر نمی‌دهد و عملکرد آینده را پیش‌بینی نمی‌کند.
      </p>
    </div>
  );
}
