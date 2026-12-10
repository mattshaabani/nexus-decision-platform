import { useEffect, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import type { Champion, ExplainResponse, FPAResponse, ScoreResponse } from "./api";
import DecisionDetailPage from "./pages/DecisionDetail";
import MonitoringPage from "./pages/Monitoring";
import "./App.css";

function outcomeClass(outcome: string): string {
  const o = outcome.toLowerCase();
  if (o.includes("approve")) return "approve";
  if (o.includes("refer")) return "refer";
  return "decline";
}

export default function App() {
  const location = useLocation();
  const [health, setHealth] = useState("…");
  const [champion, setChampion] = useState<Champion | null>(null);
  const [champError, setChampError] = useState<string | null>(null);

  const [form, setForm] = useState({
    person_id: "ui-demo-1",
    income: 55000,
    age: 35,
    utilisation: 0.35,
    ead: 10000,
  });
  const [result, setResult] = useState<ScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [lookupId, setLookupId] = useState("");
  const [lookup, setLookup] = useState<Record<string, unknown> | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [explainText, setExplainText] = useState<ExplainResponse | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainBusy, setExplainBusy] = useState(false);

  const [fpaForm, setFpaForm] = useState({
    metric_name: "default_rate",
    actual: 0.042,
    plan: 0.035,
    period: "2026-Q3",
  });
  const [fpaResult, setFpaResult] = useState<FPAResponse | null>(null);
  const [fpaError, setFpaError] = useState<string | null>(null);
  const [fpaBusy, setFpaBusy] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((h) => setHealth(`${h.status} · v${h.version}`))
      .catch((e) => setHealth(`down (${e.message})`));
    api
      .champion()
      .then(setChampion)
      .catch((e) => setChampError(e.message));
  }, []);

  async function onScore(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.score(form);
      setResult(r);
      setLookupId(r.decision_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const decisioning = (
    <div className="grid">
      <section className="card">
        <h2>Score application</h2>
        <p className="muted">Policy-separated decision · EL from PD × LGD × EAD</p>
        <form onSubmit={onScore} className="form">
          <label>
            Person ID
            <input
              value={form.person_id}
              onChange={(e) => setForm({ ...form, person_id: e.target.value })}
            />
          </label>
          <label>
            Income
            <input
              type="number"
              value={form.income}
              onChange={(e) => setForm({ ...form, income: Number(e.target.value) })}
            />
          </label>
          <label>
            Age
            <input
              type="number"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
            />
          </label>
          <label>
            Utilisation (0–1)
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              value={form.utilisation}
              onChange={(e) =>
                setForm({ ...form, utilisation: Number(e.target.value) })
              }
            />
          </label>
          <label>
            EAD (exposure)
            <input
              type="number"
              value={form.ead}
              onChange={(e) => setForm({ ...form, ead: Number(e.target.value) })}
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Scoring…" : "Run decision"}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        {result && (
          <div className="result">
            <p>
              <span className={`badge ${outcomeClass(result.outcome)}`}>
                {result.outcome}
              </span>{" "}
              <strong>{result.score.toFixed(1)}</strong> · PD{" "}
              {(result.probability * 100).toFixed(2)}%
            </p>
            <p className="muted mono">id {result.decision_id}</p>
            <p>Reasons: {result.reason_codes.join(", ") || "—"}</p>
            {"expected_loss" in result && result.expected_loss != null && (
              <p className="muted">
                EL ≈ {Number(result.expected_loss).toFixed(2)}
                {result.policy_version ? ` · ${result.policy_version}` : ""}
              </p>
            )}
            <p>
              <Link to={`/decisions/${result.decision_id}`}>
                Open decision detail →
              </Link>
            </p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Lookup & explain</h2>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            setLookupError(null);
            setLookup(null);
            try {
              setLookup(await api.decision(lookupId.trim()));
            } catch (err) {
              setLookupError(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <label>
            Decision ID
            <input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="from score result"
            />
          </label>
          <button type="submit" className="secondary">
            Lookup
          </button>
        </form>
        {lookupError && <p className="error">{lookupError}</p>}
        {lookup && (
          <pre className="result mono">{JSON.stringify(lookup, null, 2)}</pre>
        )}
        <button
          type="button"
          className="secondary"
          style={{ marginTop: "0.75rem" }}
          disabled={explainBusy || !lookupId.trim()}
          onClick={async () => {
            setExplainBusy(true);
            setExplainError(null);
            setExplainText(null);
            try {
              setExplainText(
                await api.explain(lookupId.trim(), "Why was this decision made?")
              );
            } catch (err) {
              setExplainError(err instanceof Error ? err.message : String(err));
            } finally {
              setExplainBusy(false);
            }
          }}
        >
          {explainBusy ? "Explaining…" : "Explain (grounded)"}
        </button>
        {explainError && <p className="error">{explainError}</p>}
        {explainText && (
          <div className="result">
            <p>{explainText.explanation}</p>
            <p className="muted">
              {explainText.grounding} · {explainText.model}
            </p>
          </div>
        )}
      </section>
    </div>
  );

  const championPage = (
    <section className="card">
      <h2>Champion model</h2>
      {champError && <p className="error">{champError}</p>}
      {champion && (
        <>
          <p>
            <strong>{champion.model_version}</strong>
          </p>
          <div className="metrics">
            {Object.entries(champion.metrics).map(([k, v]) => (
              <div className="metric" key={k}>
                <div className="k">{k}</div>
                <div className="v">
                  {typeof v === "number" ? v.toFixed(4) : String(v)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );

  const fpaPage = (
    <section className="card">
      <h2>FP&A investigate</h2>
      <p className="muted">
        Narrative only — never books forecasts or changes decisions.
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setFpaBusy(true);
          setFpaError(null);
          setFpaResult(null);
          try {
            setFpaResult(await api.fpaInvestigate(fpaForm));
          } catch (err) {
            setFpaError(err instanceof Error ? err.message : String(err));
          } finally {
            setFpaBusy(false);
          }
        }}
      >
        <label>
          Metric
          <input
            value={fpaForm.metric_name}
            onChange={(e) =>
              setFpaForm({ ...fpaForm, metric_name: e.target.value })
            }
          />
        </label>
        <label>
          Actual
          <input
            type="number"
            step="0.001"
            value={fpaForm.actual}
            onChange={(e) =>
              setFpaForm({ ...fpaForm, actual: Number(e.target.value) })
            }
          />
        </label>
        <label>
          Plan
          <input
            type="number"
            step="0.001"
            value={fpaForm.plan}
            onChange={(e) =>
              setFpaForm({ ...fpaForm, plan: Number(e.target.value) })
            }
          />
        </label>
        <label>
          Period
          <input
            value={fpaForm.period}
            onChange={(e) =>
              setFpaForm({ ...fpaForm, period: e.target.value })
            }
          />
        </label>
        <button type="submit" disabled={fpaBusy}>
          {fpaBusy ? "Investigating…" : "Investigate variance"}
        </button>
      </form>
      {fpaError && <p className="error">{fpaError}</p>}
      {fpaResult && (
        <div className="result">
          <p>{fpaResult.summary}</p>
          <p className="muted">
            {fpaResult.grounding} · {fpaResult.model}
          </p>
        </div>
      )}
    </section>
  );

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <h1>Nexus Decision Platform</h1>
          <p>Governed credit decisioning · API {health}</p>
        </div>
        <nav className="nav">
          <Link className={location.pathname === "/" ? "active" : ""} to="/">
            Decisioning
          </Link>
          <Link
            className={location.pathname === "/champion" ? "active" : ""}
            to="/champion"
          >
            Champion
          </Link>
          <Link
            className={location.pathname === "/monitoring" ? "active" : ""}
            to="/monitoring"
          >
            Monitoring
          </Link>
          <Link className={location.pathname === "/fpa" ? "active" : ""} to="/fpa">
            FP&A
          </Link>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={decisioning} />
        <Route path="/champion" element={championPage} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/fpa" element={fpaPage} />
        <Route path="/decisions/:id" element={<DecisionDetailPage />} />
      </Routes>
    </div>
  );
}