"use client";
import { useState } from "react";
import { marketRequest, useResource, dhakaDate, dhakaTime } from "@/lib/market";
import { PageTitle } from "./ui";
import { ModerationHistory } from "./moderation";
import { Star, MessageSquare } from "lucide-react";

type Review = {
  id: string;
  claim_id?: string;
  seller_id?: string;
  rating: number;
  body: string;
  status?: string;
  created_at: string;
};
export function PublicReviews({
  sellerID,
  compact = false,
}: {
  sellerID: string;
  compact?: boolean;
}) {
  const [page, setPage] = useState(1);
  const r = useResource<{
    items: Review[];
    total: number;
    average: string | null;
  }>(`/sellers/${sellerID}/reviews?page=${page}&limit=10`);
  return (
    <section
      className={"panel" + (compact ? " food-reviews-panel" : "")}
      aria-label="Seller reviews"
    >
      <h2>
        {compact && (
          <span className="food-section-icon">
            <Star aria-hidden="true" />
          </span>
        )}
        Customer reviews
      </h2>
      {r.loading ? (
        <p role="status">Loading reviews…</p>
      ) : r.error ? (
        <p role="alert">{r.error}</p>
      ) : (
        <>
          <div
            className={
              compact && !r.data?.total ? "food-reviews-empty" : undefined
            }
          >
            {compact && !r.data?.total && <MessageSquare aria-hidden="true" />}
            <p>
              {r.data?.average
                ? `${r.data.average} / 5 · ${r.data.total} reviews`
                : "No public reviews yet."}
            </p>
            {compact && !r.data?.total && (
              <small>
                Reviews appear here after customers collect and review their
                food.
              </small>
            )}
          </div>
          {r.data?.items.map((v) => (
            <article key={v.id}>
              <strong>{v.rating} / 5 stars</strong>
              <p className="review-body">{v.body}</p>
              <small>{dhakaDate(v.created_at)}</small>
            </article>
          ))}
          {(!compact || (r.data?.total || 0) > 10) && (
            <>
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
        </>
      )}
    </section>
  );
}
export { ReportAction } from "./report-action";
export function AdminReviews() {
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [rating, setRating] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Review | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const r = useResource<{ items: Review[]; total: number }>(
    `/admin/reviews?status=${status}&page=${page}&limit=20&search=${encodeURIComponent(search)}&rating=${rating}&sort=${sort}`,
  );
  return (
    <div className="aj-reviews">
      <PageTitle title="Review moderation" description="" />
      <div className="aj-filters">
        <label>
          Review visibility
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setSelected(null);
              setPage(1);
            }}
          >
            <option value="">All reviews</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>
        <label>
          Star rating
          <select
            value={rating}
            onChange={(e) => {
              setRating(e.target.value);
              setSelected(null);
              setPage(1);
            }}
          >
            <option value="">All ratings</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} stars
              </option>
            ))}
          </select>
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(draft.trim());
            setSelected(null);
            setPage(1);
          }}
        >
          <label>
            Search reviews
            <input
              maxLength={120}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Shop name or review text"
            />
          </label>
          <button className="button outline small">Search reviews</button>
        </form>
        <label>
          Sort by
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setSelected(null);
              setPage(1);
            }}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      <div className="aj-review-list">
        {r.loading ? (
          <p role="status">Loading reviews…</p>
        ) : r.error ? (
          <p role="alert">{r.error}</p>
        ) : (
          <>
            {!r.data?.items.length && <p>No reviews found.</p>}
            {r.data?.items.map((v) => (
              <article className="panel" key={v.id}>
                <strong className="aj-stars">
                  <span aria-label={`${v.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        size={17}
                        aria-hidden="true"
                        fill={n <= v.rating ? "currentColor" : "none"}
                      />
                    ))}
                  </span>{" "}
                  {v.rating} / 5 stars · {v.status}
                </strong>
                <p>
                  Seller #{v.seller_id} · Claim #{v.claim_id}
                </p>
                <p className="review-body">{v.body}</p>
                <small>
                  {dhakaDate(v.created_at)} · {dhakaTime(v.created_at)} (Dhaka)
                </small>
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
            <button
              className="button outline small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              className="button outline small"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </>
        )}
      </div>
      {selected && (
        <section className="panel aj-review-detail" aria-label="Review details">
          <div className="button-row">
            <h2>Review details</h2>
            <button
              className="button outline small"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Close details
            </button>
          </div>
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
        </section>
      )}
    </div>
  );
}
