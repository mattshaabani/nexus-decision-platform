import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { ScoreResponse } from "../api";
import { formatNumber, outcomeLabel, outcomeTone } from "../demoData";

const steps = ["درخواست", "رضایت نمایشی", "تأیید نمایشی", "نتیجه"];
const demoOtp = "123456";

function normalizeDigits(value: string): string {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persianIndex = persian.indexOf(digit);
    return String(persianIndex >= 0 ? persianIndex : arabic.indexOf(digit));
  });
}

type ApplicantForm = {
  name: string;
  phone: string;
  income: number;
  age: number;
  utilisation: number;
  requestedAmount: number;
};

function reasonText(code: string): string {
  if (code === "RC:LOW_INCOME") return "درآمد ثبت‌شده در ورودی نمونه بر امتیاز این تصمیم اثر گذاشته است.";
  if (code === "RC:HIGH_UTILISATION") return "میزان استفاده از اعتبار ثبت‌شده در ورودی نمونه بر امتیاز این تصمیم اثر گذاشته است.";
  if (code === "RC:AGE_BAND") return "بازه سنی در مدل نمونه یکی از عوامل ارزیابی بوده است.";
  return "یکی از ویژگی‌های ورودی نمونه بر نتیجه ارزیابی اثر گذاشته است.";
}

function suggestions(result: ScoreResponse): string[] {
  const tips = new Set<string>();
  if (result.reason_codes.includes("RC:LOW_INCOME")) {
    tips.add("اگر مبلغ درآمد واردشده نادرست است، آن را از مسیر ارائه‌دهنده اصلاح کنید.");
    tips.add("می‌توانید درباره درخواست مبلغ کمتر از ارائه‌دهنده راهنمایی بگیرید.");
  }
  if (result.reason_codes.includes("RC:HIGH_UTILISATION")) {
    tips.add("اگر مانده اعتبارهای جاری تغییر کرده، درباره به‌روزرسانی اطلاعات از ارائه‌دهنده بپرسید.");
    tips.add("کاهش تعهدات اعتباری ممکن است در ارزیابی‌های بعدی اثر داشته باشد؛ نتیجه را تضمین نمی‌کند.");
  }
  if (result.reason_codes.includes("RC:AGE_BAND")) {
    tips.add("برای بررسی گزینه‌های در دسترس با ارائه‌دهنده BNPL خود تماس بگیرید.");
  }
  if (tips.size === 0) {
    tips.add("اطلاعات واردشده را بررسی کنید و برای پرسش درباره شرایط از ارائه‌دهنده BNPL کمک بگیرید.");
  }
  return [...tips];
}

export default function ApplicantJourney() {
  const [step, setStep] = useState(0);
  const [applicant, setApplicant] = useState<ApplicantForm>({
    name: "کاربر آزمایشی",
    phone: "09120000000",
    income: 55000,
    age: 35,
    utilisation: 0.35,
    requestedAmount: 10000,
  });
  const [consent, setConsent] = useState(false);
  const [otp, setOtp] = useState("");
  const [result, setResult] = useState<ScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function verifyAndScore(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (otp !== demoOtp) {
      setError("کد نمایشی درست نیست. برای ادامه، کد ۱۲۳۴۵۶ را وارد کنید.");
      return;
    }
    setBusy(true);
    try {
      const requestId = `applicant-demo-${crypto.randomUUID()}`;
      const decision = await api.score({
        person_id: requestId,
        income: applicant.income,
        age: applicant.age,
        utilisation: applicant.utilisation,
        ead: applicant.requestedAmount,
      });
      setResult(decision);
      setStep(3);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? `امکان اجرای نمونه نیست: ${reason.message}. اتصال را بررسی و دوباره تلاش کنید.`
          : "امکان اجرای نمونه نیست. اتصال را بررسی و دوباره تلاش کنید.",
      );
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setStep(0);
    setConsent(false);
    setOtp("");
    setResult(null);
    setError(null);
  }

  return (
    <div className="applicant-shell">
      <header className="applicant-header">
        <Link className="applicant-brand" to="/" aria-label="بازگشت به فضای سازمانی Nexus">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 5v14h5V10l9 9V5h-5v9L5 5Z" />
            </svg>
          </span>
          <span><b>NEXUS</b><small>پیش‌نمایش مسیر متقاضی</small></span>
        </Link>
        <span className="status-pill neutral">فقط محیط نمایشی</span>
      </header>

      <main className="applicant-main">
        <div className="applicant-title">
          <h1>{step === 3 ? "نتیجه درخواست نمونه" : "درخواست اعتبار خرید"}</h1>
          <p>پیش‌نمایش آموزشی درخواست در اپ ارائه‌دهنده</p>
        </div>

        <div className="applicant-demo-notice" role="note">
          <strong>این فرایند شبیه‌سازی شده است.</strong>
          <span>پیامک یا استعلام واقعی انجام نمی‌شود. اطلاعات واقعی وارد نکنید.</span>
        </div>

        <ol className="journey-route" aria-label="مراحل درخواست نمونه">
          {steps.map((label, index) => (
            <li
              className={index < step ? "complete" : index === step ? "current" : ""}
              key={label}
              aria-current={index === step ? "step" : undefined}
            >
              <span className="route-node" aria-hidden="true" />
              <span>{label}</span>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section className="applicant-form-panel">
            <h2>اطلاعات نمونه</h2>
            <p className="panel-intro">نام و شماره تماس فقط نمایشی هستند؛ شناسه ساختگی و ویژگی‌های مالی برای ارزیابی به سرویس محلی می‌روند.</p>
            <form
              className="applicant-form"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                const phone = normalizeDigits(applicant.phone).replace(/[\s-]/g, "");
                if (!/^09[0-9]{9}$/.test(phone)) {
                  setError("شماره تماس نمونه باید ۱۱ رقم باشد و با ۰۹ شروع شود.");
                  return;
                }
                setApplicant({ ...applicant, phone });
                setStep(1);
              }}
            >
              <label>
                نام نمایشی
                <input
                  required
                  maxLength={60}
                  value={applicant.name}
                  onChange={(event) => setApplicant({ ...applicant, name: event.target.value })}
                />
              </label>
              <label>
                شماره تماس نمونه
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={applicant.phone}
                  onChange={(event) => setApplicant({ ...applicant, phone: event.target.value })}
                />
              </label>
              <label>
                درآمد ماهانه نمونه
                <span className="input-with-unit">
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000000}
                    value={applicant.income}
                    onChange={(event) => setApplicant({ ...applicant, income: Number(event.target.value) })}
                  />
                  <span>واحد نمونه</span>
                </span>
              </label>
              <label>
                سن
                <input
                  type="number"
                  required
                  min={18}
                  max={100}
                  value={applicant.age}
                  onChange={(event) => setApplicant({ ...applicant, age: Number(event.target.value) })}
                />
              </label>
              <label>
                استفاده از اعتبار جاری
                <span className="input-with-unit">
                  <input
                    type="number"
                    required
                    min={0}
                    max={1}
                    step="0.01"
                    value={applicant.utilisation}
                    onChange={(event) => setApplicant({ ...applicant, utilisation: Number(event.target.value) })}
                  />
                  <span>از ۰ تا ۱</span>
                </span>
              </label>
              <label>
                مبلغ درخواست نمونه
                <span className="input-with-unit">
                  <input
                    type="number"
                    required
                    min={1}
                    max={50000000}
                    value={applicant.requestedAmount}
                    onChange={(event) => setApplicant({ ...applicant, requestedAmount: Number(event.target.value) })}
                  />
                  <span>واحد نمونه</span>
                </span>
              </label>
              <p className="privacy-note">
                نام و شماره فقط در همین مرورگر نمایش داده می‌شوند و به API ارسال نمی‌شوند.
                این نمونه هیچ شناسه ملی یا مدرک هویتی درخواست نمی‌کند.
              </p>
              {error && <p className="inline-error" role="alert">{error}</p>}
              <button className="button button-primary" type="submit">ادامه به رضایت نمونه</button>
            </form>
          </section>
        )}

        {step === 1 && (
          <section className="applicant-form-panel">
            <h2>رضایت برای ادامه نمونه</h2>
            <p className="panel-intro">
              در محصول واقعی، پیش از هر استعلام، ارائه‌دهنده باید مقصد و دلیل استفاده از داده را روشن کند.
              این نسخه هیچ استعلام هویتی، اعتباری یا سابقه خریدی انجام نمی‌دهد.
            </p>
            <div className="consent-summary">
              <div><span>داده استفاده‌شده</span><strong>ویژگی‌های مالی واردشده در فرم</strong></div>
              <div><span>ارسال به</span><strong>API نمونه روی همین محیط</strong></div>
              <div><span>داده خارج از مرورگر</span><strong>ویژگی‌های نمونه و شناسه رهگیری ساختگی</strong></div>
            </div>
            <label className="consent-check">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>می‌دانم این یک نمونه ساختگی است و فقط برای دیدن فرایند ادامه می‌دهم.</span>
            </label>
            <div className="form-actions">
              <button className="button button-secondary" type="button" onClick={() => setStep(0)}>بازگشت</button>
              <button
                className="button button-primary"
                type="button"
                disabled={!consent}
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
              >
                ادامه به تأیید نمایشی
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="applicant-form-panel">
            <h2>تأیید شماره · شبیه‌سازی</h2>
            <p className="panel-intro">
              در یک اتصال واقعی، کد یک‌بارمصرف توسط ارائه‌دهنده یا شریک او ارسال می‌شود.
              در این نسخه پیامکی ارسال نشده است.
            </p>
            <div className="otp-demo">
              <span>کد نمایشی</span>
              <strong dir="ltr">۱۲۳۴۵۶</strong>
            </div>
            <form className="applicant-form" onSubmit={verifyAndScore}>
              <label>
                کد تأیید نمایشی
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  dir="ltr"
                  value={otp}
                  onChange={(event) => setOtp(normalizeDigits(event.target.value).replace(/\D/g, "").slice(0, 6))}
                  placeholder="۶ رقم"
                />
              </label>
              {error && <p className="inline-error" role="alert">{error}</p>}
              <div className="form-actions">
                <button className="button button-secondary" type="button" disabled={busy} onClick={() => setStep(1)}>بازگشت</button>
                <button className="button button-primary" type="submit" disabled={busy}>
                  {busy ? "در حال ارزیابی نمونه…" : "تأیید و مشاهده نتیجه"}
                </button>
              </div>
              {busy && <p className="loading-state" aria-live="polite">درخواست نمونه به موتور تصمیم‌گیری محلی ارسال شده است.</p>}
            </form>
          </section>
        )}

        {step === 3 && result && (
          <section className="applicant-result">
            <div className="result-heading">
              <span className={`status-pill ${outcomeTone(result.outcome)}`}>{outcomeLabel(result.outcome)} در نمونه</span>
              <h2>
                {result.outcome === "approve" && "نتیجه نمونه: تأیید"}
                {result.outcome === "refer" && "نتیجه نمونه: نیازمند بررسی"}
                {result.outcome === "decline" && "نتیجه نمونه: عدم تأیید"}
              </h2>
              <p>این نتیجه از مدل و سیاست آزمایشی محلی آمده است؛ اعتبار واقعی ایجاد نمی‌کند.</p>
            </div>
            <div className="result-facts">
              <div><span>احتمال نکول مدل</span><strong>{formatNumber(result.probability * 100, 2)}٪</strong></div>
              <div><span>نسخه مدل</span><strong dir="ltr">{result.model_version}</strong></div>
              <div><span>نسخه سیاست</span><strong dir="ltr">{result.policy_version ?? "—"}</strong></div>
            </div>
            <section className="explanation-block">
              <h3>چه چیزی در این ارزیابی اثر داشت؟</h3>
              <ul>
                {result.reason_codes.length > 0
                  ? result.reason_codes.map((code) => <li key={code}>{reasonText(code)}</li>)
                  : <li>مدل در این نمونه کد دلیل مشخصی برنگرداند.</li>}
              </ul>
            </section>
            {result.outcome === "decline" && (
              <section className="explanation-block">
                <h3>گام‌های بعدی پیشنهادی</h3>
                <ul>{suggestions(result).map((tip) => <li key={tip}>{tip}</li>)}</ul>
                <p className="guidance-caveat">این پیشنهادها نتیجه را تغییر نمی‌دهند و تأیید در درخواست بعدی را تضمین نمی‌کنند.</p>
              </section>
            )}
            {result.outcome === "refer" && (
              <section className="explanation-block">
                <h3>گام بعد</h3>
                <p>در این نمونه، نتیجه برای بررسی بیشتر علامت‌گذاری شده است. این ارجاع به صف واقعی ارسال نشده است.</p>
              </section>
            )}
            <p className="privacy-note">
              شناسه پیگیری نمونه: <b dir="ltr">{result.decision_id}</b>
            </p>
            <div className="form-actions">
              <button className="button button-secondary" type="button" onClick={restart}>شروع نمونه تازه</button>
              <Link className="text-link" to="/">بازگشت به فضای سازمانی</Link>
            </div>
          </section>
        )}
      </main>
      <footer className="applicant-footer">
        نمونه نمایشی Nexus · اتصال واقعی پیامک، سرویس هویتی، داده‌های بیرونی و بانک اطلاعاتی متقاضی فعال نیست.
      </footer>
    </div>
  );
}
