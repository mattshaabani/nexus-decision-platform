import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import type { DecisionDetail as DecisionDetailType } from "../api";

function badgeClass(outcome: string): string {
  const o = outcome.toLowerCase();
  if (o.includes("approve")) return "approve";
  if (o.includes("refer")) return "refer";
  return "decline";
}

export default function DecisionDetailPage() {
  const { id = "" } = useParams();
  const [data, setData] = useState<DecisionDetailType | null>(null);
  const [replay, setReplay] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api
      .decision(id)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [id]);

  const featureData = data?.features
    ? Object.entries(data.features).map(([name, value]) => ({ name, value }))
    : [];

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="card">
        <p className="muted">
          <Link to="/">← Decisioning</Link>
        </p>
        <h2>Decision detail</h2>
        {error && <p className="error">{error}</p>}
        {data && (
          <>
            <p>
              <span className={`badge ${badgeClass(data.outcome)}`}>
                {data.outcome}
              </span>{" "}
              score <strong>{data.score.toFixed(1)}</strong> · PD{" "}
              {(data.probability * 100).toFixed(2)}%
            </p>
            <p className="muted mono">{data.decision_id}</p>
            <div className="metrics" style={{ marginTop: "0.75rem" }}>
              <div className="metric">
                <div className="k">model</div>
                <div className="v" style={{ fontSize: "0.95rem" }}>
                  {data.model_version}
                </div>
              </div>
              <div className="metric">
                <div className="k">policy</div>
                <div className="v" style={{ fontSize: "0.95rem" }}>
                  {data.policy_version ?? "—"}
                </div>
              </div>
              <div className="metric">
                <div className="k">expected loss</div>
                <div className="v">
                  {data.expected_loss != null
                    ? data.expected_loss.toFixed(2)
                    : "—"}
                </div>
              </div>
              <div className="metric">
                <div className="k">EAD</div>
                <div className="v">{data.ead ?? "—"}</div>
              </div>
            </div>
            <p style={{ marginTop: "0.85rem" }}>
              Reasons: {data.reason_codes?.join(", ") || "—"}
            </p>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  setReplay(await api.replay(id));
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Replaying…" : "Replay decision"}
            </button>
            {replay && (
              <pre className="result mono">{JSON.stringify(replay, null, 2)}</pre>
            )}
          </>
        )}
      </section>

      {featureData.length > 0 && (
        <section className="card">
          <h2>Feature inputs</h2>
          <div style={{ width: "100%", height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={featureData}>
                <XAxis dataKey="name" stroke="#93a0b8" />
                <YAxis stroke="#93a0b8" />
                <Tooltip />
                <Bar dataKey="value" fill="#3dd6c6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}