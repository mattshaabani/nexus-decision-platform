import { guaranteeLabels } from "./guaranteeLabels";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type GuaranteeEvent } from "./api";
import { decisionTime } from "./decisionTime";
import { useAccess } from "./access";

type Status = GuaranteeEvent["status"];

export default function GuaranteeReview({id, history, onUpdate}: {
  id: string;
  history: GuaranteeEvent[];
  onUpdate: (events: GuaranteeEvent[]) => void;
}) {
  const {can, session} = useAccess();
  const channelName = JSON.stringify(["guarantee", session.tenant_id, id]);
  const channel = useRef<BroadcastChannel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const current = history.at(-1)?.status ?? "pending";

  const running = useRef(false);
  const refreshPending = useRef(false);
  const [notice, setNotice] = useState("");

  const update = useCallback(async (status?: Status) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice("");
    try {
      let events: GuaranteeEvent[] | undefined;
      let conflict = false;
      if (status) {
        try {
          events = await api.reviewGuarantee(id, status, history.length);
        } catch (reason) {
          if (!(reason instanceof Error && reason.message.startsWith("409:"))) throw reason;
          conflict = true;
        }
      }
      // A second tab may save while our previous read is still in flight.
      while (!events || refreshPending.current) {
        refreshPending.current = false;
        events = (await api.decision(id)).guarantee_history;
        if (!events) throw Error("Missing history");
      }
      if (!events || events.length < history.length) throw Error("Incomplete history");
      onUpdate(events);
      if (status && !conflict) channel.current?.postMessage("refresh");
      if (conflict) {
        setNotice("تغییر شما ثبت نشد. آخرین وضعیت پرونده را بررسی کنید.");
      } else if (!status && events.length > history.length) {
        setNotice("سوابق ضمانت به‌روز شد.");
      }
      setError(false);
    } catch {
      setError(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [id, history.length, onUpdate]);

  useEffect(() => {
    if (current === "verified") return;
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel(channelName);
      channel.current.onmessage = () => {
        if (running.current) refreshPending.current = true;
        else void update();
      };
    }
    const refresh = () => {
      if (document.visibilityState === "visible") void update();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      channel.current?.close();
      channel.current = null;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [current, update, channelName]);

  return (
    <section className="workspace-panel guarantee-review">
      <h2>پیگیری ضمانت</h2>
      <strong role="status">{guaranteeLabels[current]}</strong>
      <p>فقط وضعیت بررسی آزمایشی را ثبت کنید. هیچ مدرکی بارگذاری نمی‌شود و نتیجه اعتباری تغییر نمی‌کند.</p>
      {history.length > 0 && <ol>{history.map(event =>
        <li key={event.revision}>{guaranteeLabels[event.status]} · {decisionTime(event.recorded_at)}</li>
      )}</ol>}
      {notice && <p role="status">{notice}</p>}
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
