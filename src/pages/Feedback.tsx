import { useCallback, useEffect, useState } from "react";
import Breadcrumbs from "../components/Breadcrumbs";
import PageMeta from "../components/PageMeta";
import { supabase } from "../lib/supabase";

const FEEDBACK_BREADCRUMBS = [
  { label: "Dashboard", to: "/" },
  { label: "Feedback" },
];
import { formatDate } from "../lib/utils";
import type { FeedbackEntry } from "../types";

export default function Feedback() {
  const [items, setItems] = useState<FeedbackEntry[]>([]);
  const [search, setSearch] = useState("");
  const [pageFilter, setPageFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const fetchFeedback = useCallback(async () => {
    setError("");

    const { data, error: fetchError } = await supabase
      .from("creatorgear_public_feedback")
      .select("id, message, page_path, created_at")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message || "Could not load feedback.");
      setLoading(false);
      return;
    }

    setItems((data || []) as FeedbackEntry[]);
    setLoading(false);
  }, []);

  async function refreshFeedback() {
    setLoading(true);
    await fetchFeedback();
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchFeedback());
  }, [fetchFeedback]);

  async function removeFeedback(item: FeedbackEntry) {
    const confirmed = window.confirm(
      "Remove this feedback entry? This action cannot be undone."
    );
    if (!confirmed) return;

    setRemovingId(item.id);
    setError("");

    const { error: deleteError } = await supabase
      .from("creatorgear_public_feedback")
      .delete()
      .eq("id", item.id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setItems((current) => current.filter((entry) => entry.id !== item.id));
    }

    setRemovingId(null);
  }

  const pagePaths = Array.from(
    new Set(items.map((item) => item.page_path))
  ).sort();

  const filteredItems = items.filter((item) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesQuery =
      !query ||
      item.message.toLocaleLowerCase().includes(query) ||
      item.page_path.toLocaleLowerCase().includes(query);
    const matchesPage =
      pageFilter === "all" || item.page_path === pageFilter;
    return matchesQuery && matchesPage;
  });

  return (
    <div className="page">
      <PageMeta
        title="Feedback"
        description="Review public user feedback submitted from CreatorGear."
        path="/feedback"
        breadcrumbs={FEEDBACK_BREADCRUMBS}
      />
      <Breadcrumbs items={FEEDBACK_BREADCRUMBS} />
      <div className="page-header">
        <div>
          <h1>Feedback</h1>
          <p>Review public user feedback submitted from CreatorGear.</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={refreshFeedback}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="team-summary">
        <div className="team-summary-card">
          <span>Total Feedback</span>
          <strong>{items.length}</strong>
        </div>

        <div className="team-summary-card">
          <span>Pages With Feedback</span>
          <strong>{pagePaths.length}</strong>
        </div>

        <div className="team-summary-card">
          <span>Latest Received</span>
          <strong>{items[0] ? formatDate(items[0].created_at) : "—"}</strong>
        </div>
      </div>

      <div className="creator-toolbar">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search feedback message or page path"
          aria-label="Search feedback"
        />
        <select
          value={pageFilter}
          onChange={(e) => setPageFilter(e.target.value)}
          aria-label="Filter feedback by page"
        >
          <option value="all">All pages</option>
          {pagePaths.map((path) => (
            <option key={path} value={path}>
              {path}
            </option>
          ))}
        </select>
        <span>
          {filteredItems.length} of {items.length} entries
        </span>
      </div>

      <div className="table-card">
        {loading ? (
          <div className="empty-state">Loading feedback...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <h3>No feedback yet</h3>
            <p>User submissions will appear here once received.</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-state">
            <h3>No matching feedback</h3>
            <p>Try another search or page filter.</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Page</th>
                <th>Message</th>
                <th>Received</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <code>{item.page_path}</code>
                  </td>

                  <td className="feedback-message-cell">{item.message}</td>

                  <td>{formatDate(item.created_at)}</td>

                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => removeFeedback(item)}
                        disabled={removingId === item.id}
                      >
                        {removingId === item.id ? "Removing..." : "Remove"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
