import { Link } from "react-router-dom";
import Breadcrumbs from "../components/Breadcrumbs";
import PageMeta from "../components/PageMeta";

const BREADCRUMBS = [
  { label: "Dashboard", to: "/" },
  { label: "404 Not Found" },
];

export default function NotFound() {
  return (
    <div className="page">
      <PageMeta
        title="Page Not Found (404)"
        description="The requested CreatorGear page could not be found."
        path="/404"
        breadcrumbs={BREADCRUMBS}
      />
      <Breadcrumbs items={BREADCRUMBS} />

      <div className="page-header">
        <div>
          <h1>404 — Page Not Found</h1>
          <p>
            The page you requested does not exist or may have been moved.
          </p>
        </div>
      </div>

      <div className="form-card not-found-card">
        <h2>Where would you like to go?</h2>
        <p>Choose one of the workspace sections below to continue:</p>
        <div className="not-found-links">
          <Link to="/" className="not-found-link">
            Dashboard
          </Link>
          <Link to="/creators" className="not-found-link">
            Creators
          </Link>
          <Link to="/gear" className="not-found-link">
            Gear
          </Link>
          <Link to="/import" className="not-found-link">
            Bulk Import
          </Link>
          <Link to="/feedback" className="not-found-link">
            Feedback
          </Link>
          <Link to="/team" className="not-found-link">
            Team
          </Link>
        </div>
      </div>
    </div>
  );
}
