import {useAccess} from "../access";
import { useEffect, useState } from "react";
import type { Champion } from "../api";
import { api } from "../api";
import type {
  ResearchBenchmarkPrediction,
  ResearchCreditBenchmark,
} from "../api";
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

const benchmarkModelLabels: Record<string, string> = {
  woe_scorecard: "امتیازکارت WoE",
  hist_gradient_boosting: "تقویت گرادیانی",
};

const benchmarkMetricLabels: Record<string, string> = {
  gini: "Gini",
  brier: "Brier",
  log_loss: "Log loss",
};

export default function ModelCenter({ champion, error }: Props) {
  const {can}=useAccess();
  const research=can("research:run");
  const [benchmark, setBenchmark] = useState<ResearchCreditBenchmark | null>(null);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [benchmarkLoading, setBenchmarkLoading] = useState(true);
  const [benchmarkModel, setBenchmarkModel] = useState<string | null>(null);
  const [benchmarkResult, setBenchmarkResult] =
    useState<ResearchBenchmarkPrediction | null>(null);
  const [benchmarkScoring, setBenchmarkScoring] = useState(false);

  useEffect(() => {
    if(!research)return;
    let active = true;
    api
      .researchCreditBenchmark()
      .then((result) => {
        if (active) setBenchmark(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setBenchmarkError(reason instanceof Error ? reason.message : String(reason));
        }
      })
      .finally(() => {
        if (active) setBenchmarkLoading(false);
      });
    return () => {
      active = false;
    };
  }, [research]);

  const activeBenchmarkModel =
    benchmarkModel ?? benchmark?.selected_model_key ?? "hist_gradient_boosting";

  async function scoreBenchmarkExample() {
    if (!benchmark) return;
    setBenchmarkScoring(true);
    setBenchmarkError(null);
    setBenchmarkResult(null);
    try {
      setBenchmarkResult(
        await api.scoreResearchCreditBenchmark({
          model_key: activeBenchmarkModel,
          features: benchmark.feature_defaults,
        }),
      );
    } catch (reason) {
      setBenchmarkError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBenchmarkScoring(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>مدل ثبت‌شده</h1>
          <p>نسخه مدل و شاخص‌های ارزیابی موجود در سرویس محلی</p>
        </div>
        <span className="status-pill neutral">داده ارزیابی ساختگی</span>
      </section>
      {error === "unregistered" ? (
        <p className="loading-state" role="status">هنوز مدلی برای این سازمان ثبت نشده است. پس از تأیید و ثبت مدل، شاخص‌های آن اینجا نمایش داده می‌شوند.</p>
      ) : error && <p className="inline-error" role="alert">دریافت اطلاعات مدل ممکن نشد. اتصال و دسترسی خود را بررسی کنید.</p>}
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
      {research&&<section className="workspace-panel benchmark-panel">
        <div className="section-heading">
          <div>
            <h2>آزمایشگاه مدل · داده عمومی</h2>
            <p>مقایسه مدل‌ها روی یک مجموعه‌داده پژوهشی مستقل از تصمیم‌گیری محصول</p>
          </div>
          <span className="status-pill warning">پژوهشی · غیرفعال در تصمیم‌گیری</span>
        </div>
        <div className="demo-banner" role="note">
          این داده مربوط به کارت اعتباری تایوان در سال ۲۰۰۵ است، نه BNPL ایران. خروجی این بخش
          احتمال نکول ماه بعد را نشان می‌دهد و تصمیم اعتباری نمی‌سازد یا تغییر نمی‌دهد.
        </div>
        {benchmarkLoading && <p className="loading-state">در حال دریافت آزمایش ثبت‌شده…</p>}
        {benchmarkError?.includes("Research benchmark is not trained") ? (
          <p className="loading-state" role="status">نتایج آزمایش پژوهشی هنوز آماده نیست. این بخش برای ارزیابی درخواست‌ها لازم نیست.</p>
        ) : benchmarkError && (
          <p className="inline-error" role="alert">اجرای آزمایش پژوهشی ممکن نشد. اتصال و دسترسی خود را بررسی کنید.</p>
        )}
        {benchmark && (
          <>
            <div className="benchmark-meta-grid">
              <div><span>منبع</span><strong>{benchmark.source}</strong></div>
              <div><span>مشاهدات</span><strong>{formatNumber(benchmark.counts.total, 0)}</strong></div>
              <div><span>آزمون نهایی</span><strong>{formatNumber(benchmark.counts.test, 0)}</strong></div>
              <div><span>اعتبار داده</span><strong>{benchmark.license}</strong></div>
            </div>
            <div className="benchmark-model-grid">
              {Object.entries(benchmark.models).map(([key, model]) => (
                <article className="benchmark-model-card" key={key}>
                  <h3>{benchmarkModelLabels[key] ?? key}</h3>
                  <p dir="ltr">{model.model_version}</p>
                  <dl>
                    {Object.entries(model.test_metrics).map(([name, value]) => (
                      <div key={name}>
                        <dt>{benchmarkMetricLabels[name] ?? name}</dt>
                        <dd dir="ltr">{formatNumber(value, 4)}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
              <article className="benchmark-model-card benchmark-baseline-card">
                <h3>خط مبنای نرخ پایه · بدون مدل</h3>
                <p>پیش‌بینی ثابت با نرخ نکول مجموعه آموزش: {formatNumber(benchmark.constant_prevalence_baseline.probability * 100, 2)}٪</p>
                <dl>
                  {Object.entries(benchmark.constant_prevalence_baseline.test_metrics).map(([name, value]) => (
                    <div key={name}>
                      <dt>{benchmarkMetricLabels[name] ?? name}</dt>
                      <dd dir="ltr">{formatNumber(value, 4)}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            </div>
            <p className="benchmark-method-note">
              انتخاب مدل فقط با Brier روی اعتبارسنجی انجام شد؛ آزمون نهایی در انتخاب دخالت
              نداشت. جداسازی تصادفی و بدون آزمون زمانی است. بازه ۹۵٪ Gini مدل منتخب روی
              آزمون:{" "}
              <b dir="ltr">
                {formatNumber(benchmark.selected_test_gini_ci_95.low, 3)}–{formatNumber(benchmark.selected_test_gini_ci_95.high, 3)}
              </b>
            </p>
            <div className="benchmark-runner">
              <label>
                مدل برای نمونه تجمیعی
                <select
                  value={activeBenchmarkModel}
                  onChange={(event) => {
                    setBenchmarkModel(event.target.value);
                    setBenchmarkResult(null);
                  }}
                >
                  {Object.keys(benchmark.models).map((key) => (
                    <option key={key} value={key}>
                      {benchmarkModelLabels[key] ?? key}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button button-primary"
                type="button"
                onClick={scoreBenchmarkExample}
                disabled={benchmarkScoring}
              >
                {benchmarkScoring ? "در حال امتیازدهی…" : "اجرای نمونه میانه ویژگی‌ها"}
              </button>
            </div>
            <p className="benchmark-method-note">
              نمونه ورودی از میانه ویژگی‌های مجموعه آموزش ساخته شده و نماینده هیچ فرد یا درخواست
              واقعی نیست.
            </p>
            {benchmarkResult && (
              <div className="benchmark-result" aria-live="polite">
                <div>
                  <span>احتمال پیش‌بینی‌شده نکول ماه بعد</span>
                  <strong dir="ltr">{formatNumber(benchmarkResult.probability * 100, 2)}٪</strong>
                </div>
                <p>
                  نسخه {benchmarkResult.model_version} · فقط خروجی پژوهشی؛ بدون نتیجه پذیرش،
                  رد یا ثبت تصمیم
                </p>
              </div>
            )}
            <div className="benchmark-audit">
              <h3>بررسی تفکیکی پژوهشی · جنسیت (فقط ممیزی)</h3>
              <div className="metric-table">
                {Object.entries(benchmark.fairness_by_sex_audit_only).map(([group, metrics]) => (
                  <div className="metric-row" key={group}>
                    <span>کد گروه {group} · n={formatNumber(metrics.n, 0)}</span>
                    <strong dir="ltr">Gini {formatNumber(metrics.gini, 3)}</strong>
                    <span className="metric-source-note">
                      نرخ واقعی {formatNumber(metrics.observed_default_rate * 100, 1)}٪
                    </span>
                  </div>
                ))}
              </div>
              <p className="benchmark-method-note">
                این مقایسه توصیفی و بدون بازه عدم‌قطعیت است؛ به‌تنهایی ارزیابی عدالت یا مجوز
                استفاده محسوب نمی‌شود.
              </p>
            </div>
            <p className="benchmark-run-id">
              اجرای محلی MLflow: <code dir="ltr">{benchmark.mlflow_run_id}</code>
              {" · "}
              <a href={benchmark.source_url} target="_blank" rel="noreferrer">
                UCI · DOI {benchmark.doi}
              </a>
            </p>
          </>
        )}
      </section>}
    </div>
  );
}
