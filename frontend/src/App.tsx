import {useAccess} from "./access";
import {endSession} from "./identity";
import { useEffect, useRef, useState } from "react";
import { Navigate, Link, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import type { Champion } from "./api";
import ApplicantJourney from "./pages/ApplicantJourney";
import ApplicationsPage, { type QueuePosition } from "./pages/Applications";
import DecisionDetailPage from "./pages/DecisionDetail";
import DecisioningPage from "./pages/Decisioning";
import FpaPage from "./pages/Fpa";
import ModelCenter from "./pages/ModelCenter";
import MonitoringPage from "./pages/Monitoring";
import PolicyPreviewPage from "./pages/PolicyPreview";
import ProviderDashboard from "./pages/ProviderDashboard";
import "./App.css";
import "@fontsource-variable/vazirmatn";
import "./experience.css";

type Health =
  | { state: "loading"; label: string }
  | { state: "online"; label: string }
  | { state: "offline"; label: string };

const navigation = [
  { to: "/", scope: "decision:read", label: "نمای کلی", icon: "overview", end: true },
  { to: "/applications", scope: "decision:read", label: "درخواست‌ها", icon: "applications" },
  { to: "/decisioning", scope: "decision:create", label: "آزمایش تصمیم", icon: "decisioning" },
  { to: "/policy", scope: "policy:preview", label: "آزمایش سیاست", icon: "policy" },
  { to: "/models", scope: "model:read", label: "مدل ثبت‌شده", icon: "models" },
  { to: "/monitoring", scope: "model:read", label: "پایش مدل", icon: "monitoring" },
  { to: "/fpa", scope: "support:fpa", label: "تحلیل برنامه", icon: "analysis" },
];

const titles: Record<string, string> = {
  "/": "نمای کلی",
  "/applications": "صف درخواست‌ها",
  "/decisioning": "آزمایش تصمیم",
  "/policy": "آزمایش سیاست اعتباری",
  "/models": "مدل ثبت‌شده",
  "/monitoring": "پایش مدل",
  "/fpa": "تحلیل برنامه",
};

function NavigationIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    applications: <><path d="M7 3h8l4 4v14H5V3h2Z" /><path d="M14 3v5h5M8 13h8M8 17h8" /></>,
    decisioning: <><circle cx="6" cy="6" r="2" /><circle cx="18" cy="18" r="2" /><path d="M8 6h4a4 4 0 0 1 4 4v4a4 4 0 0 0 4 4M6 8v8a4 4 0 0 0 4 4h6" /></>,
    policy: <><path d="M3 7h5m4 0h9M3 17h11m4 0h3"/><circle cx="10" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></>,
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
  const {can,session}=useAccess();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 821px)");
    const close = () => setMenuOpen(false);
    wide.addEventListener("change", close);
    window.addEventListener("popstate", close);
    return () => {
      wide.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
    };
  }, []);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const links = navigation.filter(item => can(item.scope));
  const title = location.pathname.startsWith("/decisions/")
    ? "جزئیات تصمیم"
    : titles[location.pathname] ?? "فضای سازمانی";

  return (
    <div className="provider-shell">
      <aside className="sidebar"
        onKeyDown={event => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            menuToggle.current?.focus();
          }
        }}>
        <Link className="brand-lockup" to={links[0]?.to ?? "/"} onClick={() => setMenuOpen(false)} aria-label={`Nexus، ${links[0]?.label}`}>
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 5v14h5V10l9 9V5h-5v9L5 5Z" />
            </svg>
          </span>
          <span><b>NEXUS</b><small>تصمیم‌یار اعتباری</small></span>
        </Link>
        <button type="button" className="menu-toggle" ref={menuToggle}
          aria-expanded={menuOpen} aria-controls="manager-navigation"
          onClick={() => setMenuOpen(open => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d={menuOpen ? "M5 5L19 19M5 19L19 5" : "M3 5H21M3 12H21M3 19H21"}
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          {menuOpen ? "بستن" : "منو"}
        </button>
        <div className="nav-caption">فضای کاری</div>
        <nav id="manager-navigation" className="primary-nav" aria-label="ناوبری سازمانی">
          {links.map((item) => (
            <NavLink
              key={item.to}
              onClick={() => setMenuOpen(false)}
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
            <span><b>{session.development?"سازمان نمونه":"فضای سازمانی"}</b><small>{session.development?"محیط نمایشی":<bdi>{session.tenant_id}</bdi>}</small></span>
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
            {can("application:create")&&<Link className="button button-preview" to="/apply">پیش‌نمایش مسیر متقاضی</Link>}
            {!session.development&&<button className="button button-secondary" onClick={endSession}>خروج از نکسوس</button>}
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
  const location = useLocation();
  const [position, remember] = useState<QueuePosition>();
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
        <Route index element={<ProviderDashboard />} />
        <Route path="applications" element={<ApplicationsPage key={location.key} position={position} remember={remember} />} />
        <Route path="decisioning" element={<DecisioningPage />} />
        <Route path="policy" element={<PolicyPreviewPage />} />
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

  const {can}=useAccess();
  const path = useLocation().pathname.replace(/\/+$/, "").toLowerCase();
  const applicant = path === "/apply";
  const landing = navigation.find(item=>can(item.scope))?.to ?? (can("application:create")?"/apply":null);
  const required = applicant ? "application:create" : path.startsWith("/decisions/") ? "decision:read" :
    navigation.find(item=>item.to===(path||"/"))?.scope;
  const showWorkspace = Boolean(required && can(required) && !applicant);
  const needsModel = can("model:read") && (path === "/models" || path === "/monitoring");
  useEffect(() => {
    if (!showWorkspace) return;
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
    if (!needsModel) return;
    let active = true;
    api.champion().then(data => {
      if (active) {
        setChampion(data);
        setChampionError(null);
      }
    }).catch((error: unknown) => {
      if (active) {
        setChampion(null);
        setChampionError(error instanceof Error && error.message.startsWith("404:")
          ? "unregistered" : "unavailable");
      }
    });
    return () => { active = false; };
  }, [showWorkspace, needsModel]);

  if(!landing || !required || !can(required)){
    if(landing)return <Navigate to={landing} replace/>;
    return <main className="journey"><h1>دسترسی فعال نیست</h1>
      <p>برای دریافت دسترسی به نکسوس با مدیر سازمان تماس بگیرید.</p>
      <button onClick={endSession}>خروج از نکسوس</button></main>;
  }
  return (
    <WorkspaceRoutes
      health={health}
      champion={champion}
      championError={championError}
    />
  );
}
