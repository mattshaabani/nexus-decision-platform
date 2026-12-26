import { guaranteeLabels } from "./guaranteeLabels";
import { useState } from "react";
import { api, type GuaranteeEvent } from "./api";
import { decisionTime } from "./decisionTime";
import { useAccess } from "./access";

type Status = GuaranteeEvent["status"];

export default function GuaranteeReview({id, initial}: {id: string; initial: GuaranteeEvent[]}) {
  const {can} = useAccess();
  const [history, setHistory] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const current = history.at(-1)?.status ?? "pending";

  async function update(status?: Status) {
    if (busy) return;
    setBusy(true);
    try {
      const events = status
        ? await api.reviewGuarantee(id, status, history.length)
        : (await api.decision(id)).guarantee_history;
      if (!events) throw Error("Missing history");
      setHistory(events);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-panel guarantee-review">
      <h2>پیگیری ضمانت</h2>
      <strong role="status">{guaranteeLabels[current]}</strong>
      <p>فقط وضعیت بررسی آزمایشی را ثبت کنید. هیچ مدرکی بارگذاری نمی‌شود و نتیجه اعتباری تغییر نمی‌کند.</p>
      {history.length > 0 && <ol>{history.map(event =>
        <li key={event.revision}>{guaranteeLabels[event.status]} · {decisionTime(event.recorded_at)}</li>
      )}</ol>}
      {error && <p role="alert">وضعیت فعلی مشخص نیست. پیش از ادامه، سوابق را دوباره دریافت کنید.</p>}
      <div className="review-actions">
        {error ? <button className="button button-secondary" disabled={busy}
          onClick={() => update()}>دریافت سوابق</button>
        : can("guarantee:review") && current !== "verified" && (
          current === "received" ? <>
            <button className="button button-secondary" disabled={busy}
              onClick={() => update("correction")}>ثبت نیاز به اصلاح</button>
            <button className="button button-primary" disabled={busy}
              onClick={() => update("verified")}>تأیید نهایی ضمانت</button>
          </> : <button className="button button-primary" disabled={busy}
            onClick={() => update("received")}>ثبت دریافت ضمانت</button>
        )}
      </div>
    </section>
  );
}
