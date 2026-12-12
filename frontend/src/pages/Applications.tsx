import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { demoQueue, formatNumber, outcomeLabel, outcomeTone } from "../demoData";

export default function ApplicationsPage() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const filtered = useMemo(
    () =>
      demoQueue.filter((row) => {
        const matchesQuery = row.decision_id.toLowerCase().includes(query.trim().toLowerCase());
        return matchesQuery && (status === "all" || row.outcome === status);
      }),
    [query, status],
  );

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <h1>صف درخواست‌ها</h1>
          <p>یافتن نتیجه، مرحله و نسخه مدل هر درخواست نمونه</p>
        </div>
        <Link className="button button-primary" to="/decisioning">آزمایش تصمیم جدید</Link>
      </section>
      <div className="demo-banner" role="note">
        <span className="demo-mark" aria-hidden="true" />
        فهرست زیر فقط داده ساختگی رابط کاربری است؛ این صفحه به فهرست زنده درخواست‌ها متصل نیست.
      </div>
      <section className="workspace-panel">
        <div className="filter-row">
          <label className="search-control">
            جست‌وجوی شناسه
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="مثلاً DEMO-1042"
              dir="ltr"
            />
          </label>
          <label className="compact-control">
            وضعیت
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">همه وضعیت‌ها</option>
              <option value="approve">تأیید</option>
              <option value="refer">ارجاع</option>
              <option value="decline">رد</option>
            </select>
          </label>
          <span className="filter-count">{formatNumber(filtered.length)} ردیف نمونه</span>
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
                <th scope="col"><span className="sr-only">جزئیات</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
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
                  <td><Link className="text-link" to={`/decisions/${row.decision_id}`}>جزئیات</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="empty-state">نمونه‌ای با این جست‌وجو پیدا نشد. شناسه یا فیلتر وضعیت را تغییر دهید.</p>
          )}
        </div>
      </section>
    </div>
  );
}
