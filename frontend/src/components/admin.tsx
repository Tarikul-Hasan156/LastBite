"use client";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import { AdminOverview } from "./admin-workspace";
import { AdminReviews } from "./public-reviews";
import Link from "next/link";
import {
  AdminPostPicker,
  ReadableValue,
} from "./admin-history";
import { HistoryCenter } from "./history-center";
import { KYCPreview } from "./kyc-preview";
import { ModerationHistory, AdminUsers, AdminReports } from "./moderation";
import { useState } from "react";
import { Application, marketRequest, useResource } from "@/lib/market";
import { PageTitle, Modal, Empty } from "./ui";
export default function Admin({ section }: { section?: string }) {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Application | null>(null);
  const [documentID, setDocumentID] = useState("");
  const [confirmation, setConfirmation] = useState<"approve" | "reject" | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [queueError, setQueueError] = useState("");
  const relevant = !section || section === "verification";
  const r = useResource<{ items: Application[]; total: number }>(
    relevant ? "/admin/sellers?status=" + status + "&page=" + page : null,
  );
  async function decide(action: "approve" | "reject") {
    if (!selected) return;
    if (action === "reject" && !reason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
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
  if (!section) return <AdminOverview />;
  if (section === "history") return <HistoryCenter />;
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
      {queueError && (
        <p className="form-error" role="alert">
          {queueError}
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
                  setSuccess("");
                  setQueueError("");
                  try {
                    const detail = await marketRequest<{
                      application: Application;
                    }>("/admin/sellers/" + a.user_id);
                    setDocumentID("");
                    setConfirmation(null);
                    setSelected(detail.application);
                  } catch (e) {
                    setQueueError(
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
          title="Review Seller application"
          className="kyc-review-modal"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <div className="kyc-review-body aj-kyc-review">
            <section aria-labelledby="kyc-seller-info">
              <h3 id="kyc-seller-info">Seller information</h3>
              <p>Seller application #{selected.user_id}</p>
              <dl className="kyc-info">
                <div>
                  <dt>Shop name</dt>
                  <dd>{selected.shop_name}</dd>
                </div>
                <div>
                  <dt>Seller name</dt>
                  <dd>{selected.name}</dd>
                </div>
                <div>
                  <dt>Registered email</dt>
                  <dd>{selected.email}</dd>
                </div>
                <div>
                  <dt>Shop location</dt>
                  <dd>
                    {[selected.address, selected.area, selected.city]
                      .filter(Boolean)
                      .join(", ")}
                  </dd>
                </div>
                <div>
                  <dt>Verification status</dt>
                  <dd>
                    <span className="badge">
                      {selected.verification_status}
                    </span>
                  </dd>
                </div>
              </dl>
              {selected.rejection_reason && (
                <p>Rejection reason: {selected.rejection_reason}</p>
              )}
            </section>
            <section aria-labelledby="kyc-documents">
              <h3 id="kyc-documents">Private verification documents</h3>
              <p className="kyc-help">
                Confidential. Review only for Seller verification.
              </p>
              <div className="button-row">
                {selected.documents.length > 1 &&
                  selected.documents.map((d) => (
                    <button
                      key={d.id}
                      className="button outline small"
                      aria-pressed={
                        (documentID || selected.documents[0]?.id) === d.id
                      }
                      onClick={() => setDocumentID(d.id)}
                    >
                      Review {d.document_type.replaceAll("_", " ")} -{" "}
                      {(
                        {
                          "application/pdf": "PDF",
                          "image/jpeg": "JPEG",
                          "image/png": "PNG",
                        } as Record<string, string>
                      )[d.mime_type] || "Unsupported format"}
                    </button>
                  ))}
              </div>
              {selected.documents.length ? (
                <KYCPreview
                  key={documentID || selected.documents[0]?.id}
                  document={
                    selected.documents.find((d) => d.id === documentID) ||
                    selected.documents[0]
                  }
                />
              ) : (
                <p>No verification documents are available.</p>
              )}
            </section>
            {selected.verification_status === "pending" && (
              <section aria-labelledby="kyc-decision">
                <h3 id="kyc-decision">Moderation & Action</h3>
                <p>
                  Application status:{" "}
                  <span className="badge">{selected.verification_status}</span>
                </p>
                <label className="field">
                  Rejection reason
                  <textarea
                    maxLength={500}
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setConfirmation(null);
                    }}
                    placeholder="Required when rejecting an application"
                    disabled={busy}
                  />
                </label>
                {selected.verification_status === "pending" && (
                  <div className="kyc-review-actions">
                    {confirmation ? (
                      <div role="group" aria-label="Confirm review decision">
                        <p>
                          {confirmation === "approve"
                            ? "Approve this Seller application?"
                            : "Reject this application with the stated reason?"}
                        </p>
                        <div className="button-row">
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => decide(confirmation)}
                          >
                            {busy
                              ? "Saving..."
                              : confirmation === "approve"
                                ? "Confirm approval"
                                : "Confirm rejection"}
                          </button>
                          <button
                            className="button outline"
                            disabled={busy}
                            onClick={() => setConfirmation(null)}
                          >
                            Cancel decision
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="button-row">
                        <button
                          className="button"
                          disabled={busy}
                          onClick={() => setConfirmation("approve")}
                        >
                          Approve Seller
                        </button>
                        <button
                          className="button outline"
                          disabled={busy || !reason.trim()}
                          onClick={() => setConfirmation("reject")}
                        >
                          Reject application
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <ModerationHistory entity="users" id={selected.user_id} />
              </section>
            )}
            {selected.verification_status !== "pending" && (
              <section>
                <h3>Moderation & Action</h3>
                <p>Application status: {selected.verification_status}</p>
                <ModerationHistory entity="users" id={selected.user_id} />
              </section>
            )}
          </div>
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
  const detail = useResource<{ post: import("@/lib/market").FoodPost }>(
    query ? "/admin/posts/" + query : null,
  );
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
    <div className="aj-post-audit">
      <PageTitle
        title="Posts & audit trail"
        description="Review recorded post changes."
      />
      <AdminPostPicker
        onSelect={(value) => {
          setID(value);
          setQuery(value);
        }}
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
          <div className="aj-audit-split">
            <section className="panel aj-timeline">
              <h2>Audit Trail</h2>
              {r.data?.items.map((a, i) => (
                <article className="aj-audit-entry" key={i}>
                  Version {a.version} · {a.field} · Tier {a.tier} ·{" "}
                  {a.actor_kind} ·{" "}
                  {new Date(a.created_at).toLocaleString("en-GB", {
                    timeZone: "Asia/Dhaka",
                    hour12: true,
                  })}
                  <span className="muted">
                    {a.is_material ? " Material edit" : ""} · Actor:{" "}
                    {a.actor_id || "System"}
                    <br />
                    <span className="aj-before">
                      Before: <ReadableValue value={a.old_value} />
                    </span>
                    <span className="aj-after">
                      After: <ReadableValue value={a.new_value} />
                    </span>
                  </span>
                </article>
              ))}
              {!r.data?.items.length && <p>No audit entries found.</p>}
            </section>
            <aside className="panel aj-post-preview">
              <h2>Post Preview</h2>
              {detail.loading ? (
                <p role="status">Loading current post…</p>
              ) : detail.error ? (
                <p role="alert">{detail.error}</p>
              ) : detail.data ? (
                <>
                  {detail.data.post.images?.[0] && (
                    <img
                      className="aj-preview-image"
                      src={detail.data.post.images[0].thumbnail_url}
                      alt={detail.data.post.title}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <h3>{detail.data.post.title}</h3>
                  <RecordReference value={detail.data.post.reference} label="Food reference"/>
                  <p>{detail.data.post.shop_name}</p>
                  <span className="badge">{detail.data.post.status}</span>
                  <p>
                    {detail.data.post.post_type === "free"
                      ? "Free"
                      : "৳ " + detail.data.post.unit_price}
                  </p>
                  <p>{detail.data.post.remaining_quantity} portions left</p>
                  <p>
                    {detail.data.post.city} · {detail.data.post.area}
                  </p>
                  <ModerationHistory entity="posts" id={query} />
                </>
              ) : null}
            </aside>
          </div>
        ))}
    </div>
  );
}
