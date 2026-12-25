"use client";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import Link from "next/link";
import { ReadableValue } from "./admin-history";
import {
  marketRequest,
  useResource,
  type FoodPost,
  dhakaDate,
  dhakaTime,
} from "@/lib/market";
import { PageTitle, Modal } from "./ui";
type Account = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  email_verified: boolean;
  seller_verification?: string;
  created_at?: string;
};
export function AdminUsers() {
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [verification, setVerification] = useState("");
  const [selected, setSelected] = useState<Account | null>(null);
  const [warning, setWarning] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const r = useResource<{ items: Account[]; total: number }>(
    `/admin/users?role=${role}&status=${status}&page=${page}&search=${encodeURIComponent(search)}&verification=${verification}`,
  );
  const current = r.data?.items.find((u) => u.id === selected?.id) || selected;
  return (
    <>
      <PageTitle
        title="Users & Accounts"
        description="Search, inspect, warn, suspend and reactivate platform accounts."
      />
      <form
        className="aj-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(draft.trim());
          setSelected(null);
          setPage(1);
        }}
      >
        <label>
          Search accounts
          <input
            maxLength={120}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Name, email or account ID"
          />
        </label>
        <label>
          Account role
          <select
            aria-label="Account role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
              setSelected(null);
            }}
          >
            <option value="">All roles</option>
            <option value="consumer">Consumer</option>
            <option value="seller">Seller</option>
          </select>
        </label>
        <label>
          Account status
          <select
            aria-label="Account status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
              setSelected(null);
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </label>
        <label>
          Email verification
          <select
            value={verification}
            onChange={(e) => {
              setVerification(e.target.value);
              setPage(1);
              setSelected(null);
            }}
          >
            <option value="">All verification</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </label>
        <button className="button">Search</button>
      </form>
      {success && (
        <p role="status" className="notice">
          {success}
        </p>
      )}
      <div className="aj-split">
        <section className="panel">
          <h2>Users & Accounts List</h2>
          {r.loading ? (
            <p role="status">Loading accounts...</p>
          ) : r.error ? (
            <p role="alert">{r.error}</p>
          ) : (
            <>
              <p>
                {r.data?.total ?? 0} accounts · Page {page}
              </p>
              <div className="aj-user-table">
                <div className="aj-user-row aj-user-head" aria-hidden="true">
                  <span /> <span>User</span>
                  <span>Role</span>
                  <span>Status</span>
                  <span>Email</span>
                  <span>Actions</span>
                </div>
                {r.data?.items.map((u) => (
                  <article
                    className={
                      "aj-user-row " + (current?.id === u.id ? "selected" : "")
                    }
                    key={u.id}
                  >
                    <span className="aj-avatar" aria-hidden="true">
                      {u.name.slice(0, 1)}
                    </span>
                    <div>
                      <strong>{u.name}</strong>
                      <small>{u.email}</small>
                    </div>
                    <span className="badge">{u.role}</span>
                    <span className={"badge " + u.status}>{u.status}</span>
                    <span>{u.email_verified ? "Verified" : "Unverified"}</span>
                    <button
                      className="button outline small"
                      onClick={() => {
                        setSelected(u);
                        setWarning(false);
                        setError("");
                      }}
                    >
                      View details
                    </button>
                  </article>
                ))}
              </div>
              {!r.data?.items.length && <p>No matching accounts.</p>}
              <div className="button-row">
                <button
                  className="button outline small"
                  disabled={page === 1}
                  onClick={() => {
                    setPage(page - 1);
                    setSelected(null);
                  }}
                >
                  Previous
                </button>
                <button
                  className="button outline small"
                  disabled={page * 20 >= (r.data?.total || 0)}
                  onClick={() => {
                    setPage(page + 1);
                    setSelected(null);
                  }}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
        <aside className="panel aj-detail">
          <h2>User Details</h2>
          {current ? (
            <>
              <div className="aj-identity">
                <span className="aj-avatar">{current.name.slice(0, 1)}</span>
                <div>
                  <h3>{current.name}</h3>
                  <p>{current.email}</p>
                  <span className="badge">{current.role}</span>{" "}
                  <span className={"badge " + current.status}>
                    {current.status}
                  </span>
                </div>
              </div>
              <dl>
                <dt>Account ID</dt>
                <dd>{current.id}</dd>
                {current.created_at && (
                  <>
                    <dt>Joined</dt>
                    <dd>
                      {dhakaDate(current.created_at)} ·{" "}
                      {dhakaTime(current.created_at)} (Dhaka)
                    </dd>
                  </>
                )}
                <dt>Email ownership</dt>
                <dd>{current.email_verified ? "Verified" : "Unverified"}</dd>
                {current.seller_verification && (
                  <>
                    <dt>Seller KYC</dt>
                    <dd>{current.seller_verification}</dd>
                  </>
                )}
              </dl>
              <div className="button-row">
                <button
                  className="button outline"
                  onClick={() => {
                    setWarning(true);
                    setReason("");
                    setError("");
                  }}
                >
                  Issue warning
                </button>
                <AccountStatusAction
                  account={current}
                  action={
                    current.status === "suspended" ? "reactivate" : "suspend"
                  }
                  onSuccess={r.reload}
                />
              </div>
              <ModerationHistory
                key={current.id + current.status + historyVersion}
                entity="users"
                id={current.id}
              />
            </>
          ) : (
            <p>
              Select an account to inspect its authorized details and history.
            </p>
          )}
        </aside>
      </div>
      {warning && current && (
        <Modal
          title={"Warn " + current.name}
          onClose={() => {
            if (!busy) setWarning(false);
          }}
        >
          <p>A warning does not suspend this account.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !reason.trim()) return;
              setBusy(true);
              setError("");
              try {
                await marketRequest("/admin/users/" + current.id + "/warn", {
                  reason,
                });
                setWarning(false);
                setSuccess(
                  "Warning recorded. The account status is unchanged.",
                );
                setHistoryVersion((version) => version + 1);
                r.reload();
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : "Unable to record this warning.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field">
              Warning reason
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="button-row">
              <button className="button" disabled={busy || !reason.trim()}>
                {busy ? "Recording..." : "Record warning"}
              </button>
              <button
                type="button"
                className="button outline"
                disabled={busy}
                onClick={() => setWarning(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

type ReportRecord = {
  reference?:string;
  id: string;
  reporter_id: string;
  target_type: string;
  post_id: string | null;
  user_id: string | null;
  reason: string;
  description: string;
  status: string;
  resolution_notes: string;
  created_at: string;
};
export function AdminReports() {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("open");
  const [target, setTarget] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const r = useResource<{ items: ReportRecord[]; total: number }>(
    "/admin/reports?status=" +
      status +
      "&target_type=" +
      target +
      "&page=" +
      page +
      "&search=" +
      encodeURIComponent(search),
  );
  return (
    <div className="aj-reports">
      <PageTitle
        title="Reports & Investigation"
        description="Review reports privately. A report is not a finding of wrongdoing."
      />
      <div className="form-two">
        <form
          className="aj-report-search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(draft.trim());
            setPage(1);
            setSelected(null);
          }}
        >
          <label>
            Search reports
            <input
              maxLength={120}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Report ID, reason or description"
            />
          </label>
          <button className="button outline small">Search reports</button>
        </form>
        <label className="field">
          Report status
          <select
            aria-label="Report status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setSelected(null);
              setPage(1);
            }}
          >
            {[
              ["", "All statuses"],
              ["open", "Open"],
              ["in_review", "In review"],
              ["resolved", "Resolved"],
              ["dismissed", "Dismissed"],
            ].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Report target
          <select
            aria-label="Report target"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setSelected(null);
              setPage(1);
            }}
          >
            <option value="">All targets</option>
            <option value="post">Food post</option>
            <option value="user">User account</option>
          </select>
        </label>
      </div>
      {r.loading ? (
        <p role="status">Loading reports…</p>
      ) : r.error ? (
        <p role="alert" className="form-error">
          {r.error}
        </p>
      ) : (
        <section className="panel aj-report-queue">
          {r.data?.items.map((v) => (
            <article className="manage-post" key={v.id}>
              <div>
                <h2>{v.reason}</h2>
          <RecordReference value={v.reference} label="Report reference"/>
                <small>
                  Report #{v.id} · {dhakaDate(v.created_at)} ·{" "}
                  {dhakaTime(v.created_at)} (Dhaka)
                </small>
                <p>
                  {v.target_type === "post" ? "Food post" : "User account"} ·{" "}
                  {v.status.replaceAll("_", " ")}
                </p>
              </div>
              <button
                className="button outline small"
                onClick={() => setSelected(v.id)}
              >
                Review report
              </button>
            </article>
          ))}
          {!r.data?.items.length && <p>No reports match these filters.</p>}
          <div className="button-row">
            <button
              className="button outline small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              className="button outline small"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {selected && (
        <section className="panel aj-investigation" aria-label="Report details">
          <div className="button-row">
            <h2>Report details</h2>
            <button
              className="button outline small"
              onClick={() => {
                setSelected(null);
                r.reload();
              }}
            >
              Close investigation
            </button>
          </div>
          <ReportInspection key={selected} id={selected} />
        </section>
      )}
    </div>
  );
}
function ReportInspection({ id }: { id: string }) {
  const r = useResource<{ report: ReportRecord }>("/admin/reports/" + id);
  if (r.loading) return <p role="status">Loading report…</p>;
  if (r.error || !r.data)
    return <p role="alert">{r.error || "Report unavailable."}</p>;
  const v = r.data.report;
  return (
    <div className="aj-case">
      <div className="aj-case-details">
        <p>Reporter ID: {v.reporter_id} · Admin-only information</p>
        <p>
          Report #{v.id} · {dhakaDate(v.created_at)} · {dhakaTime(v.created_at)}{" "}
          (Dhaka)
        </p>
        <h2>{v.reason}</h2>
        <p className="review-body">
          {v.description || "No additional description."}
        </p>
        <p>Status: {v.status.replaceAll("_", " ")}</p>
        {v.resolution_notes && (
          <p className="review-body">{v.resolution_notes}</p>
        )}
        {v.post_id && <ReportedPost id={v.post_id} reportID={v.id} />}
        {v.user_id && <ReportedUser id={v.user_id} />}
      </div>
      <aside className="aj-case-actions">
        <h3>Take Action</h3>
        <ReportResolution report={v} onSuccess={r.reload} />
        <ModerationHistory key={v.status} entity="reports" id={id} />
      </aside>
    </div>
  );
}
function ReportedPost({ id, reportID }: { id: string; reportID?: string }) {
  const r = useResource<{ post: FoodPost }>("/admin/posts/" + id);
  if (r.loading) return <p role="status">Loading reported food…</p>;
  if (r.error || !r.data)
    return <p role="alert">{r.error || "Post unavailable."}</p>;
  const p = r.data.post;
  return (
    <section className="panel">
      <h3>{p.title || "Untitled food post"}</h3>
      <p>
        {p.shop_name} · {p.status}
      </p>
      <Link className="button outline small" href="/admin/users">
        Manage Seller account #{p.seller_id}
      </Link>
      <p className="review-body">{p.description}</p>
      <div className="uploaded-images">
        {p.images.map((i) => (
          <img
            key={i.id}
            src={i.thumbnail_url}
            alt={p.title}
            width="100"
            height="100"
            referrerPolicy="no-referrer"
          />
        ))}
      </div>
      <details className="aj-food-detail">
        <summary>Food information & audit history</summary>
        <dl>
          <dt>Category</dt>
          <dd>{p.category.replaceAll("_", " ")}</dd>
          <dt>Price</dt>
          <dd>{p.post_type === "free" ? "Free" : "BDT " + p.unit_price}</dd>
          <dt>Inventory</dt>
          <dd>
            {p.remaining_quantity} / {p.total_quantity} portions
          </dd>
          <dt>Pickup</dt>
          <dd>
            {dhakaDate(p.pickup_start)} {dhakaTime(p.pickup_start)}–
            {dhakaTime(p.pickup_end)} (Dhaka)
          </dd>
          <dt>Location</dt>
          <dd>
            {p.pickup_address}, {p.area}, {p.city}
          </dd>
          <dt>Storage</dt>
          <dd>{p.storage_type.replaceAll("_", " ")}</dd>
          <dt>Consume within</dt>
          <dd>{p.consume_within_hours} hours</dd>
          <dt>Prepared at</dt>
          <dd>
            {p.cooked_at
              ? dhakaDate(p.cooked_at) + " " + dhakaTime(p.cooked_at)
              : "Not applicable"}
          </dd>
        </dl>
        <p>Ingredients: {p.ingredients || "Not specified"}</p>
        <p>Allergens: {p.allergens?.join(", ") || "None declared"}</p>
      </details>
      {p.status !== "hidden" && (
        <HidePostAction id={id} reportID={reportID} onSuccess={r.reload} />
      )}
      <details>
        <summary>Post edit history</summary>
        <PostEditHistory id={id} />
      </details>
      <details>
        <summary>Post moderation history</summary>
        <ModerationHistory entity="posts" id={id} />
      </details>
    </section>
  );
}
export function ModerationHistory({
  entity,
  id,
}: {
  entity: "users" | "reports" | "posts" | "reviews";
  id: string;
}) {
  const [page, setPage] = useState(1);
  const r = useResource<{
    items: {
      id: string;
      admin_id: string;
      action: string;
      after: unknown;
      created_at: string;
    }[];
    total: number;
  }>(
    "/admin/" +
      entity +
      "/" +
      id +
      (entity === "posts" ? "/moderation-history" : "/history") +
      "?page=" +
      page,
  );
  return (
    <section className="panel">
      <h3>Moderation history</h3>
      {r.loading ? (
        <p role="status">Loading history…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          {r.data?.items.map((a) => (
            <article key={a.id}>
              <p>
                {a.action.replaceAll("_", " ")} · Admin {a.admin_id} ·{" "}
                {new Date(a.created_at).toLocaleString("en-GB", {
                  timeZone: "Asia/Dhaka",
                  hour12: true,
                })}
              </p>
              <p className="review-body">
                <ReadableValue value={a.after} />
              </p>
            </article>
          ))}
          {!r.data?.items.length && <p>No moderation actions recorded.</p>}
          <div className="button-row">
            <button
              className="button outline small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              className="button outline small"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
function AccountStatusAction({
  account,
  onSuccess,
  action,
}: {
  account: Account;
  onSuccess: () => void;
  action: "suspend" | "reactivate";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verb = action === "suspend" ? "Suspend" : "Reactivate";
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await marketRequest("/admin/users/" + account.id + "/" + action, {
        reason,
      });
      setOpen(false);
      onSuccess();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update this account.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="button outline small"
        onClick={() => {
          setOpen(true);
          setError("");
          setReason("");
        }}
      >
        {verb} account
      </button>
      {open && (
        <Modal
          title={verb + " " + account.name}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p>
            {action === "suspend"
              ? "Existing sessions will be revoked and active reservations will be cancelled without a no-show penalty. Published Seller posts will be hidden."
              : "Email and separate Seller verification requirements remain unchanged. Old sessions stay revoked, hidden food is not republished, and cancelled reservations are not reopened."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label className="field">
              {action === "suspend"
                ? "Suspension reason"
                : "Reactivation reason"}
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button" disabled={busy || !reason.trim()}>
              {busy
                ? "Saving…"
                : action === "suspend"
                  ? "Confirm suspension"
                  : "Confirm reactivation"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function PostEditHistory({ id }: { id: string }) {
  const r = useResource<{
    items: {
      field: string;
      tier: number;
      version: number;
      old_value: unknown;
      new_value: unknown;
      created_at: string;
    }[];
  }>("/admin/posts/" + id + "/edit-logs");
  return (
    <section className="panel">
      <h3>Post edit history</h3>
      {r.loading ? (
        <p role="status">Loading edits…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          {r.data?.items.map((a, i) => (
            <article key={i}>
              <p>
                {a.field} · Version {a.version} · Tier {a.tier}
              </p>
              <p className="review-body">
                Before: <ReadableValue value={a.old_value} />
                <br />
                After: <ReadableValue value={a.new_value} />
              </p>
            </article>
          ))}
          {!r.data?.items.length && <p>No edits recorded.</p>}
        </>
      )}
    </section>
  );
}
function ReportedUser({ id }: { id: string }) {
  const r = useResource<{ user: Account }>("/admin/users/" + id);
  if (r.loading) return <p role="status">Loading reported account…</p>;
  if (r.error || !r.data)
    return <p role="alert">{r.error || "Account unavailable."}</p>;
  const u = r.data.user;
  return (
    <section className="panel">
      <h3>{u.name}</h3>
      <p>
        {u.email} · {u.role} · {u.status}
      </p>
      <p>Email {u.email_verified ? "verified" : "unverified"}</p>
      {u.seller_verification && (
        <p>Seller verification: {u.seller_verification}</p>
      )}
      <ModerationHistory entity="users" id={id} />
    </section>
  );
}

export function AccountNotices({
  hideEmpty = false,
  heading = "Account updates",
}: { hideEmpty?: boolean; heading?: string } = {}) {
  const [page, setPage] = useState(1);
  const r = useResource<{
    items: { id: string; action: string; reason: string; created_at: string }[];
    total: number;
  }>("/me/moderation-notices?page=" + page);
  if (hideEmpty && !r.error && (r.loading || !r.data?.items.length))
    return null;
  return (
    <section className="panel">
      <h2>{heading}</h2>
      {r.loading ? (
        <p role="status">Loading account updates…</p>
      ) : r.error ? (
        <p className="form-error" role="alert">
          {r.error}
        </p>
      ) : (
        <>
          {r.data?.items.map((n) => (
            <article key={n.id}>
              <h3>
                {n.action === "user_warning"
                  ? "Account warning"
                  : "Account reactivated"}
              </h3>
              <p className="review-body">{n.reason}</p>
              <p>
                {new Date(n.created_at).toLocaleString("en-GB", {
                  timeZone: "Asia/Dhaka",
                  hour12: true,
                })}
              </p>
            </article>
          ))}
          {!r.data?.items.length && <p>No account updates.</p>}
          {(r.data?.total || 0) > 20 && (
            <div className="button-row">
              <button
                className="button outline small"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="button outline small"
                disabled={page * 20 >= (r.data?.total || 0)}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
function HidePostAction({
  id,
  reportID,
  onSuccess,
}: {
  id: string;
  reportID?: string;
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await marketRequest("/admin/posts/" + id + "/hide", {
        reason,
        report_id: reportID,
      });
      setOpen(false);
      onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to hide this post.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="button outline"
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        Hide post
      </button>
      {open && (
        <Modal
          title="Hide food post"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p>
            This removes the post from public inventory and prevents new
            reservations. Active reservations will be cancelled without a
            no-show penalty. Historical records are preserved.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label className="field">
              Moderation reason
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button" disabled={busy || !reason.trim()}>
              {busy ? "Hiding…" : "Confirm hide"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function ReportResolution({
  report,
  onSuccess,
}: {
  report: ReportRecord;
  onSuccess: () => void;
}) {
  const [outcome, setOutcome] = useState("resolved");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function act() {
    setBusy(true);
    setError("");
    try {
      await marketRequest(
        "/admin/reports/" +
          report.id +
          (report.status === "open" ? "/review" : "/resolve"),
        report.status === "open" ? {} : { status: outcome, reason },
      );
      onSuccess();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update this report.",
      );
      onSuccess();
    } finally {
      setBusy(false);
    }
  }
  if (report.status === "resolved" || report.status === "dismissed")
    return <p>This report has a recorded resolution.</p>;
  return (
    <section className="panel">
      <h3>Report workflow</h3>
      {report.status === "open" ? (
        <button className="button" disabled={busy} onClick={() => void act()}>
          {busy ? "Starting review…" : "Start review"}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act();
          }}
        >
          <label className="field">
            Resolution outcome
            <select
              aria-label="Resolution outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              disabled={busy}
            >
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </label>
          <label className="field">
            Resolution notes
            <textarea
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
            />
          </label>
          <p>
            Resolution records the investigation outcome. It does not
            automatically hide posts, suspend accounts or cancel reservations.
          </p>
          <button className="button" disabled={busy || !reason.trim()}>
            {busy ? "Recording…" : "Record resolution"}
          </button>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
