import type { Champion } from "../api";
import { formatNumber } from "../demoData";

type Props = {
  champion: Champion | null;
  error: string | null;
};

const metricLabels: Record<string, string> = {
  gini: "قدرت تفکیک · Gini",
  brier: "خطای احتمالات · Brier",
  psi: "پایداری توزیع · PSI",
  four_fifths_ratio: "نسبت چهارپنجم",
  eo_gap: "فاصله برابری فرصت",
};

export default function MonitoringPage({ champion, error }: Props) {
  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>پایش مدل</h1>
          <p>شاخص‌های موجود برای نسخه ثبت‌شده در ارزیابی محلی</p>
        </div>
        <span className="status-pill neutral">نمایش داده مصنوعی</span>
      </section>
      <div className="demo-banner" role="note">
        این نسخه API زنده پایش رانشی یا برچسب‌های دیررس ندارد. شاخص‌ها تصویر وضعیت لحظه‌ای عملیاتی نیستند.
      </div>
      {error === "unregistered" ? (
        <p className="loading-state" role="status">هنوز مدلی برای این سازمان ثبت نشده است. پس از تأیید و ثبت مدل، شاخص‌های آن اینجا نمایش داده می‌شوند.</p>
      ) : error && <p className="inline-error" role="alert">دریافت اطلاعات مدل ممکن نشد. اتصال و دسترسی خود را بررسی کنید.</p>}
      {!champion && !error && <p className="loading-state">در حال دریافت شاخص‌های مدل…</p>}
      {champion && (
        <section className="workspace-panel">
          <div className="section-heading">
            <div>
              <h2>وضعیت نسخه {champion.model_version}</h2>
              <p>مقادیر اصلی هر شاخص جداگانه نمایش داده می‌شود و با هم مقایسه نشده‌اند.</p>
            </div>
          </div>
          <div className="metric-table">
            {Object.entries(champion.metrics).map(([name, value]) => (
              <div className="metric-row" key={name}>
                <span>{metricLabels[name] ?? name}</span>
                <strong dir="ltr">{formatNumber(value, 4)}</strong>
                <span className="metric-source-note">ارزیابی محلی</span>
              </div>
            ))}
          </div>
          <p className="footnote">
            برای پایش تولیدی باید منبع داده، دوره ارزیابی، حد آستانه و تاریخ آخرین به‌روزرسانی به اتصال واقعی افزوده شود.
          </p>
        </section>
      )}
    </div>
  );
}
