"use client";
import { FreshCard } from "./visual-freshness";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, useEffect } from "react";
import {
  useResource,
  FoodPost,
  dhakaDate,
  dhakaTime,
  pickupWindowLabel,
} from "@/lib/market";
import { Empty, Badge } from "./ui";
import { PublicReviews, ReportAction } from "./public-reviews";
import { ReserveFood } from "./reservations";
import {
  Package,
  UserRound,
  CalendarDays,
  MapPin,
  FileText,
  Store,
  Thermometer,
  Clock,
  CookingPot,
  Leaf,
  TriangleAlert,
  Info,
} from "lucide-react";
export default function FoodDetails({ id }: { id: string }) {
  const r = useResource<{ post: FoodPost }>("/posts/" + encodeURIComponent(id));
  const [index, setIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [clock, setClock] = useState<number | null>(null);
  const declared = r.data?.post.consume_by;
  useEffect(() => {
    if (!declared) return;
    const deadline = Date.parse(declared);
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      const now = Date.now();
      setClock(now);
      const future = [deadline - 3600000, deadline].filter((t) => t > now);
      timer = setTimeout(
        tick,
        Math.max(1, Math.min(60000, ...future.map((t) => t - now))),
      );
    };
    timer = setTimeout(tick, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [declared]);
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
  const imageIndex = Math.min(index, Math.max(0, p.images.length - 1));
  const warnings =
    clock !== null && p.consume_by
      ? p.warnings.filter(
          (w) => !w.startsWith("The Seller-declared consume-within deadline"),
        )
      : [...p.warnings];
  if (clock !== null && p.consume_by) {
    const end = Date.parse(p.consume_by);
    if (clock >= end)
      warnings.push(
        "The Seller-declared consume-within deadline has passed. This listing is not a food safety assessment.",
      );
    else if (clock >= end - 3600000)
      warnings.push(
        "The Seller-declared consume-within deadline is within one hour. This does not verify food safety.",
      );
  }
  const available =
    p.status === "live" &&
    p.remaining_quantity > 0 &&
    new Date(p.pickup_end || 0) > new Date();
  return (
    <article className="food-reference" aria-label="Food details">
      <div className="food-reference-top">
        <section
          className="food-reference-gallery"
          aria-label="Food image gallery"
        >
          {p.images.length ? (
            <img
              className="food-reference-photo"
              src={p.images[imageIndex]?.url}
              alt={p.title}
              onTouchStart={(e) => setTouchStart(e.touches[0].clientX)}
              onTouchEnd={(e) => {
                if (touchStart !== null && p.images.length > 1) {
                  const delta = e.changedTouches[0].clientX - touchStart;
                  if (Math.abs(delta) > 40)
                    setIndex(
                      (i) =>
                        (i + (delta < 0 ? 1 : -1) + p.images.length) %
                        p.images.length,
                    );
                }
                setTouchStart(null);
              }}
            />
          ) : (
            <div className="food-reference-photo food-photo-placeholder">
              <Package aria-hidden="true" />
              <span>No food photo available</span>
            </div>
          )}
          <div className="food-reference-thumbnails">
            {p.images.map((image, n) => (
              <button
                key={image.id}
                className="food-thumbnail"
                aria-label={"View image " + (n + 1)}
                aria-pressed={imageIndex === n}
                onClick={() => setIndex(n)}
              >
                <img src={image.thumbnail_url || image.url} alt="" />
              </button>
            ))}
          </div>
          {p.images.length === 1 && (
            <small className="food-gallery-single" aria-live="polite">
              Image 1 of 1
            </small>
          )}
          {p.images.length > 1 && (
            <div className="food-gallery-controls">
              <button
                className="text-button"
                onClick={() =>
                  setIndex((imageIndex - 1 + p.images.length) % p.images.length)
                }
              >
                Previous image
              </button>
              <span aria-live="polite">
                Image {imageIndex + 1} of {p.images.length}
              </span>
              <button
                className="text-button"
                onClick={() => setIndex((imageIndex + 1) % p.images.length)}
              >
                Next image
              </button>
            </div>
          )}
        </section>
        <section className="food-reference-summary">
          <div className="food-shop">
            <Link href={"/shops/" + p.id}>{p.shop_name}</Link> <Badge />
          </div>
          <span className="food-offer">
            {p.post_type === "free" ? "Free to take" : "Pay at pickup"}
          </span>
          <h1>{p.title}</h1>
          <RecordReference value={p.reference} label="Food reference" />
          <div className="food-reference-stock">
            <span>
              <Package aria-hidden="true" size={18} />
              {available
                ? p.remaining_quantity + " portions available"
                : p.status === "live"
                  ? "Unavailable"
                  : p.status.replaceAll("_", " ")}
            </span>
            <span>
              <UserRound aria-hidden="true" size={18} />
              Up to {p.max_per_user} per person
            </span>
          </div>
          <p className="food-reference-price">
            {p.post_type === "free" ? "Free" : "৳" + p.unit_price}
          </p>
          {p.description && (
            <p className="food-reference-description">{p.description}</p>
          )}
          {p.material_edited_at && <span className="badge">Edited</span>}
        </section>
        <aside
          className="panel food-reference-booking"
          aria-label="Reserve this food"
        >
          <h2>Reserve this food</h2>
          {available ? (
            <ReserveFood post={p} reload={r.reload} />
          ) : (
            <p role="status">This food is currently unavailable.</p>
          )}
          <div className="food-pickup">
            <CalendarDays aria-hidden="true" />
            <div>
              <h3>Pickup</h3>
              <p>{pickupWindowLabel(p.pickup_start, p.pickup_end)}</p>
            </div>
          </div>
          <div className="food-pickup">
            <MapPin aria-hidden="true" />
            <div>
              <h3>Pickup location</h3>
              <p>
                {[p.pickup_address, p.area, p.city].filter(Boolean).join(", ")}
              </p>
            </div>
          </div>
        </aside>
      </div>
      {p.category === "fruit_vegetable" &&
        p.produce !== "unsupported" &&
        (p.freshness ? (
          <FreshCard post={p} result={p.freshness} />
        ) : (
          <p className="panel">No current freshness report available.</p>
        ))}
      <section
        className="panel food-reference-information"
        aria-labelledby="food-information-heading"
      >
        <h2 id="food-information-heading">
          <span className="food-section-icon">
            <FileText aria-hidden="true" />
          </span>
          Seller-declared food information
        </h2>
        <dl className="food-information-grid">
          {[
            {
              label: "Category",
              value: p.category.replaceAll("_", " "),
              Icon: Store,
            },
            {
              label: "Storage",
              value: p.storage_type.replaceAll("_", " "),
              Icon: Thermometer,
            },
            {
              label: "Consume within",
              value: p.consume_within_hours + " hours",
              Icon: Clock,
            },
            ...(p.consume_by
              ? [
                  {
                    label: "Seller-declared deadline",
                    value:
                      dhakaDate(p.consume_by) +
                      " · " +
                      dhakaTime(p.consume_by) +
                      " (Dhaka)",
                    Icon: CalendarDays,
                  },
                ]
              : []),
            {
              label: "Prepared at",
              value: p.cooked_at
                ? dhakaDate(p.cooked_at) +
                  " · " +
                  dhakaTime(p.cooked_at) +
                  " (Dhaka)"
                : "Not applicable",
              Icon: CookingPot,
            },
            {
              label: "Ingredients",
              value: p.ingredients || "Not specified",
              Icon: Leaf,
            },
            {
              label: "Allergens",
              value: p.allergens.length
                ? p.allergens.join(", ")
                : "None declared",
              Icon: TriangleAlert,
            },
          ].map(({ label, value, Icon }) => (
            <div className="food-information-item" key={label}>
              <Icon aria-hidden="true" />
              <div>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            </div>
          ))}
        </dl>
        {warnings.map((w) => (
          <p className="notice" key={w}>
            {w}
          </p>
        ))}
        <p className="food-information-disclaimer">
          <Info aria-hidden="true" size={16} />
          Food information is provided by the Seller and does not establish food
          safety.
        </p>
      </section>
      <div className="food-reference-reviews">
        <PublicReviews sellerID={p.seller_id} compact />
      </div>
      <div className="report-actions" aria-label="Report a concern">
        <ReportAction
          targetType="post"
          targetID={p.id}
          ownerID={p.seller_id}
          summary={{
            title: p.title,
            shopName: p.shop_name,
            image: p.images[0]?.url,
            verified: p.seller_verified,
            city: p.city,
            area: p.area,
            sellerID: p.seller_id,
            postID: p.id,
          }}
        />
        <ReportAction
          targetType="user"
          targetID={p.seller_id}
          ownerID={p.seller_id}
          summary={{
            title: p.shop_name,
            image: p.images[0]?.url,
            verified: p.seller_verified,
            city: p.city,
            area: p.area,
            sellerID: p.seller_id,
          }}
        />
      </div>
    </article>
  );
}
