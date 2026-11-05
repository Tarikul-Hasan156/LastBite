"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { marketRequest, useResource, dhakaDate } from "@/lib/market";
import { Modal, PageTitle } from "./ui";
import { ModerationHistory } from "./moderation";

type Review = {
  id: string;
  claim_id?: string;
  seller_id?: string;
  rating: number;
  body: string;
  status?: string;
  created_at: string;
};
export function PublicReviews({ sellerID }: { sellerID: string }) {
  const [page, setPage] = useState(1);
  const r = useResource<{
    items: Review[];
    total: number;
    average: string | null;
  }>(`/sellers/${sellerID}/reviews?page=${page}&limit=10`);
  return (
    <section className="panel" aria-label="Seller reviews">
      <h2>Customer reviews</h2>
      {r.loading ? (
        <p role="status">Loading reviews…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          <p>
            {r.data?.average
              ? `${r.data.average} / 5 · ${r.data.total} reviews`
              : "No public reviews yet."}
          </p>
          {r.data?.items.map((v) => (
            <article key={v.id}>
              <strong>{v.rating} / 5 stars</strong>
              <p className="review-body">{v.body}</p>
              <small>{dhakaDate(v.created_at)}</small>
            </article>
          ))}
          <button
            className="button outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous reviews
          </button>{" "}
          <button
            className="button outline"
            disabled={page * 10 >= (r.data?.total || 0)}
            onClick={() => setPage(page + 1)}
          >
            Next reviews
          </button>
        </>
      )}
    </section>
  );
}
export function ReportAction({
  targetID,
  targetType,
  ownerID,
}: {
  targetID: string;
  targetType: "post" | "user";
  ownerID: string;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  if (user?.role === "admin" || String(user?.id) === ownerID) return null;
  const label = targetType === "post" ? "Report food post" : "Report Seller";
  return (
    <>
      <button
        className="text-button"
        onClick={() => {
          setOpen(true);
          setError("");
          setSuccess("");
        }}
      >
        {label}
      </button>
      {open && (
        <Modal
          title={label}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          {!user ? (
            <p>
              <Link href="/login">Sign in</Link> with a verified account to
              submit a report.
            </p>
          ) : success ? (
            <p role="status">{success}</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                try {
                  await marketRequest("/reports", {
                    target_type: targetType,
                    target_id: targetID,
                    reason,
                  });
                  setSuccess(
                    "Your report has been submitted and will be reviewed by our team.",
                  );
                } catch (e) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Unable to submit your report.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p>
                Your identity is private and is only available to authorized
                Admin investigators. Reporting does not automatically penalize
                anyone.
              </p>
              <label>
                Report reason
                <textarea
                  required
                  maxLength={100}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <button className="button" disabled={busy || !reason.trim()}>
                {busy ? "Submitting…" : "Submit report"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
export function AdminReviews() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Review | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const r = useResource<{ items: Review[]; total: number }>(
    `/admin/reviews?status=${status}&page=${page}&limit=20`,
  );
  return (
    <>
      <PageTitle title="Review moderation" description="" />
      <label>
        Review visibility
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All reviews</option>
          <option value="visible">Visible</option>
          <option value="hidden">Hidden</option>
        </select>
      </label>
      {r.loading ? (
        <p role="status">Loading reviews…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          {!r.data?.items.length && <p>No reviews found.</p>}
          {r.data?.items.map((v) => (
            <article className="panel" key={v.id}>
              <strong>
                {v.rating} / 5 stars · {v.status}
              </strong>
              <p>
                Seller #{v.seller_id} · Claim #{v.claim_id}
              </p>
              <p className="review-body">{v.body}</p>
              <button
                className="button outline"
                onClick={() => {
                  setSelected(v);
                  setReason("");
                  setError("");
                  setSuccess("");
                }}
              >
                Inspect review
              </button>
            </article>
          ))}
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button
            disabled={page * 20 >= (r.data?.total || 0)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </>
      )}
      {selected && (
        <Modal
          title="Review details"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <p>
            {selected.rating} / 5 stars · {selected.status}
          </p>
          <p className="review-body">{selected.body}</p>
          {success && <p role="status">{success}</p>}
          {selected.status === "visible" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                try {
                  await marketRequest(`/admin/reviews/${selected.id}/hide`, {
                    reason,
                  });
                  setSelected({ ...selected, status: "hidden" });
                  setSuccess(
                    "Review hidden. Public ratings have been updated.",
                  );
                  r.reload();
                } catch (e) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Unable to hide this review.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Moderation reason
                <textarea
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="button" disabled={busy || !reason.trim()}>
                Hide review
              </button>
            </form>
          )}
          <ModerationHistory
            key={selected.status}
            entity="reviews"
            id={selected.id}
          />
        </Modal>
      )}
    </>
  );
}
