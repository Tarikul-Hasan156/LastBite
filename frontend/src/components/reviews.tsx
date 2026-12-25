"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useId, useRef, useState } from "react";
import {
  Star,
  Sprout,
  Store,
  CalendarDays,
  CheckCircle2,
  ArrowLeft,
  ImageIcon,
} from "lucide-react";
import {
  marketRequest,
  useResource,
  pickupWindowLabel,
  dhakaDate,
} from "@/lib/market";
import type { Reservation } from "@/lib/claims";
import { Badge } from "./ui";
export type Review = {
  id: string;
  claim_id: string;
  rating: number;
  body: string;
  created_at: string;
  status?: string;
};
type OwnReview = { review: Review | null; eligible: boolean };
export function Stars({ rating }: { rating: number }) {
  return (
    <span className="rl-stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          fill={n <= rating ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}
export function ClaimReview({ claimID }: { claimID: string }) {
  const r = useResource<OwnReview>(`/consumer/claims/${claimID}/review`);
  if (r.loading) return <p role="status">Loading review…</p>;
  if (r.error)
    return (
      <p role="alert">
        {r.error}{" "}
        <button className="text-button" onClick={r.reload}>
          Retry review
        </button>
      </p>
    );
  if (!r.data?.review && !r.data?.eligible) return null;
  return (
    <section className="claim-review">
      <Link className="button outline" href={`/reviews/${claimID}`}>
        {r.data.review ? "View your review" : "Write a review"}
      </Link>
    </section>
  );
}
export function ReviewPage({ claimID }: { claimID: string }) {
  if (!/^[1-9]\d{0,19}$/.test(claimID || ""))
    return <p role="alert">Reservation unavailable.</p>;
  return <ReviewForm key={claimID} claimID={claimID} />;
}
function ReviewForm({ claimID }: { claimID: string }) {
  const claim = useResource<{
    claim: Reservation & { collected_at?: string | null };
  }>(`/consumer/claims/${claimID}`);
  const own = useResource<OwnReview>(`/consumer/claims/${claimID}/review`);
  const c = claim.data?.claim,
    p = c?.snapshot;
  const shop = useResource<{ shop: { verified: boolean } }>(
    c ? `/sellers/${c.seller_id}/shop` : null,
  );
  const [rating, setRating] = useState(0),
    [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false),
    group = useId();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || !Number.isInteger(rating) || rating < 1 || rating > 5)
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await marketRequest<{ review: Review }>(
        `/consumer/claims/${claimID}/review`,
        { rating, body },
      );
      if (!result.review?.id)
        throw new Error(
          "Unable to confirm the review. Check its status before trying again.",
        );
      own.setData({ review: result.review, eligible: false });
    } catch (e) {
      // A lost mutation response is reconciled with the existing owner-only endpoint, never a second POST.
      try {
        const result = await marketRequest<OwnReview>(
          `/consumer/claims/${claimID}/review`,
        );
        if (result.review) {
          own.setData(result);
          return;
        }
      } catch {}
      setError(
        e instanceof Error ? e.message : "Unable to submit your review.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (claim.loading || own.loading) return <p role="status">Loading review…</p>;
  if (claim.error || own.error)
    return (
      <section className="rl-page">
        <p role="alert">{claim.error || own.error}</p>
        <button
          className="button outline"
          onClick={() => {
            claim.reload();
            own.reload();
          }}
        >
          Retry review
        </button>
        <Link href="/history">Back to my reservations</Link>
      </section>
    );
  if (!c || !p) return <p role="alert">Reservation unavailable.</p>;
  const image = p.images?.[0]?.url;
  const summary = (
    <>
      <div className="rl-summary-image">
        {image ? (
          <img src={image} alt={p.title} referrerPolicy="no-referrer" />
        ) : (
          <ImageIcon aria-label="No photo provided" />
        )}
      </div>
      <h2>{p.title}</h2>
      {p.description && <p>{p.description}</p>}
      <strong className="rl-shop-name">
        <Store />
        {p.shop_name}
        {shop.data?.shop.verified === true && <Badge />}
      </strong>
    </>
  );
  const v = own.data?.review;
  if (v)
    return (
      <section className="rl-page rl-confirm claim-review">
        <div className="rl-success-art" aria-hidden="true">
          <CheckCircle2 />
          <Sprout />
        </div>
        <h1>Review submitted</h1>
        <p>
          Thank you for sharing your feedback! Your review has been submitted
          successfully.
        </p>
        <div className="rl-rating-summary">
          <strong>Your rating:</strong>
          <Stars rating={v.rating} />
          <span>{v.rating.toFixed(1)} out of 5</span>
        </div>
        <section className="rl-submitted-review">
          <h2>Your review</h2>
          <div className="rl-review-row">
            {image && (
              <img src={image} alt={p.title} referrerPolicy="no-referrer" />
            )}
            <div>
              <strong className="rl-shop-name">
                {p.shop_name}
                {shop.data?.shop.verified === true && <Badge />}
              </strong>
              <p>{p.title}</p>
              <Stars rating={v.rating} />
              {v.body ? (
                <blockquote className="review-body">{v.body}</blockquote>
              ) : (
                <p>Rating-only review. No written comment.</p>
              )}
              {v.status === "hidden" && (
                <p>This review is currently hidden from public ratings.</p>
              )}
            </div>
          </div>
        </section>
        <div className="button-row">
          <Link className="button" href="/history">
            <CalendarDays />
            Back to reservations
          </Link>
          <Link
            className="button outline"
            href={`/shops/seller/${c.seller_id}`}
          >
            <Store />
            View shop
          </Link>
        </div>
      </section>
    );
  return (
    <div className="rl-page">
      <Link className="rl-back" href="/history">
        <ArrowLeft />
        Back to my reservations
      </Link>
      <div className="rl-heading">
        <span>
          <Star />
        </span>
        <div>
          <h1>Write a Review</h1>
          <p>
            Tell others about your experience and help reduce food waste
            together.
          </p>
        </div>
        <Sprout aria-hidden="true" />
      </div>
      {!own.data?.eligible || c.status !== "collected" ? (
        <section className="rl-panel">
          <p role="alert">Only your collected reservations can be reviewed.</p>
        </section>
      ) : (
        <div className="rl-review-layout">
          <aside className="rl-panel rl-food-summary">
            {summary}
            <div className="rl-pickup">
              <CalendarDays />
              <div>
                <strong>Original pickup</strong>
                <p>{pickupWindowLabel(p.pickup_start, p.pickup_end)}</p>
              </div>
            </div>
            <div className="rl-collected">
              <CheckCircle2 />
              <div>
                <strong>Collected</strong>
                <p>
                  {c.collected_at
                    ? `You collected this food on ${dhakaDate(c.collected_at)}.`
                    : "Your reservation is marked as collected."}
                </p>
              </div>
            </div>
          </aside>
          <section className="rl-panel rl-review-form">
            <h2>Rate your experience</h2>
            <p>How was the food, pickup, and overall experience?</p>
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                <legend className="sr-only">Your rating</legend>
                <div className="rl-star-options">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className={n <= rating ? "selected" : ""}>
                      <input
                        type="radio"
                        name={group}
                        value={n}
                        checked={rating === n}
                        onChange={() => setRating(n)}
                        required
                        aria-label={`${n} out of 5 stars`}
                      />
                      <Star
                        aria-hidden="true"
                        fill={n <= rating ? "currentColor" : "none"}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                Share optional feedback
                <textarea
                  value={body}
                  maxLength={10000}
                  disabled={busy}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="e.g., How was the food quality, portion, and pickup experience?"
                />
              </label>
              <small className="rl-count">{body.length} / 10000</small>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="button-row">
                <button className="button" disabled={busy || rating < 1}>
                  {busy ? "Submitting…" : "Submit review"}
                </button>
                <Link
                  className="button outline"
                  href="/history"
                  aria-disabled={busy}
                  onClick={(e) => {
                    if (busy) e.preventDefault();
                  }}
                >
                  Cancel
                </Link>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
