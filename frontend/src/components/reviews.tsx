"use client";
import { useId, useState } from "react";
import { Star } from "lucide-react";
import { marketRequest, useResource } from "@/lib/market";
type Review = {
  id: string;
  claim_id: string;
  rating: number;
  body: string;
  created_at: string;
};
export function ClaimReview({ claimID }: { claimID: string }) {
  const r = useResource<{ review: Review | null; eligible: boolean }>(
    "/consumer/claims/" + claimID + "/review",
  );
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const group = useId();
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = await marketRequest<{ review: Review }>(
        "/consumer/claims/" + claimID + "/review",
        { rating, body },
      );
      r.setData({ review: result.review, eligible: false });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to submit your review.",
      );
      r.reload();
    } finally {
      setBusy(false);
    }
  }
  if (r.loading && !r.data) return <p role="status">Loading review…</p>;
  if (r.error)
    return (
      <p role="alert" className="form-error">
        {r.error}
      </p>
    );
  if (r.data?.review) {
    const review = r.data.review;
    return (
      <section className="panel claim-review">
        <h2>Your review</h2>
        <p role="status">Thank you. Your rating has been submitted.</p>
        <p aria-label={review.rating + " out of 5 stars"}>
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              size={20}
              aria-hidden="true"
              fill={i < review.rating ? "currentColor" : "none"}
            />
          ))}
        </p>
        {review.body && <p className="review-body">{review.body}</p>}
      </section>
    );
  }
  if (!r.data?.eligible) return null;
  return (
    <section className="panel claim-review">
      <h2>Rate your collected order</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset>
          <legend>Your rating</legend>
          <div className="star-options">
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className={"rating-star " + (n <= rating ? "selected" : "")}
              >
                <input
                  type="radio"
                  name={group}
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  required
                  disabled={busy}
                  aria-label={n + (n === 1 ? " star" : " stars")}
                />
                <Star
                  aria-hidden="true"
                  size={28}
                  fill={n <= rating ? "currentColor" : "none"}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Written review (optional)
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={10000}
            disabled={busy}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={busy || rating < 1}>
          {busy ? "Submitting…" : "Submit review"}
        </button>
      </form>
    </section>
  );
}
