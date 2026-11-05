"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { useResource, FoodPost, dhakaDate, dhakaTime } from "@/lib/market";
import { PageTitle, Empty } from "./ui";
import { PublicReviews, ReportAction } from "./public-reviews";
import { ReserveFood } from "./reservations";
export default function FoodDetails({ id }: { id: string }) {
  const r = useResource<{ post: FoodPost }>("/posts/" + encodeURIComponent(id));
  const [index, setIndex] = useState(0);
  if (r.loading && !r.data) return <p role="status">Loading food…</p>;
  if (r.error || !r.data)
    return (
      <Empty
        title="Food unavailable"
        description={r.error || "This post could not be found."}
      >
        <Link className="button" href="/">
          Discover food
        </Link>
      </Empty>
    );
  const p = r.data.post;
  const available =
    p.status === "live" &&
    p.remaining_quantity > 0 &&
    new Date(p.pickup_end || 0) > new Date();
  return (
    <>
      <Link href="/" className="back-link">
        ← Discover food
      </Link>
      <PageTitle description="" title={p.title} />
      <div className="editor-layout">
        <section className="panel">
          <img
            className="post-detail-photo"
            src={p.images[index]?.url}
            alt={p.title}
          />
          <div className="uploaded-images">
            {p.images.map((i, n) => (
              <button
                key={i.id}
                className="icon-btn"
                aria-label={"View image " + (n + 1)}
                onClick={() => setIndex(n)}
              >
                <img src={i.thumbnail_url} alt="" width="80" height="80" />
              </button>
            ))}
          </div>
          <h2>{p.shop_name}</h2>
          <ReportAction
            targetType="post"
            targetID={p.id}
            ownerID={p.seller_id}
          />
          <ReportAction
            targetType="user"
            targetID={p.seller_id}
            ownerID={p.seller_id}
          />
          <PublicReviews sellerID={p.seller_id} />
          <p>{p.description}</p>
          {p.material_edited_at && <span className="badge">Edited</span>}
          <h3>Seller-declared food information</h3>
          <dl>
            <dt>Category</dt>
            <dd>{p.category.replaceAll("_", " ")}</dd>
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
            <dt>Ingredients</dt>
            <dd>{p.ingredients || "Not specified"}</dd>
            <dt>Allergens</dt>
            <dd>
              <strong>
                {p.allergens.length ? p.allergens.join(", ") : "None declared"}
              </strong>
            </dd>
          </dl>
          {p.warnings.map((w) => (
            <p className="notice" key={w}>
              {w}
            </p>
          ))}
          <p className="muted">
            Food information is provided by the Seller and does not establish
            food safety.
          </p>
        </section>
        <aside className="panel">
          <h2>
            {p.post_type === "free" ? "Free to take" : "৳" + p.unit_price}
          </h2>
          <p>
            {available
              ? p.remaining_quantity + " portions available"
              : p.status === "live"
                ? "Unavailable"
                : p.status.replaceAll("_", " ")}
          </p>
          <p>Up to {p.max_per_user} per person</p>
          <h3>Pickup</h3>
          <p>
            {dhakaDate(p.pickup_start)} · {dhakaTime(p.pickup_start)}–
            {dhakaTime(p.pickup_end)} (Dhaka)
          </p>
          <p>
            {p.pickup_address}, {p.area}, {p.city}
          </p>
          {available && <ReserveFood post={p} reload={r.reload} />}
        </aside>
      </div>
    </>
  );
}
