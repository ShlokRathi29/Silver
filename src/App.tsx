import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
} from "react-router-dom";
import { useAuth } from "./hooks/useSupabase";

const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Creators = lazy(() => import("./pages/Creators"));
const Gear = lazy(() => import("./pages/Gear"));
const BulkImport = lazy(() => import("./pages/BulkImport"));
const Feedback = lazy(() => import("./pages/Feedback"));
const Team = lazy(() => import("./pages/Team"));
const NotFound = lazy(() => import("./pages/NotFound"));

function navItemClass({ isActive }: { isActive: boolean }) {
  return isActive ? "admin-nav-item is-active" : "admin-nav-item";
}

function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    return (
      <Suspense fallback={<div>Loading...</div>}>
        <Login />
      </Suspense>
    );
  }

  return (
    <BrowserRouter>
      <div className="app-layout">
        <aside className="sidebar">
          <div className="sidebar-logo">CreatorGear</div>

          <nav className="admin-nav" aria-label="Admin navigation">
            <NavLink to="/" end className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <rect x="2.5" y="2.5" width="6" height="6" rx="1" />
                <rect x="11.5" y="2.5" width="6" height="6" rx="1" />
                <rect x="2.5" y="11.5" width="6" height="6" rx="1" />
                <rect x="11.5" y="11.5" width="6" height="6" rx="1" />
              </svg>
              <span>Dashboard</span>
            </NavLink>

            <NavLink to="/creators" className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="7" cy="6" r="3" />
                <path d="M1.8 16.8c.4-3 2.4-4.7 5.2-4.7s4.8 1.7 5.2 4.7" />
                <path d="M13 3.4a3 3 0 0 1 0 5.2m1.4 3.7c2.1.7 3.3 2.2 3.7 4.5" />
              </svg>
              <span>Creators</span>
            </NavLink>

            <NavLink to="/gear" className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <rect x="2.8" y="5.5" width="14.4" height="10.5" rx="2" />
                <path d="M7 5.5l1.2-2h3.6l1.2 2" />
                <circle cx="10" cy="10.8" r="2.7" />
              </svg>
              <span>Gear</span>
            </NavLink>

            <NavLink to="/import" className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 3.2v8.8" />
                <path d="M6.8 6.4L10 3.2l3.2 3.2" />
                <path d="M3.5 13.5v2.3a1.2 1.2 0 0 0 1.2 1.2h10.6a1.2 1.2 0 0 0 1.2-1.2v-2.3" />
              </svg>
              <span>Bulk Import</span>
            </NavLink>

            <NavLink to="/feedback" className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3.5 4.2h13a1.5 1.5 0 0 1 1.5 1.5v7.6a1.5 1.5 0 0 1-1.5 1.5H8l-4 3v-3H3.5A1.5 1.5 0 0 1 2 13.3V5.7a1.5 1.5 0 0 1 1.5-1.5z" />
              </svg>
              <span>Feedback</span>
            </NavLink>

            <NavLink to="/team" className={navItemClass}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="7" cy="6" r="2.6" />
                <circle cx="14" cy="7" r="2.1" />
                <path d="M1.8 16.8c.3-2.8 2.2-4.4 5.2-4.4s4.9 1.6 5.2 4.4" />
                <path d="M12.7 12.3c2.8-.3 4.6 1.2 5 4.2" />
              </svg>
              <span>Team</span>
            </NavLink>
          </nav>
        </aside>

        <main className="main-content">
          <Suspense fallback={<div className="page">Loading...</div>}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/creators" element={<Creators />} />
              <Route path="/gear" element={<Gear />} />
              <Route path="/import" element={<BulkImport />} />
              <Route path="/feedback" element={<Feedback />} />
              <Route path="/team" element={<Team />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
