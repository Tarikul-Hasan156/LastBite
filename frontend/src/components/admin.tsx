"use client";
import { AdminReviews } from "./public-reviews";
import Link from "next/link";
import { AdminUsers, AdminReports } from "./moderation";
import { useState } from "react";
import { Application, marketRequest, useResource } from "@/lib/market";
import { PageTitle, Modal, Empty } from "./ui";
export default function Admin({ section }: { section?: string }) {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Application | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const relevant = !section || section === "verification";
  const r = useResource<{ items: Application[]; total: number }>(
    relevant ? "/admin/sellers?status=" + status + "&page=" + page : null,
  );
  async function decide(action: "approve" | "reject") {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await marketRequest("/admin/sellers/" + selected.user_id + "/" + action, {
        reason,
      });
      setSelected(null);
      setReason("");
      setSuccess(
        action === "approve" ? "Seller approved." : "Seller rejected.",
      );
      r.reload();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to record this decision.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (section === "reviews") return <AdminReviews />;
  if (section === "reports") return <AdminReports />;
  if (section === "users") return <AdminUsers />;
  if (section === "posts") return <PostAudit />;
  if (!relevant)
    return (
      <>
        <PageTitle
          description=""
          title={
            section === "posts"
              ? "Posts & audit trail"
              : section === "users"
                ? "People & shops"
                : "Report queue"
          }
        />
        <Empty
          title="Not available in this phase"
          description="Seller verification is ready for review."
        >
          <Link className="button" href="/admin/verification">
            Seller verification
          </Link>
        </Empty>
      </>
    );
  return (
    <>
      <PageTitle
        description=""
        title={section ? "Seller verification" : "Admin dashboard"}
      />
      {success && (
        <p role="status" className="notice">
          {success}
        </p>
      )}
      <label>
        Application status{" "}
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </label>
      {r.loading ? (
        <p role="status">Loading applications…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <section className="panel">
          <h2>{r.data?.total || 0} applications</h2>
          {r.data?.items.map((a) => (
            <article className="manage-post" key={a.user_id}>
              <div>
                <h3>{a.shop_name}</h3>
                <p>
                  {a.name} · {a.email} · {a.city} · {a.verification_status}
                </p>
              </div>
              <button
                className="button outline small"
                onClick={async () => {
                  try {
                    const detail = await marketRequest<{
                      application: Application;
                    }>("/admin/sellers/" + a.user_id);
                    setSelected(detail.application);
                  } catch (e) {
                    setSuccess(
                      e instanceof Error
                        ? e.message
                        : "Unable to load application.",
                    );
                  }
                  setReason("");
                  setError("");
                }}
              >
                Review application
              </button>
            </article>
          ))}
          {!r.data?.items.length && <p>No applications in this queue.</p>}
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
        <Modal
          title={selected.shop_name}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <p>
            {selected.name} · {selected.email}
          </p>
          <p>
            {selected.address}, {selected.area}, {selected.city}
          </p>
          <p>
            Status: <strong>{selected.verification_status}</strong>
          </p>
          {selected.rejection_reason && <p>{selected.rejection_reason}</p>}
          <h3>Private verification documents</h3>
          {selected.documents.map((d) => (
            <p key={d.id}>
              <a
                className="button outline small"
                href={d.download_url}
                target="_blank"
                rel="noreferrer"
              >
                Review {d.document_type.replaceAll("_", " ")}
              </a>
            </p>
          ))}
          {selected.verification_status === "pending" && (
            <>
              <label>
                Rejection reason
                <textarea
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Required when rejecting an application"
                />
              </label>
              <div className="button-row">
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => decide("approve")}
                >
                  Approve Seller
                </button>
                <button
                  className="button outline"
                  disabled={busy || !reason.trim()}
                  onClick={() => decide("reject")}
                >
                  Reject application
                </button>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
function PostAudit() {
  const [id, setID] = useState("");
  const [query, setQuery] = useState("");
  const r = useResource<{
    items: {
      field: string;
      tier: number;
      actor_kind: string;
      version: number;
      created_at: string;
      old_value: unknown;
      new_value: unknown;
      is_material: boolean;
      actor_id: string | null;
    }[];
  }>(query ? "/admin/posts/" + query + "/edit-logs" : null);
  return (
    <>
      <PageTitle
        title="Posts & audit trail"
        description="Review recorded post changes."
      />
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(id);
        }}
      >
        <label>
          Post ID
          <input
            required
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            value={id}
            onChange={(e) => setID(e.target.value)}
          />
        </label>
        <button className="button">View audit</button>
      </form>
      {query &&
        (r.loading ? (
          <p role="status">Loading audit…</p>
        ) : r.error ? (
          <p role="alert">{r.error}</p>
        ) : (
          <section className="panel">
            {r.data?.items.map((a, i) => (
              <p key={i}>
                Version {a.version} · {a.field} · Tier {a.tier} · {a.actor_kind}{" "}
                ·{" "}
                {new Date(a.created_at).toLocaleString("en-GB", {
                  timeZone: "Asia/Dhaka",
                })}
                <span className="muted">
                  {a.is_material ? " Material edit" : ""} · Actor:{" "}
                  {a.actor_id || "System"}
                  <br />
                  Before: {JSON.stringify(a.old_value)}
                  <br />
                  After: {JSON.stringify(a.new_value)}
                </span>
              </p>
            ))}
            {!r.data?.items.length && <p>No audit entries found.</p>}
          </section>
        ))}
    </>
  );
}
