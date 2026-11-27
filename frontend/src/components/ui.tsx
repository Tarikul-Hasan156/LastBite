"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useId, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Heart,
  Leaf,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";
import { type FoodPost, pickupWindowLabel } from "@/lib/market";
import { Store, Package, UtensilsCrossed } from "lucide-react";
import { type Food } from "@/lib/data";
import { useDemo, money, pickup, remaining } from "@/lib/demo";
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="LastBite home">
      <img src="/logo.svg" width="39" height="39" alt="" />
      <span>
        LastBite<span className="logo-dot">.</span>
        <small className="logo-slogan">A Little Less Waste.</small>
      </span>
    </Link>
  );
}
export function Badge() {
  return (
    <span className="verified" title="Verified seller">
      <ShieldCheck size={14} />
    </span>
  );
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-art">
        <ShoppingBag size={48} strokeWidth={1.3} />
        <Leaf size={24} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function PageTitle({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
export function Modal({
  className = "",
  trapFocus = false,
  title,
  onClose,
  children,
}: {
  className?: string;
  trapFocus?: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleID = useId();
  useEffect(() => {
    const d = ref.current;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    d?.showModal();
    return () => {
      d?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal " + className}
      aria-labelledby={titleID}
      onKeyDown={(event) => {
        if (!trapFocus || event.key !== "Tab") return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
          ),
        ).filter((el) => el.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (
          (!event.shiftKey && document.activeElement === last) ||
          (event.shiftKey && document.activeElement === first)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleID}>{title}</h2>
        <button
          className="icon-btn"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function FoodCard({
  food,
  post,
  availability,
}: {
  food: Food;
  post?: FoodPost;
  availability?: string;
}) {
  const { state, update } = useDemo();
  const saved = state.saved.includes(food.id);
  const count = food.real ? food.quantity : remaining(food, state.claims);
  const toggleSave = () =>
    update((s) => ({
      ...s,
      saved: saved
        ? s.saved.filter((id) => id !== food.id)
        : [...s.saved, food.id],
    }));
  if (post) {
    const image = post.images[0]?.thumbnail_url || post.images[0]?.url;
    return (
      <article
        className={
          "food-card pk-card " +
          (availability &&
          ["Sold out", "Pickup ended", "No longer available"].includes(
            availability,
          )
            ? "pk-ended"
            : "")
        }
      >
        <div className="food-photo">
          <Link href={"/food/" + post.id} aria-label={post.title}>
            {image ? (
              <img
                src={image}
                alt={post.title}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="pk-no-photo">
                <UtensilsCrossed />
                <small>No photo provided</small>
              </span>
            )}
          </Link>
          <span className="food-tag">
            {post.post_type === "free" ? "Free to take" : "For sale"}
          </span>
          <button
            className={"save-btn " + (saved ? "saved" : "")}
            onClick={toggleSave}
            aria-label={(saved ? "Unsave " : "Save ") + post.title}
            aria-pressed={saved}
          >
            <Heart size={18} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="card-info">
          <div className="shop-line">
            <Store size={14} />
            <Link href={"/shops/seller/" + post.seller_id}>
              {post.shop_name}
            </Link>
            {post.seller_verified === true && <Badge />}
          </div>
          <Link className="food-name" href={"/food/" + post.id}>
            {post.title}
          </Link>
          <p className="pk-card-description">{post.description}</p>
          <div className="pk-card-meta">
            <span>
              <Package size={14} />
              {post.remaining_quantity} portions
            </span>
            <strong>
              {post.post_type === "free" ? "Free" : money(post.unit_price)}
            </strong>
          </div>
          <p className="pickup-line">
            <Clock size={14} />
            {pickupWindowLabel(post.pickup_start, post.pickup_end)}
          </p>
          <div className="card-bottom">
            <span>
              <MapPin size={14} />
              {[post.area, post.city].filter(Boolean).join(", ")}
            </span>
            <Link
              href={"/food/" + post.id}
              className="pk-card-open"
              aria-label={"View " + post.title}
            >
              <ArrowUpRight size={16} />
            </Link>
          </div>
          {availability && (
            <span className="badge pk-availability">{availability}</span>
          )}
        </div>
      </article>
    );
  }
  return (
    <article className="food-card">
      <div className="food-photo">
        <Link href={"/food/" + food.id}>
          <img
            src={
              food.image.startsWith("data:") || food.image.startsWith("/api/")
                ? food.image
                : "/food/" + food.image + ".jpg"
            }
            alt={food.name}
            loading="lazy"
          />
        </Link>
        <span className={"food-tag " + (!food.price ? "free-tag" : "")}>
          {!food.price ? (
            <>
              <Heart size={13} />
              Free to take
            </>
          ) : (
            <>
              {food.original > food.price
                ? `${Math.round((1 - food.price / food.original) * 100)}% less`
                : "For sale"}
            </>
          )}
        </span>
        <button
          className={"save-btn " + (saved ? "saved" : "")}
          onClick={toggleSave}
          aria-label={(saved ? "Unsave " : "Save ") + food.name}
        >
          <Heart size={18} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-info">
        {food.edited && <span className="badge">Edited</span>}
        <div className="shop-line">
          {food.shop}
          <Badge />
          <span>
            <Star size={12} fill="currentColor" />
            {food.rating}
          </span>
        </div>
        <Link href={"/food/" + food.id} className="food-name">
          {food.name}
        </Link>
        <div className="pickup-line">
          <Clock size={14} />
          {food.real ? food.pickupDate : "Today"}, {pickup(food)}
          <span className={count < 4 ? "low-stock" : ""}>
            {count ? `${count} left` : "All gone"}
          </span>
        </div>
        <div className="card-bottom">
          <span>
            <MapPin size={13} />
            {food.area}
          </span>
          <div>
            {food.original > food.price && <del>৳{food.original}</del>}
            <strong className={!food.price ? "free-text" : ""}>
              {money(food.price)}
            </strong>
            <span className="per"> / pack</span>
          </div>
        </div>
      </div>
    </article>
  );
}
export function HowItWorks({ terms = false }: { terms?: boolean }) {
  return (
    <div className="info-page">
      <PageTitle
        title={
          terms ? "A few things to know." : "Good food. Three simple steps."
        }
        description={
          terms
            ? "LastBite is under active development."
            : "A little less waste starts with a neighborhood find."
        }
      />
      {terms ? (
        <section className="panel">
          <h2>About LastBite</h2>
          <p>
            Accounts and Seller applications are stored securely on the server.
            Reserve food online and collect it from the shop during the pickup
            window. Pay at pickup; no online payment is collected. Seller
            verification documents are private. Review your information before
            submitting.
          </p>
          <h2>Food & pickup</h2>
          <p>
            Food information is declared by the seller. Check ingredients,
            allergens and pickup times before reserving. Pay directly to the
            shop at pickup. Visual freshness estimates, when available in a
            future release, will not guarantee food safety.
          </p>
          <h2>Your data</h2>
          <p>
            Contact LastBite for account and data requests. Production terms and
            a privacy policy will be finalized before launch.
          </p>
        </section>
      ) : (
        <>
          <div className="how-grid">
            {[
              [
                "01",
                "Find a little good.",
                "Discover surplus food from verified shops. Find something delicious for less, or take a free pack.",
              ],
              [
                "02",
                "Make it yours.",
                "Choose your packs and reserve. Your pickup ticket has everything you need. No online payment.",
              ],
              [
                "03",
                "Pick up. Enjoy.",
                "Visit during your pickup window. Show your code, pay the shop if needed, and take your food home.",
              ],
            ].map(([n, title, text]) => (
              <section className="panel" key={n}>
                <span className="step-number">{n}</span>
                <h2>{title}</h2>
                <p>{text}</p>
              </section>
            ))}
          </div>
          <Link href="/" className="button">
            Find your next meal <ArrowRight size={17} />
          </Link>
        </>
      )}
    </div>
  );
}
export function BusinessStrip() {
  return (
    <section className="business-strip">
      <div className="business-icon">
        <ShoppingBag size={34} strokeWidth={1.4} />
      </div>
      <div>
        <div className="eyebrow">A GOOD THING FOR YOUR BUSINESS, TOO</div>
        <h2>Less surplus. More possibility.</h2>
        <p>Turn your extra food into someone’s next favorite find.</p>
      </div>
      <Link href="/register?role=seller" className="button outline">
        Join as a seller <ArrowUpRight size={17} />
      </Link>
    </section>
  );
}
