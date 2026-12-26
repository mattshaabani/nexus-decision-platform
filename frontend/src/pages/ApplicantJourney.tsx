import { PlanTerms } from "../PlanTerms";
import type { Plan } from "../api";
import { searchGuide } from "../guideSearch";
import { useDecisionSubmission } from "../useDecisionSubmission";
import {endSession} from "../identity";
import {useAccess} from "../access";
import { useEffect, useRef, useState } from "react";
import { api, type ApplicationResult, type GuideTopic } from "../api";

const stages = ["مبلغ و مشخصات", "مرور و رضایت", "تأیید درخواست", "نتیجه"];
const outcomes = {
  approve: "درخواست شما تأیید شد",
  refer: "درخواست به بررسی بیشتر نیاز دارد",
  decline: "این بار اعتبار تأیید نشد",
};
const initial = { ead: "10000", income: "55000", age: "35", used: "35" };
const fields = [
  ["ead", "مبلغ خرید", 1, 50000000, "واحد آزمایشی"],
  ["income", "درآمد ماهانه", 1, 10000000, "واحد آزمایشی"],
  ["age", "سن", 18, 100, "سال"],
  ["used", "درصد اعتبار مصرف‌شده", 0, 100, "درصد"],
] as const;
const digits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
const fa = (s: string) => Number(s).toLocaleString("fa-IR");

type FieldKey = keyof typeof initial;

function parseEntry(key: FieldKey, raw: string) {
  const value = digits(raw.trim());
  if (/^[0-9]+$/.test(value)) return value;
  if ((key === "ead" || key === "income") &&
      /^[0-9]{1,3}([٬,])[0-9]{3}(?:\1[0-9]{3})*$/.test(value)) {
    return value.replace(/[٬,]/g, "");
  }
  return null;
}

type GuideItems = ApplicationResult["guidance"];

function ReviewDraft({id, factors}: {id: string; factors: GuideItems}) {
  const [message, setMessage] = useState("");
  const subjects = factors.map(item => item.title).join("، ");
  const draft = `سلام، لطفاً نتیجه درخواست با شناسه ${id} را بازبینی کنید. ` +
    (subjects ? `درباره این موارد توضیح می‌خواهم: ${subjects}. ` : "") +
    "اگر اطلاعات ثبت‌شده نیاز به اصلاح دارد، لطفاً روش اصلاح و زمان امکان ارزیابی مجدد را اعلام کنید.";
  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setMessage("متن کپی شد. پیامی ارسال نشده است.");
    } catch {
      setMessage("متن بالا را انتخاب و کپی کنید.");
    }
  }
  return (
    <div className="guide-action">
      <strong>پیش‌نویس پیام برای پشتیبانی</strong>
      <div>{draft}</div>
      <small>این متن شامل شناسه پیگیری است. فقط برای پشتیبانی رسمی ارائه‌دهنده بفرستید.</small>
      <button type="button" onClick={copyDraft}>کپی متن پیام</button>
      <small role="status">{message}</small>
    </div>
  );
}

function FollowUp({items, checked, id}: {items: GuideItems; checked: string[]; id: string}) {
  const factors = items.filter(item => reviewFields.has(item.source));
  const next = factors.find(item => !checked.includes(item.source));
  function focusNext() {
    const section = document.getElementById("review-" + next?.source);
    if (section instanceof HTMLDetailsElement) {
      section.open = true;
      section.querySelector("summary")?.focus();
      section.scrollIntoView({block: "center"});
    }
  }
  const [query, setQuery] = useState("");
  const {topics, passages} = searchGuide(query, items);
  const [active, setActive] = useState<GuideTopic | null>(null);
  const [answers, setAnswers] = useState<Partial<Record<GuideTopic, string | null>>>({});
  async function load(topic: GuideTopic) {
    setAnswers(previous => ({...previous, [topic]: null}));
    try {
      const {text} = await api.guidance(topic);
      setAnswers(previous => ({...previous, [topic]: text}));
    } catch {
      setAnswers(previous => ({...previous, [topic]: ""}));
    }
  }
  return (
    <section className="follow-up">
      <h2>از راهنما بپرسید</h2>
      <label className="guide-search">
        جست‌وجو در راهنما
        <input type="search" value={query} autoComplete="off" spellCheck={false}
          placeholder="مثلاً چطور اعتراض کنم؟"
          aria-describedby="guide-privacy"
          onChange={event => {
            setQuery(event.target.value);
            setActive(null);
          }} />
      </label>
      <small id="guide-privacy">جست‌وجو در همین صفحه انجام می‌شود. اطلاعات شخصی وارد نکنید.</small>
      <div role="status">
        {query.trim() && (topics.length || passages.length
          ? `${fa(String(topics.length + passages.length))} نتیجه مرتبط`
          : "موردی پیدا نشد. «امتیاز»، «مبلغ» یا «اعتراض» را جست‌وجو کنید.")}
      </div>
      {passages.map(item => (
        <details key={item.source}>
          <summary>{item.title}</summary>
          <div>{item.text}</div>
        </details>
      ))}
      {topics.map(({topic, label}) => (
        <div key={topic}>
          <button
            type="button"
            aria-expanded={active === topic}
            onClick={() => {
              setActive(active === topic ? null : topic);
              if (answers[topic] === undefined) void load(topic);
            }}
          >
            {label}
          </button>
          {active === topic && (
            <>
              {topic === "improve" && factors.length > 0 && (
                <div className="guide-action" aria-live="polite">
                  {next ? <>
                    <strong>گام بعدی شما · {next.title}</strong>
                    <div>{next.text}</div>
                    <button type="button" onClick={focusNext}>دیدن مقدار ثبت‌شده</button>
                  </> : <>
                    <strong>همه موارد را بررسی کردید</strong>
                    <div>اگر مغایرتی دیدید، از بخش «چگونه درخواست بازبینی بدهم؟» متن پیام به پشتیبانی را آماده کنید.</div>
                  </>}
                </div>
              )}
              {topic === "review" && <ReviewDraft id={id} factors={factors} />}
              <p role="status">{answers[topic] === "" ? "پاسخ دریافت نشد." : answers[topic] ?? "در حال جست‌وجو…"}</p>
              {answers[topic] === "" && (
                <button type="button" onClick={() => void load(topic)}>تلاش دوباره</button>
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

// The versioned guide sections correspond to the API's reviewed reason mappings.
// Unknown sections stay readable without attributing them to an input.
const reviewFields = new Map<string, keyof typeof initial>([
  ["guide-fa-v1-1", "income"],
  ["guide-fa-v1-2", "used"],
  ["guide-fa-v1-3", "age"],
]);

function ReviewPlan({items, form, id}: {
  id: string;
  items: ApplicationResult["guidance"];
  form: typeof initial;
}) {
  const [checked, setChecked] = useState<string[]>([]);
  const total = items.filter(item => reviewFields.has(item.source)).length;
  return (
    <>
    <section className="journey-help">
      <h2>چه کاری می‌توانم انجام دهم؟</h2>
      {total > 0 && (
        <div className="review-progress">
          <span role="status">
            {fa(String(checked.length))} از {fa(String(total))} مورد را بررسی کردید
          </span>
          <progress aria-label="پیشرفت بازبینی" max={total} value={checked.length} />
          <small>علامت‌ها فقط در این صفحه می‌مانند و نتیجه را تغییر نمی‌دهند.</small>
        </div>
      )}
      {items.map((item, i) => {
        const key = reviewFields.get(item.source);
        const done = checked.includes(item.source);
        return (
          <details key={item.source} id={"review-" + item.source} open={i === 0}>
            <summary>{item.title}{done && " · بررسی شد"}</summary>
            {key && (
              <strong className="review-value">
                مقدار ثبت‌شده: {fa(form[key])} {key === "used" ? "درصد" : key === "age" ? "سال" : "واحد آزمایشی"}
              </strong>
            )}
            <p>{item.text}</p>
            {key && (
              <label className="journey-consent">
                <input type="checkbox" checked={done}
                  onChange={() => setChecked(previous => done
                    ? previous.filter(id => id !== item.source)
                    : [...previous, item.source])} />
                {item.title} را انجام دادم
              </label>
            )}
            <small>راهنمای آزمایشی · {item.title}</small>
          </details>
        );
      })}
      {!items.length && <p>برای بازبینی اطلاعات، شناسه پیگیری را به پشتیبانی ارائه دهید.</p>}
    </section>
    <FollowUp items={items} checked={checked} id={id} />
    </>
  );
}

function Receipt({id}: {id: string}) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setMessage("شناسه کپی شد.");
    } catch {
      setMessage("شناسه را انتخاب و کپی کنید.");
    }
  }
  return (
    <section className="receipt">
      <strong>شناسه پیگیری</strong>
      <button type="button" onClick={copy}>کپی شناسه</button>
      <bdi dir="ltr">{id}</bdi>
      <small role="status">{message}</small>
    </section>
  );
}

export default function ApplicantJourney() {
  const {session}=useAccess();
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<Plan["plan_id"] | "">("");
  const [form, setForm] = useState(initial);
  const [invalid, setInvalid] = useState<FieldKey | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ApplicationResult | null>(null);
  const apply = useDecisionSubmission(api.apply);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function go(next: number) {
    setError("");
    setCode("");
    setStep(next);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (step === 0) {
      const validated = { ...form };
      for (const [key, title, min, max] of fields) {
        const value = parseEntry(key, form[key]);
        if (value === null || +value < min || +value > max) {
          setInvalid(key);
          setError(value === null
            ? `${title} را به صورت عدد صحیح وارد کنید.`
            : `${title} باید بین ${fa(String(min))} و ${fa(String(max))} باشد.`);
          document.getElementById(key)?.focus();
          return;
        }
        validated[key] = String(Number(value));
      }
      setInvalid(null);
      setForm(validated);
    }
    if (step < 2) {
      go(step + 1);
      return;
    }
    if (code !== "123456") {
      setError("کد را دوباره بررسی کنید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await apply({
        income: +form.income,
        age: +form.age,
        utilisation: +form.used / 100,
        ead: +form.ead,
        plan_id: plan || undefined,
      });
      setResult(response);
      go(3);
    } catch {
      setError(
        "نتیجه دریافت نشد. ممکن است درخواست ثبت شده باشد. بدون تغییر اطلاعات در همین صفحه دوباره تلاش کنید.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="journey" dir="rtl" lang="fa">
      <header>
        <b>نکسوس</b>
        <span>اعتبار خرید · نسخه آزمایشی</span>
      </header>
      <div className="journey-track" aria-hidden="true">
        {stages.map((label, i) => (
          <i key={label} className={i <= step ? "done" : ""} />
        ))}
      </div>
      <p className="journey-step">
        مرحله {fa(String(step + 1))} از ۴ · {stages[step]}
      </p>
      <h1 ref={heading} tabIndex={-1}>
        {result
          ? result.outcome === "approve" && result.plan?.guarantee_required
            ? "اعتبار تأیید شد و بررسی ضمانت باقی مانده است"
            : outcomes[result.outcome]
          : [
              "درخواست اعتبار خرید",
              "اطلاعات را بررسی کنید",
              "کد تأیید را وارد کنید",
            ][step]}
      </h1>
      {!result ? (
        <form onSubmit={submit}>
          {step === 0 && (
            <>
              <p>
                با اطلاعات فرضی امتحان کنید. همه مبالغ آزمایشی‌اند و اعتبار
                واقعی صادر نمی‌شود.
              </p>
              {session.development && (
                <label className="plan-picker">
                  طرح اقساطی آزمایشی
                  <select value={plan} onChange={event => {
                    const value = event.target.value;
                    setPlan(value === "short-v1" || value === "extended-v1" ? value : "");
                  }}>
                    <option value="">فقط ارزیابی اعتبار</option>
                    <option value="short-v1">۴ قسط · بدون ضمانت</option>
                    <option value="extended-v1">۱۲ قسط · با ضمانت</option>
                  </select>
                  <small>انتخاب طرح روی امتیاز اعتباری اثر ندارد.</small>
                </label>
              )}
              <div className="journey-fields">
                {fields.map(([key, title, , , unit]) => (
                  <label key={key} htmlFor={key}>
                    {title}
                    <span>
                      <input
                        id={key}
                        dir="ltr"
                        inputMode="numeric"
                        aria-invalid={invalid === key}
                        aria-describedby={invalid === key ? "field-error" : undefined}
                        aria-required="true"
                        value={form[key]}
                        onChange={(e) => {
                          if (invalid === key) {
                            setInvalid(null);
                            setError("");
                          }
                          setForm({ ...form, [key]: e.target.value });
                        }}
                      />
                      {unit}
                    </span>
                    {invalid === key && <small id="field-error" role="alert">{error}</small>}
                  </label>
                ))}
              </div>
              <small>
                اگر از هر ۱۰۰ واحد اعتبار، ۳۵ واحد خرج شده، عدد ۳۵ را وارد کنید.
              </small>
            </>
          )}
          {step === 1 && (
            <>
              {plan && <p className="plan-confirm">{plan === "short-v1"
                ? "۴ قسط · بدون ضمانت" : "۱۲ قسط · با ضمانت"}</p>}
              <dl>
                {fields.map(([key, title, , , unit]) => (
                  <div key={key}>
                    <dt>{title}</dt>
                    <dd>
                      {fa(form[key])} {unit}
                    </dd>
                  </div>
                ))}
              </dl>
              <label className="journey-consent">
                <input type="checkbox" required />
                موافقم این اطلاعات فرضی برای ارزیابی استفاده و نتیجه در پنل
                آزمایشی ثبت شود.
              </label>
            </>
          )}
          {step === 2 && (
            <>
              <p>
                پیامکی ارسال نمی‌شود. برای ادامه کد آزمایشی <b>۱۲۳۴۵۶</b> را
                وارد کنید.
              </p>
              <input
                className="journey-otp"
                dir="ltr"
                inputMode="numeric"
                aria-label="کد تأیید"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => {
                  setError("");
                  setCode(digits(e.target.value));
                }}
                required
              />
            </>
          )}
          {error && !invalid && <p role="alert">{error}</p>}
          <button disabled={busy}>
            {busy
              ? "در حال بررسی…"
              : ["ادامه", "تأیید اطلاعات", "مشاهده نتیجه"][step]}
          </button>
          {step > 0 && (
            <button
              className="back"
              type="button"
              disabled={busy}
              onClick={() => go(step - 1)}
            >
              بازگشت
            </button>
          )}
        </form>
      ) : (
        <>
          <p>
            {result.outcome === "approve"
              ? "این تأیید آزمایشی است و تعهد مالی ایجاد نمی‌کند."
              : result.outcome === "refer"
                ? "هنوز تصمیم نهایی گرفته نشده است. در نسخه آزمایشی، بررسی انسانی انجام نمی‌شود."
                : "می‌توانید اطلاعات مؤثر در ارزیابی را بررسی کنید. اصلاح اطلاعات، تأیید درخواست بعدی را تضمین نمی‌کند."}
          </p>
          {result.outcome !== "approve" && (
            <ReviewPlan items={result.guidance} form={form} id={result.decision_id} />
          )}
          {result.plan && <PlanTerms plan={result.plan} outcome={result.outcome} />}
          <Receipt id={result.decision_id} />
          <button
            onClick={() => {
              setPlan("");
              setForm(initial);
              setResult(null);
              go(0);
            }}
          >
            درخواست آزمایشی جدید
          </button>
        </>
      )}
      {!session.development&&<button className="back" onClick={endSession}>خروج از نکسوس</button>}
    </main>
  );
}
