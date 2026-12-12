import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Champion } from "../api";
import { demoQueue, formatNumber, outcomeLabel, outcomeTone } from "../demoData";

type Props = {
  champion: Champion | null;
  championError: string | null;
};

const trend = [
  { day: "۱", requests: 168, approval: 67 },
  { day: "۳", requests: 181, approval: 68 },
  { day: "۵", requests: 176, approval: 66 },
  { day: "۷", requests: 207, approval: 69 },
  { day: "۹", requests: 193, approval: 70 },
  { day: "۱۱", requests: 218, approval: 68 },
  { day: "۱۳", requests: 231, approval: 71 },
  { day: "۱۵", requests: 211, approval: 69 },
  { day: "۱۷", requests: 246, approval: 70 },
  { day: "۱۹", requests: 239, approval: 68 },
  { day: "۲۱", requests: 267, approval: 72 },
  { day: "۲۳", requests: 251, approval: 71 },
  { day: "۲۵", requests: 278, approval: 70 },
  { day: "۲۷", requests: 286, approval: 72 },
];

function TrendChart({ days }: { days: number }) {
  const data = trend.slice(-days);
  const volumePoints = data
    .map((item, index) => {
      const x = 36 + (index * 700) / Math.max(data.length - 1, 1);
      const y = 172 - (item.requests / 320) * 142;
      return `${x},${y}`;
    })
    .join(" ");
  const approvalPoints = data
    .map((item, index) => {
      const x = 36 + (index * 700) / Math.max(data.length - 1, 1);
      const y = 172 - ((item.approval - 55) / 25) * 142;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="chart-frame">
      <svg
        className="trend-chart"
        viewBox="0 0 760 218"
        role="img"
        aria-label="نمودار نمایشی حجم درخواست‌ها و نرخ پذیرش در روزهای اخیر"
      >
        {[30, 65, 101, 136, 172].map((y) => (
          <line key={y} x1="36" x2="736" y1={y} y2={y} className="chart-grid" />
        ))}
        <polyline points={volumePoints} className="chart-line chart-volume" />
        <polyline points={approvalPoints} className="chart-line chart-approval" />
        {data.map((item, index) => {
          const x = 36 + (index * 700) / Math.max(data.length - 1, 1);
          const y = 172 - (item.requests / 320) * 142;
          return (
            <circle key={item.day} cx={x} cy={y} r="3.5" className="chart-point">
              <title>{`روز ${item.day}: ${formatNumber(item.requests)} درخواست`}</title>
            </circle>
          );
        })}
        <text x="36" y="204" className="chart-axis">
          روز {data[0]?.day}
        </text>
        <text x="736" y="204" textAnchor="end" className="chart-axis">
          روز {data[data.length - 1]?.day}
        </text>
      </svg>
    </div>
  );
}

export default function ProviderDashboard({ champion, championError }: Props) {
  const [range, setRange] = useState(14);
  const latest = useMemo(() => demoQueue.slice(0, 4), []);

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>نمای کلی سبد اعتباری</h1>
          <p>تصویر وضعیت تصمیم‌ها و عملکرد مدل ثبت‌شده</p>
        </div>
        <Link className="button button-primary" to="/decisioning">
          آزمایش یک تصمیم
        </Link>
      </section>

      <div className="demo-banner" role="note">
        <span className="demo-mark" aria-hidden="true" />
        داده‌ها و ارقام این نمای کلی ساختگی‌اند و به عملکرد مشتری واقعی اشاره ندارند.
      </div>

      <section className="metric-strip" aria-label="خلاصه نمونه">
        <div>
          <span>درخواست‌های نمونه</span>
          <strong>{formatNumber(2480)}</strong>
          <small>مجموع در مجموعه نمایشی</small>
        </div>
        <div>
          <span>نرخ پذیرش نمونه</span>
          <strong>{formatNumber(68.2, 1)}٪</strong>
          <small>داده ساختگی · ۳۰ روز</small>
        </div>
        <div>
          <span>نیازمند بررسی</span>
          <strong>{formatNumber(18)}</strong>
          <small>نمونه‌های صف بررسی</small>
        </div>
        <div className="metric-source">
          <span>مدل ثبت‌شده</span>
          <strong>{champion?.model_version ?? "—"}</strong>
          <small>{champion ? "شاخص‌ها از API محلی" : championError ?? "در حال دریافت…"}</small>
        </div>
      </section>

      <section className="workspace-panel">
        <div className="section-heading">
          <div>
            <h2>روند درخواست‌ها</h2>
            <p>حجم و نرخ پذیرش در مجموعه نمایشی</p>
          </div>
          <label className="compact-control">
            بازه
            <select
              value={range}
              onChange={(event) => setRange(Number(event.target.value))}
            >
              <option value={7}>۷ روز</option>
              <option value={14}>۱۴ روز</option>
            </select>
          </label>
        </div>
        <div className="chart-legend">
          <span><i className="legend-dot volume" /> درخواست‌ها</span>
          <span><i className="legend-dot approval" /> نرخ پذیرش</span>
          <small>مقادیر نمایشی و ساختگی</small>
        </div>
        <TrendChart days={range} />
      </section>

      <section className="workspace-panel table-panel">
        <div className="section-heading">
          <div>
            <h2>درخواست‌های اخیر</h2>
            <p>ردیف‌های نمونه برای نمایش مسیر بررسی</p>
          </div>
          <Link className="text-link" to="/applications">مشاهده صف درخواست‌ها</Link>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">شناسه نمونه</th>
                <th scope="col">وضعیت</th>
                <th scope="col">احتمال نکول</th>
                <th scope="col">مرحله</th>
                <th scope="col">مدل</th>
                <th scope="col">آخرین تغییر</th>
              </tr>
            </thead>
            <tbody>
              {latest.map((row) => (
                <tr key={row.decision_id}>
                  <td>
                    <Link className="record-link" dir="ltr" to={`/decisions/${row.decision_id}`}>
                      {row.decision_id}
                    </Link>
                  </td>
                  <td><span className={`status-pill ${outcomeTone(row.outcome)}`}>{outcomeLabel(row.outcome)}</span></td>
                  <td>{formatNumber(row.probability * 100, 1)}٪</td>
                  <td>{row.stage}</td>
                  <td dir="ltr">{row.model_version}</td>
                  <td>{row.updated_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
