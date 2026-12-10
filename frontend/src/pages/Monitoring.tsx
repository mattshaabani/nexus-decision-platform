import { useEffect, useState } from "react";
import {
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
} from "recharts";
import { api } from "../api";
import type { Champion } from "../api";

export default function MonitoringPage() {
  const [champion, setChampion] = useState<Champion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .champion()
      .then(setChampion)
      .catch((e) => setError(e.message));
  }, []);

  const metrics = champion
    ? Object.entries(champion.metrics).map(([name, value]) => ({
        name,
        value: typeof value === "number" ? value : 0,
        fill: name.includes("gap") || name === "brier" || name === "psi"
          ? "#5b8cff"
          : "#3dd6c6",
      }))
    : [];

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <section className="card">
        <h2>Monitoring overview</h2>
        <p className="muted">
          Live champion metrics (gate / fairness / stability). Full delayed-label
          panels come later.
        </p>
        {error && <p className="error">{error}</p>}
        {champion && (
          <p>
            Champion <strong>{champion.model_version}</strong>
          </p>
        )}
        <div className="metrics">
          {metrics.map((m) => (
            <div className="metric" key={m.name}>
              <div className="k">{m.name}</div>
              <div className="v">{m.value.toFixed(4)}</div>
            </div>
          ))}
        </div>
      </section>

      {metrics.length > 0 && (
        <section className="card">
          <h2>Metric profile</h2>
          <div style={{ width: "100%", height: 280 }}>
            <ResponsiveContainer>
              <RadialBarChart
                innerRadius="20%"
                outerRadius="100%"
                data={metrics.map((m) => ({
                  ...m,
                  // scale for display only
                  value: Math.min(Math.abs(m.value) * (m.name === "gini" ? 100 : 100), 100),
                }))}
                startAngle={180}
                endAngle={0}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" background cornerRadius={6} />
              </RadialBarChart>
            </ResponsiveContainer>
          </div>
          <p className="muted">Radial view is normalized for visual comparison, not raw units.</p>
        </section>
      )}
    </div>
  );
} 