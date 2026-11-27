"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Clock,
  Layers,
  CalendarDays,
  Bell,
  User,
  FileText,
  Flag,
  Star,
  ShieldCheck,
  Search,
  X,
  ArrowRight,
  Sprout,
} from "lucide-react";
import { useResource, dhakaDate, dhakaTime } from "@/lib/market";
import { ReadableValue } from "./admin-history";
import { RecordReference } from "./record-reference";

const categories = [
  ["reservations", "Reservations", CalendarDays],
  ["notifications", "Notifications", Bell],
  ["account", "Account activity", User],
  ["posts", "Posts & edits", FileText],
  ["reports", "Reports", Flag],
  ["reviews", "Reviews", Star],
  ["kyc", "KYC", ShieldCheck],
  ["audit", "Audit", Layers],
] as const;
type Entry = {
  reference?: string;
  id: string;
  category: string;
  occurred_at: string;
  event_type: string;
  actor_id: string;
  actor_role: string;
  target_type: string;
  target_id: string;
  status: string;
  summary: string;
  details: unknown;
};
type Results = {
  items: Entry[];
  total: number;
  page: number;
  limit: number;
  categories: Record<string, number>;
};
function Stamp({ value }: { value: string }) {
  return (
    <time dateTime={value} title="Asia/Dhaka">
      {dhakaDate(value)}
      <br />
      {dhakaTime(value)}
    </time>
  );
}
function Badge({ value }: { value: string }) {
  return (
    <span className={"hc-badge hc-status-" + value}>
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function HistoryCenter() {
  const [category, setCategory] = useState("");
  const [range, setRange] = useState("30");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [action, setAction] = useState("");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const detailsPanel = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (selected) detailsPanel.current?.focus();
  }, [selected]);
  const params = new URLSearchParams({
    category,
    range,
    role,
    status,
    action,
    search,
    page: String(page),
  });
  const r = useResource<Results>("/admin/history?" + params);
  const detail = useResource<{
    record: Entry;
    timeline: Entry[];
    total: number;
  }>(
    selected ? "/admin/history-entry?id=" + encodeURIComponent(selected) : null,
  );
  const change = (fn: () => void) => {
    fn();
    setPage(1);
    setSelected("");
  };
  const counts = r.data?.categories || {};
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const record = detail.data?.record;
  const close = () => {
    setSelected("");
    lastTrigger.current?.focus();
  };
  const targetLink = record
    ? (
        {
          post: "/admin/posts",
          report: "/admin/reports",
          user: "/admin/users",
          seller: "/admin/verification",
          review: "/admin/reviews",
        } as Record<string, string>
      )[record.target_type]
    : undefined;
  return (
    <div className="hc-page">
      <header className="hc-heading">
        <span className="hc-icon">
          <Clock />
        </span>
        <div>
          <h1>History</h1>
          <p>Browse preserved platform records category-wise.</p>
        </div>
        <Sprout className="hc-sprout" size={66} aria-hidden="true" />
      </header>
      <form
        className="hc-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          change(() => setSearch(draft.trim()));
        }}
      >
        <div className="hc-search">
          <span className="sr-only">Search history records</span>
          <Search size={18} />
          <input
            aria-label="Search history records"
            value={draft}
            maxLength={320}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Search reference, account email or shop…"
            aria-describedby="history-search-help"
          />
          <button type="submit" aria-label="Search history">
            Search
          </button>
        </div>
        <label>
          <span className="sr-only">History category</span>
          <select
            value={category}
            onChange={(e) => change(() => setCategory(e.target.value))}
          >
            <option value="">All Categories</option>
            {categories.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Actor role</span>
          <select
            value={role}
            onChange={(e) => change(() => setRole(e.target.value))}
          >
            <option value="">All Roles</option>
            {["consumer", "seller", "admin"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">History date range</span>
          <select
            value={range}
            onChange={(e) => change(() => setRange(e.target.value))}
          >
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last year</option>
            <option value="all">All time</option>
          </select>
        </label>
        <label>
          <span className="sr-only">History status</span>
          <select
            value={status}
            onChange={(e) => change(() => setStatus(e.target.value))}
          >
            <option value="">All statuses</option>
            {[
              "reserved",
              "collected",
              "cancelled",
              "cancelled_by_provider",
              "cancelled_due_to_edit",
              "no_show",
              "expired",
              "recorded",
              "queued",
              "sending",
              "sent",
              "failed",
              "open",
              "in_review",
              "resolved",
              "dismissed",
              "visible",
              "hidden",
              "submitted",
              "archived",
            ].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Action</span>
          <select
            aria-label="Action"
            value={action}
            onChange={(e) => change(() => setAction(e.target.value))}
          >
            <option value="">All actions</option>
            {[
              "user_warning",
              "user_suspended",
              "user_reactivated",
              "post_hidden",
              "review_hidden",
              "seller_verification",
              "report_resolved",
              "report_review_started",
              "admin_provisioned",
              "reserved",
              "collected",
              "cancelled",
              "cancelled_by_provider",
              "cancelled_due_to_edit",
              "no_show",
              "expired",
              "post_edit",
              "report_created",
              "review_created",
              "kyc_submitted",
            ].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </form>
      <p className="hc-search-help" id="history-search-help">
        Try USR-, RES-, FOOD-, RPT-, SHOP- references, a complete account email,
        shop name, or existing source ID. Category and date filters still apply.
      </p>
      <div className="hc-metrics" aria-label="Filtered history summary">
        {[
          ["Matching records", r.data?.total || 0, Layers],
          ["Reservations", counts.reservations || 0, CalendarDays],
          ["Account activity", counts.account || 0, User],
          ["Categories with records", Object.keys(counts).length, FileText],
        ].map(([label, value, Icon]) => {
          const MetricIcon = Icon as typeof Layers;
          return (
            <section key={String(label)}>
              <span className="hc-icon">
                <MetricIcon />
              </span>
              <div>
                <p>{String(label)}</p>
                <strong>
                  {r.loading
                    ? "…"
                    : r.error
                      ? "—"
                      : Number(value).toLocaleString()}
                </strong>
              </div>
            </section>
          );
        })}
      </div>
      <nav className="hc-tabs" aria-label="History categories">
        <button
          aria-pressed={!category}
          onClick={() => change(() => setCategory(""))}
        >
          <Layers size={16} /> All ({all})
        </button>
        {categories.map(([id, label, Icon]) => (
          <button
            key={id}
            aria-pressed={category === id}
            onClick={() => change(() => setCategory(id))}
          >
            <Icon size={16} />
            {label} ({counts[id] || 0})
          </button>
        ))}
      </nav>
      <div className={"hc-content" + (selected ? " hc-with-detail" : "")}>
        <section className="hc-records" aria-label="Historical records">
          {r.loading ? (
            <p role="status" className="hc-state">
              Loading history…
            </p>
          ) : r.error ? (
            <div role="alert" className="hc-state">
              <p>{r.error}</p>
              <button className="button outline" onClick={r.reload}>
                Retry history
              </button>
            </div>
          ) : !r.data?.items.length ? (
            <div className="hc-state">
              <Clock size={38} />
              <h2>No matching history</h2>
              <p>Try another category, date range, or search.</p>
            </div>
          ) : (
            <>
              <div className="hc-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Date & Time",
                        "Category",
                        "Actor",
                        "Target",
                        "Event Summary",
                        "Status",
                        "Action",
                      ].map((v) => (
                        <th key={v} scope="col">
                          {v}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.data.items.map((v) => (
                      <tr key={v.id} data-selected={selected === v.id}>
                        <td data-label="Date & Time">
                          <Stamp value={v.occurred_at} />
                        </td>
                        <td data-label="Category">
                          <span className="hc-badge">
                            {categories.find((c) => c[0] === v.category)?.[1] ||
                              v.category}
                          </span>
                        </td>
                        <td data-label="Actor">
                          {v.actor_id === "0" ? (
                            "Not recorded"
                          ) : (
                            <>
                              #{v.actor_id}
                              <br />
                              <small>{v.actor_role || "Recorded actor"}</small>
                            </>
                          )}
                        </td>
                        <td data-label="Target">
                          {v.target_type} #{v.target_id}
                            <RecordReference value={v.reference} compact />
                        </td>
                        <td data-label="Event Summary">{v.summary}</td>
                        <td data-label="Status">
                          <Badge value={v.status} />
                        </td>
                        <td>
                          <button
                            className="hc-view"
                            aria-expanded={selected === v.id}
                            aria-controls="history-details"
                            onClick={(e) => {
                              lastTrigger.current = e.currentTarget;
                              setSelected(v.id);
                            }}
                          >
                            View details <ArrowRight size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="hc-pagination">
                <span>
                  Showing {(page - 1) * 20 + 1}–
                  {Math.min(page * 20, r.data.total)} of{" "}
                  {r.data.total.toLocaleString()} records
                </span>
                <div>
                  <button
                    disabled={page === 1}
                    onClick={() => {
                      setPage(page - 1);
                      setSelected("");
                    }}
                  >
                    Previous
                  </button>
                  <span aria-live="polite">
                    Page {page} of {Math.max(1, Math.ceil(r.data.total / 20))}
                  </span>
                  <button
                    disabled={page * 20 >= r.data.total}
                    onClick={() => {
                      setPage(page + 1);
                      setSelected("");
                    }}
                  >
                    Next
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>
        {selected && (
          <aside
            ref={detailsPanel}
            tabIndex={-1}
            className="hc-details"
            id="history-details"
            aria-label="History details"
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
          >
            <header>
              <h2>
                <Layers size={20} /> History details
              </h2>
              <button onClick={close} aria-label="Close history details">
                <X size={18} />
              </button>
            </header>
            {detail.loading ? (
              <p role="status">Loading history details…</p>
            ) : detail.error ? (
              <div role="alert">
                <p>{detail.error}</p>
                <button onClick={detail.reload}>Retry details</button>
              </div>
            ) : (
              record && (
                <>
                  <p>
                    <Badge value={record.category} />{" "}
                    <Badge value={record.status} />
                  </p>
                  <h3>{record.summary}</h3>
                  <RecordReference value={record.reference} />
                  <dl>
                    <dt>Date & Time</dt>
                    <dd>
                      <Stamp value={record.occurred_at} />
                    </dd>
                    <dt>Actor</dt>
                    <dd>
                      {record.actor_id === "0"
                        ? "Not recorded"
                        : "#" + record.actor_id + " " + record.actor_role}
                    </dd>
                    <dt>Target</dt>
                    <dd>
                      {record.target_type} #{record.target_id}
                    </dd>
                    <dt>Record ID</dt>
                    <dd>{record.id}</dd>
                  </dl>
                  <div className="hc-values">
                    <ReadableValue value={record.details} />
                  </div>
                  {targetLink && (
                    <Link className="hc-view" href={targetLink}>
                      Open secure {record.target_type} workspace{" "}
                      <ArrowRight size={14} />
                    </Link>
                  )}
                  <h3 className="hc-timeline-title">
                    <Layers size={20} /> Recorded timeline
                  </h3>
                  <p className="hc-caption">
                    Persisted events for this target; newest first. Current
                    status can differ from an event.
                  </p>
                  <ol className="hc-timeline">
                    {detail.data?.timeline.map((v) => (
                      <li key={v.id}>
                        <strong>{v.summary}</strong>
                        <Stamp value={v.occurred_at} />
                        <small>
                          {v.actor_id === "0"
                            ? "Actor not recorded"
                            : "Actor #" + v.actor_id}
                        </small>
                      </li>
                    ))}
                  </ol>
                  {(detail.data?.total || 0) > 20 && (
                    <p>
                      Showing the latest 20 of {detail.data?.total} recorded
                      events. Search the target ID in History for more.
                    </p>
                  )}
                </>
              )
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
