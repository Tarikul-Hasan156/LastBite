"use client";
import { useState } from "react";
import { useResource, type PostPage, dhakaDate, dhakaTime } from "@/lib/market";
import { PageTitle } from "./ui";
export function ReadableValue({
  value,
  depth = 0,
}: {
  value: unknown;
  depth?: number;
}) {
  if (value === null || value === undefined) return <span>Not set</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (typeof value !== "object")
    return (
      <span>
        {typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)
          ? dhakaDate(value) + " " + dhakaTime(value)
          : String(value)}
      </span>
    );
  if (depth > 3) return <span>Additional nested detail</span>;
  return (
    <span className="audit-fields" role="list">
      {Object.entries(value).map(([key, v]) => (
        <span key={key} role="listitem">
          <strong>{key.replaceAll("_", " ")}</strong>
          <span>
            <ReadableValue value={v} depth={depth + 1} />
          </span>
        </span>
      ))}
    </span>
  );
}
export function AdminPostPicker({
  onSelect,
}: {
  onSelect: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState("");
  const r = useResource<PostPage>(
    "/admin/posts?search=" + encodeURIComponent(q) + "&page=" + page,
  );
  return (
    <section className="panel">
      <h2>Find a food post</h2>
      <form
        className="button-row"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(draft.trim());
          setPage(1);
          setChosen("");
        }}
      >
        <label className="field">
          Post title
          <input
            maxLength={120}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Search posts by title"
          />
        </label>
        <button className="button">Search posts</button>
      </form>
      {chosen ? (
        <p role="status">
          Selected post #{chosen}. Search again to choose another post.
        </p>
      ) : r.loading ? (
        <p role="status">Loading posts...</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          {r.data?.items.map((p) => (
            <article className="manage-post" key={p.id}>
              <div>
                <h3>{p.title || "Untitled draft"}</h3>
                <p>
                  Post #{p.id} · {p.shop_name} · {p.status}
                </p>
              </div>
              <button
                className="button outline"
                onClick={() => {
                  setChosen(p.id);
                  onSelect(p.id);
                }}
              >
                View post history
              </button>
            </article>
          ))}
          {!r.data?.items.length && <p>No matching posts.</p>}
          <div className="button-row">
            <button
              className="button outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous posts
            </button>
            <button
              className="button outline"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next posts
            </button>
          </div>
        </>
      )}
    </section>
  );
}
type Audit = {
  id: string;
  admin_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before: unknown;
  after: unknown;
  created_at: string;
};
export function AdminAuditHistory() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const r = useResource<{ items: Audit[]; total: number }>(
    "/admin/audit-history?action=" +
      encodeURIComponent(action) +
      "&entity=" +
      entity +
      "&page=" +
      page,
  );
  return (
    <>
      <PageTitle
        title="Moderation history"
        description="Recorded warnings and Admin decisions. Historical records are read-only."
      />
      <section className="panel form-grid">
        <label className="field">
          Action
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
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
            ].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Target type
          <select
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All targets</option>
            {["user", "seller", "post", "report", "review"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </section>
      {r.loading ? (
        <p role="status">Loading audit history...</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <section className="panel audit-timeline">
          {r.data?.items.map((a) => (
            <article key={a.id}>
              <h2>{a.action.replaceAll("_", " ")}</h2>
              <p>
                Admin {a.admin_id} · {a.entity_type} #{a.entity_id} ·{" "}
                {dhakaDate(a.created_at)} {dhakaTime(a.created_at)}
              </p>
              <h3>Previous state</h3>
              <ReadableValue value={a.before} />
              <h3>Current state</h3>
              <ReadableValue value={a.after} />
            </article>
          ))}
          {!r.data?.items.length && <p>No matching moderation events.</p>}
          <div className="button-row">
            <button
              className="button outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous events
            </button>
            <button
              className="button outline"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next events
            </button>
          </div>
        </section>
      )}
    </>
  );
}
