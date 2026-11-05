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
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleID = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleID}
      onCancel={onClose}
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
export function FoodCard({ food }: { food: Food }) {
  const { state, update } = useDemo();
  const saved = state.saved.includes(food.id);
  const count = food.real ? food.quantity : remaining(food, state.claims);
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
          onClick={() =>
            update((s) => ({
              ...s,
              saved: saved
                ? s.saved.filter((id) => id !== food.id)
                : [...s.saved, food.id],
            }))
          }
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
            Reservations and pickup collection are planned for a later phase; no
            online payment is collected. Seller verification documents are
            private. Review your information before submitting.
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
