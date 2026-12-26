import { useState } from "react";
import { configured, signIn } from "./identity";

export default function SignIn({ failed }: { failed: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed);
  async function start() {
    setBusy(true);
    try {
      await signIn();
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  return (
    <main className="journey" dir="rtl" lang="fa">
      <header>
        <b>نکسوس</b>
        <span>تصمیم‌یار اعتباری</span>
      </header>
      <h1>ورود به نکسوس</h1>
      {error ? (
        <p role="alert">
          امکان تأیید دسترسی نیست. اتصال و تنظیمات ورود سازمان را بررسی کنید.
        </p>
      ) : (
        <p>برای ادامه از حساب سازمانی خود استفاده کنید.</p>
      )}
      {configured && (
        <button disabled={busy} onClick={start}>
          {busy ? "در حال اتصال…" : "ورود با حساب سازمانی"}
        </button>
      )}
      {error && (
        <button className="back" onClick={() => window.location.reload()}>
          تلاش دوباره
        </button>
      )}
    </main>
  );
}
