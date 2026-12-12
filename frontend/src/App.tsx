import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import type { Champion } from "./api";
import ApplicantJourney from "./pages/ApplicantJourney";
import ApplicationsPage from "./pages/Applications";
import DecisionDetailPage from "./pages/DecisionDetail";
import DecisioningPage from "./pages/Decisioning";
import FpaPage from "./pages/Fpa";
import ModelCenter from "./pages/ModelCenter";
import MonitoringPage from "./pages/Monitoring";
import ProviderDashboard from "./pages/ProviderDashboard";
import "./App.css";

type Health =
  | { state: "loading"; label: string }
  | { state: "online"; label: string }
  | { state: "offline"; label: string };

const navigation = [
  { to: "/", label: "نمای کلی", icon: "overview", end: true },
  { to: "/applications", label: "درخواست‌ها", icon: "applications" },
  { to: "/decisioning", label: "آزمایش تصمیم", icon: "decisioning" },
  { to: "/models", label: "مدل ثبت‌شده", icon: "models" },
  { to: "/monitoring", label: "پایش مدل", icon: "monitoring" },
  { to: "/fpa", label: "تحلیل برنامه", icon: "analysis" },
];

const titles: Record<string, string> = {
  "/": "نمای کلی",
  "/applications": "صف درخواست‌ها",
  "/decisioning": "آزمایش تصمیم",
  "/models": "مدل ثبت‌شده",
  "/monitoring": "پایش مدل",
  "/fpa": "تحلیل برنامه",
};

function NavigationIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    applications: <><path d="M7 3h8l4 4v14H5V3h2Z" /><path d="M14 3v5h5M8 13h8M8 17h8" /></>,
    decisioning: <><circle cx="6" cy="6" r="2" /><circle cx="18" cy="18" r="2" /><path d="M8 6h4a4 4 0 0 1 4 4v4a4 4 0 0 0 4 4M6 8v8a4 4 0 0 0 4 4h6" /></>,
    models: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
    monitoring: <><path d="M3 12h4l3-8 5 16 3-8h3" /><path d="M3 21h18" /></>,
    analysis: <><path d="M4 19V5M4 19h17" /><path d="M8 15v-3M12 15V8M16 15v-5M20 15V6" /></>,
  };

  return (
    <svg className="nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {paths[name] ?? paths.overview}
      </g>
    </svg>
  );
}

function ProviderShell({
  health,
  champion,
  championError,
}: {
  health: Health;
  champion: Champion | null;
  championError: string | null;
}) {
  const location = useLocation();
  const title = location.pathname.startsWith("/decisions/")
    ? "جزئیات تصمیم"
    : titles[location.pathname] ?? "فضای سازمانی";

  return (
    <div className="provider-shell">
      <aside className="sidebar">
        <Link className="brand-lockup" to="/" aria-label="Nexus، نمای کلی">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 5v14h5V10l9 9V5h-5v9L5 5Z" />
            </svg>
          </span>
          <span><b>NEXUS</b><small>تصمیم‌یار اعتباری</small></span>
        </Link>
        <div className="nav-caption">فضای کاری</div>
        <nav className="primary-nav" aria-label="ناوبری سازمانی">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={"end" in item ? item.end : false}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              <NavigationIcon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-org">
            <span className="org-avatar" aria-hidden="true">ن</span>
            <span><b>سازمان نمونه</b><small>محیط نمایشی</small></span>
          </div>
          <div className={`api-state ${health.state}`}>
            <span className="state-dot" aria-hidden="true" />
            <span>{health.label}</span>
          </div>
        </div>
      </aside>

      <div className="provider-main">
        <header className="topbar">
          <div>
            <p className="breadcrumb">Nexus <span>/</span> {title}</p>
            <span className="topbar-subtitle">مدیریت تصمیم‌ها و شواهد مدل</span>
          </div>
          <div className="topbar-actions">
            <span className="environment-badge"><span /> نمایشی · داده ساختگی</span>
            <Link className="button button-preview" to="/apply">پیش‌نمایش مسیر متقاضی</Link>
          </div>
        </header>
        <main className="workspace-content" id="main-content">
          <Outlet context={{ health, champion, championError }} />
        </main>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <section className="workspace-panel not-found">
      <h1>این صفحه پیدا نشد</h1>
      <p>نشانی را بررسی کنید یا به نمای کلی برگردید.</p>
      <Link className="button button-primary" to="/">نمای کلی</Link>
    </section>
  );
}

function WorkspaceRoutes({
  health,
  champion,
  championError,
}: {
  health: Health;
  champion: Champion | null;
  championError: string | null;
}) {
  return (
    <Routes>
      <Route path="/apply" element={<ApplicantJourney />} />
      <Route
        element={
          <ProviderShell
            health={health}
            champion={champion}
            championError={championError}
          />
        }
      >
        <Route index element={<ProviderDashboard champion={champion} championError={championError} />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="decisioning" element={<DecisioningPage />} />
        <Route path="models" element={<ModelCenter champion={champion} error={championError} />} />
        <Route path="monitoring" element={<MonitoringPage champion={champion} error={championError} />} />
        <Route path="fpa" element={<FpaPage />} />
        <Route path="decisions/:id" element={<DecisionDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const [health, setHealth] = useState<Health>({ state: "loading", label: "در حال اتصال به API" });
  const [champion, setChampion] = useState<Champion | null>(null);
  const [championError, setChampionError] = useState<string | null>(null);

  useEffect(() => {
    api
      .health()
      .then((response) =>
        setHealth({ state: "online", label: `API متصل · v${response.version}` }),
      )
      .catch((error: unknown) =>
        setHealth({
          state: "offline",
          label: error instanceof Error ? "API در دسترس نیست" : "خطای اتصال API",
        }),
      );
    api
      .champion()
      .then(setChampion)
      .catch((error: unknown) =>
        setChampionError(error instanceof Error ? error.message : String(error)),
      );
  }, []);

  return (
    <WorkspaceRoutes
      health={health}
      champion={champion}
      championError={championError}
    />
  );
}
