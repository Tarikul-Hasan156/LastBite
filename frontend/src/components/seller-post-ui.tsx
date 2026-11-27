"use client";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CalendarDays,
  Package,
  Store,
  Leaf,
  FileText,
  MapPin,
  Thermometer,
  Clock,
  ShieldCheck,
  Eye,
  ArrowLeft,
  Pencil,
} from "lucide-react";
import {
  marketRequest,
  pickupWindowLabel,
  type FoodPost,
  type SellerProfile,
} from "@/lib/market";
export function usePostClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export const postStatus = (status: string) =>
  ({
    draft: "Draft",
    live: "Live",
    sold_out: "Sold-out",
    hidden: "Hidden",
    closed: "Closed / Expired",
    cancelled: "Cancelled",
  })[status] || status;
export function PostBadge({ status }: { status: string }) {
  return (
    <span className={"sg-status sg-status-" + status}>
      {status === "live" && <span aria-hidden="true">● </span>}
      {postStatus(status)}
    </span>
  );
}
export function FoodDeclaration({ post }: { post: FoodPost }) {
  const values = [
    ["Category", post.category.replaceAll("_", " "), Store],
    ["Storage", post.storage_type.replaceAll("_", " "), Thermometer],
    ["Consume within", `${post.consume_within_hours} hours`, Clock],
    ["Ingredients", post.ingredients || "Not declared", Leaf],
    ["Allergens", post.allergens.join(", ") || "Not declared", ShieldCheck],
    [
      "Prepared at",
      post.cooked_at
        ? new Date(post.cooked_at).toLocaleString("en-GB", {
            timeZone: "Asia/Dhaka",
            hour12: true,
          }) + " (Dhaka)"
        : "Not applicable",
      CalendarDays,
    ],
  ] as const;
  return (
    <section className="sg-declarations">
      <h3>
        <FileText size={19} /> Seller-declared food information
      </h3>
      <div>
        {values.map(([label, value, Icon]) => (
          <article key={label}>
            <Icon size={22} />
            <span>
              <strong>{label}</strong>
              <span>{value}</span>
            </span>
          </article>
        ))}
      </div>
      {post.description && (
        <div className="sg-declared-description">
          <strong>Seller-declared food details</strong>
          <p>{post.description}</p>
        </div>
      )}
      {post.consume_by && (
        <p>
          Declared deadline:{" "}
          {new Date(post.consume_by).toLocaleString("en-GB", {
            timeZone: "Asia/Dhaka",
            hour12: true,
          })}{" "}
          (Dhaka)
        </p>
      )}
      <p className="fine-print">
        Food information is provided by the Seller and does not establish food
        safety.
      </p>
      {post.warnings.map((w) => (
        <p className="notice" key={w}>
          {w}
        </p>
      ))}
    </section>
  );
}
export function PostPreview({
  post,
  profile,
  review = false,
}: {
  post: FoodPost;
  profile: SellerProfile;
  review?: boolean;
}) {
  return (
    <aside className="sg-preview panel">
      <h2>
        <Eye size={23} />
        {review ? "Review Summary" : "Public Preview"}
      </h2>
      <p className="muted">
        {review
          ? "Review your post details before publishing."
          : "Draft preview — visible only to you."}
      </p>
      <div className="sg-preview-food">
        {post.images[0] ? (
          <img
            src={post.images[0].thumbnail_url}
            alt={post.title || "Food draft"}
          />
        ) : (
          <div className="sg-placeholder">
            <Package />
          </div>
        )}
        <div>
          <PostBadge status={post.status} />
          <h3>{post.title || "Your food title"}</h3>
          <p>{profile.shop_name}</p>
          <p>
            <Package size={17} /> {post.total_quantity} portions · Up to{" "}
            {post.max_per_user} per person
          </p>
          <strong className="sg-price">
            {post.post_type === "free"
              ? "Free"
              : "BDT " + (post.unit_price || "0.00") + " per portion"}
          </strong>
        </div>
      </div>
      {!review && (
        <div className="sg-preview-cover">
          {post.images[0] && (
            <img src={post.images[0].url} alt="Draft cover preview" />
          )}
          <h3>{post.title || "Your food title"}</h3>
          <span className="sg-type">
            {post.post_type === "free" ? "Free to take" : "Sell"}
          </span>
          <p>{post.description}</p>
        </div>
      )}
      <FoodDeclaration post={post} />
      {review && (
        <section className="sg-pickup-summary">
          <h3>
            <MapPin size={19} /> Pickup Details
          </h3>
          <p>
            <CalendarDays size={20} />
            {pickupWindowLabel(post.pickup_start, post.pickup_end)}
          </p>
          <p>
            <MapPin size={20} />
            {post.pickup_address}, {post.area}, {post.city}
          </p>
        </section>
      )}
    </aside>
  );
}
export function PublishedPost({
  initial,
  profile,
  onEdit,
}: {
  initial: FoodPost;
  profile: SellerProfile;
  onEdit: () => void;
}) {
  const [post, setPost] = useState(initial),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void marketRequest<{ post: FoodPost }>("/seller/posts/" + initial.id)
        .then((v) => {
          if (active) {
            setPost(v.post);
            setError("");
          }
        })
        .catch(() => {
          if (active)
            setError(
              "Unable to refresh the current post status. Please retry before sharing.",
            );
        });
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [initial.id]);
  const now = usePostClock();
  const live =
    post.status === "live" &&
    !!post.pickup_end &&
    Date.parse(post.pickup_end) > now &&
    post.remaining_quantity > 0;
  return (
    <div className="sg-publication">
      <div className="sg-success-mark">
        <CheckCircle2 size={68} />
      </div>
      <h1>{live && !error ? "Your post is live" : "Your post status"}</h1>
      <p>
        {live && !error
          ? "Your food post has been published and is now visible to consumers on LastBite."
          : "Check the current listing status before sharing this post."}
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <article className="panel sg-published-card">
        {post.images[0] && <img src={post.images[0].url} alt={post.title} />}
        <div>
          <PostBadge status={post.status} />
          <h2>{post.title}</h2>
          <RecordReference value={post.reference} label="Food reference"/>
          <p>{post.description}</p>
          <h3>
            <Store size={20} /> {profile.shop_name}
          </h3>
          <p>
            {post.area}, {post.city}
          </p>
        </div>
        <div>
          <h3>Pickup time</h3>
          <p>{pickupWindowLabel(post.pickup_start, post.pickup_end)}</p>
          <h3>Portions available</h3>
          <p>{post.remaining_quantity} portions</p>
          <strong className="sg-price">
            {post.post_type === "free"
              ? "Free"
              : "BDT " + post.unit_price + " per portion"}
          </strong>
        </div>
      </article>
      <div className="button-row">
        {live && !error && (
          <Link className="button" href={"/food/" + post.id}>
            <Eye size={18} />
            View live post
          </Link>
        )}
        <button className="button outline" onClick={onEdit}>
          <Pencil size={18} />
          Edit post
        </button>
        <Link className="button outline" href="/seller/posts">
          <ArrowLeft size={18} />
          Back to My Posts
        </Link>
      </div>
      <section className="panel sg-next">
        <h2>Next steps</h2>
        <div>
          <article>
            <CheckCircle2 />
            <h3>Monitor reservations</h3>
            <p>Keep an eye on incoming reservations for this post.</p>
            <Link href="/seller/orders">View reservations</Link>
          </article>
          <article>
            <CheckCircle2 />
            <h3>Verify pickup at collection</h3>
            <p>Verify the customer’s pickup code or QR before handover.</p>
            <Link href="/seller/collect">Pickup & handover</Link>
          </article>
          <article>
            <CheckCircle2 />
            <h3>Confirm handover</h3>
            <p>Mark food as collected only after completing the handover.</p>
          </article>
        </div>
      </section>
    </div>
  );
}
