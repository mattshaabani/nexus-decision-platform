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

export default function ModelCenter({ champion, error }: Props) {
  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>مدل ثبت‌شده</h1>
          <p>نسخه مدل و شاخص‌های ارزیابی موجود در سرویس محلی</p>
        </div>
        <span className="status-pill neutral">داده ارزیابی ساختگی</span>
      </section>
      {error && <p className="inline-error" role="alert">دریافت اطلاعات مدل ناموفق بود: {error}</p>}
      {!champion && !error && <p className="loading-state">در حال دریافت اطلاعات مدل…</p>}
      {champion && (
        <>
          <section className="workspace-panel model-summary">
            <div>
              <span className="field-label">نسخه ثبت‌شده</span>
              <h2 dir="ltr">{champion.model_version}</h2>
            </div>
            <p>
              شاخص‌های زیر از فایل مدل و ارزیابی نمونه محلی خوانده شده‌اند؛
              آن‌ها را به‌عنوان نتیجه عملیاتی یا عملکرد مشتری تفسیر نکنید.
            </p>
          </section>
          <section className="workspace-panel">
            <div className="section-heading">
              <div>
                <h2>شاخص‌های موجود</h2>
                <p>مقادیر اصلی با واحد و نام شاخص حفظ شده‌اند.</p>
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
          </section>
        </>
      )}
    </div>
  );
}
