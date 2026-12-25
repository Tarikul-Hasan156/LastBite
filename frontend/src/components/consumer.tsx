"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Heart,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  Star,
  Store,
  Ticket as TicketIcon,
  ChevronRight,
  Flame,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useDemo, money, pickup, remaining } from "@/lib/demo";
import { type Claim } from "@/lib/data";
import { Badge, Empty, Modal, Logo, PageTitle } from "./ui";
export function FoodDetails({ id }: { id: string }) {
  const { state, update, ready, notify } = useDemo();
  const router = useRouter();
  const food = state.foods.find((f) => f.id === id);
  const [reserve, setReserve] = useState(false);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [report, setReport] = useState(false);
  if (!food)
    return (
      <Empty
        title="This find is no longer here"
        description="There’s more good food waiting nearby."
      >
        <Link className="button" href="/">
          Discover food
        </Link>
      </Empty>
    );
  const count = remaining(food, state.claims);
  const image = food.image.startsWith("data:")
    ? food.image
    : "/food/" + food.image + ".jpg";
  function claimFood() {
    if (!food) return;
    if (!state.user) {
      router.push("/login?next=" + encodeURIComponent("/food/" + food.id));
      return;
    }
    if (state.user.role !== "consumer") {
      setError("Use a consumer demo account to reserve food.");
      return;
    }
    if (state.claims.filter((c) => c.status === "reserved").length >= 3) {
      setError(
        "You can have up to 3 active reservations. Collect or cancel an order first.",
      );
      return;
    }
    const already = state.claims
      .filter((c) => c.food.id === id && c.status !== "cancelled")
      .reduce((s, c) => s + c.quantity, 0);
    if (already + qty > food.limit || qty > count) {
      setError(
        "That quantity exceeds the available stock or your per-person limit.",
      );
      return;
    }
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    const c: Claim = {
      id: crypto.randomUUID(),
      food: { ...food },
      quantity: qty,
      code: String(100000 + (bytes[0] % 900000)),
      status: "reserved",
      date: new Date().toISOString(),
    };
    update((s) => ({ ...s, claims: [c, ...s.claims] }));
    setReserve(false);
    notify("Reserved for you. Your pickup ticket is ready.");
    router.push("/ticket/" + c.id);
  }
  return (
    <>
      <Link href="/" className="back-link">
        <ArrowLeft size={16} />
        Back to food
      </Link>
      <div className="detail-layout">
        <div>
          <div className="detail-image">
            <img src={image} alt={food.name} />
            <span className="food-tag">
              {food.price ? "Available for pickup" : "Free to take"}
            </span>
            <button
              className="save-btn"
              aria-label="Save this food"
              onClick={() =>
                update((s) => ({
                  ...s,
                  saved: s.saved.includes(id)
                    ? s.saved.filter((x) => x !== id)
                    : [...s.saved, id],
                }))
              }
            >
              <Heart
                size={22}
                fill={state.saved.includes(id) ? "currentColor" : "none"}
              />
            </button>
          </div>
          <div className="info-block">
            <h2>Know your food</h2>
            <div className="food-facts">
              <div>
                <Clock size={21} />
                <span>
                  Enjoy within
                  <strong>{food.consumeWithin || 4} hours of pickup</strong>
                </span>
              </div>
              <div>
                {food.storage === "chilled" ? (
                  <Snowflake size={21} />
                ) : (
                  <Flame size={21} />
                )}
                <span>
                  Storage
                  <strong>
                    {food.storage === "chilled"
                      ? "Refrigerated"
                      : food.storage === "hot"
                        ? "Kept warm"
                        : "Room temperature"}
                  </strong>
                </span>
              </div>
            </div>
            {food.ingredients && (
              <>
                <h3>Ingredients</h3>
                <p>{food.ingredients}</p>
              </>
            )}
            <h3>Allergen information</h3>
            <p>
              {food.allergens === "none"
                ? "No allergens declared. Please check with the shop if you have an allergy."
                : food.allergens +
                  ". Prepared in a kitchen that may handle other allergens."}
            </p>
            <p className="muted">
              Food information is provided by the seller. Check the food when
              you collect it.
            </p>
          </div>
        </div>
        <aside className="reservation-card">
          <div className="eyebrow">
            {food.category.toUpperCase()} · {food.area.toUpperCase()}
          </div>
          <h1>{food.name}</h1>
          {food.edited && (
            <span className="status reserved">Food details updated</span>
          )}
          <Link href={"/shops/" + id} className="detail-shop">
            <span className="shop-avatar">
              <Store size={22} />
            </span>
            <span>
              <strong>
                {food.shop} <Badge />
              </strong>
              <small>
                <Star size={13} fill="currentColor" />
                {food.rating} · Verified local seller
              </small>
            </span>
            <ChevronRight size={18} />
          </Link>
          <div className="stitch" />
          <div className="detail-meta">
            <Clock size={20} />
            <div>
              <strong>Pickup today</strong>
              <p>{pickup(food)}</p>
            </div>
            <span className="stock-pill">{count} packs left</span>
          </div>
          <div className="detail-meta">
            <MapPin size={20} />
            <div>
              <strong>{food.area}, Dhaka</strong>
              <p>Road 7, near the neighborhood market</p>
              <small>Exact pickup details are on your ticket.</small>
            </div>
          </div>
          <div className="stitch" />
          <div className="detail-price">
            <strong>{money(food.price)}</strong>
            <del>৳{food.original}</del>
            <span>per pack</span>
          </div>
          <p className="pay-note">
            <ShoppingBag size={15} />
            Pay at pickup, directly to the shop.
          </p>
          <button
            className="button full"
            disabled={!ready || count === 0}
            onClick={() => {
              setQty(1);
              setError("");
              setReserve(true);
            }}
          >
            {count ? "Reserve a pack" : "All gone"}
            <ArrowRight size={18} />
          </button>
          <div className="reservation-note">
            <ShieldCheck size={14} />
            No online payment required.
          </div>
          <button
            className="text-button report-link"
            onClick={() => setReport(true)}
          >
            <Flag size={13} />
            Report this post
          </button>
        </aside>
      </div>
      {reserve && (
        <Modal title="Reserve food" onClose={() => setReserve(false)}>
          <div className="reserve-summary">
            <img src={image} alt={food.name} />
            <div>
              <h3>{food.name}</h3>
              <p>{food.shop}</p>
              <strong>{money(food.price)} / pack</strong>
            </div>
          </div>
          <div className="quantity-row">
            <div>
              <strong>How many packs?</strong>
              <small>Maximum {food.limit} per person</small>
            </div>
            <div className="stepper">
              <button
                aria-label="Fewer packs"
                disabled={qty <= 1}
                onClick={() => setQty(qty - 1)}
              >
                <Minus size={17} />
              </button>
              <output>{qty}</output>
              <button
                aria-label="More packs"
                disabled={qty >= Math.min(food.limit, count)}
                onClick={() => setQty(qty + 1)}
              >
                <Plus size={17} />
              </button>
            </div>
          </div>
          <div className="notice">
            <Clock size={20} />
            <p>
              Pickup today, {pickup(food)}.<br />
              Pay directly to the shop when you collect.
            </p>
          </div>
          <div className="total-row">
            <span>Total at pickup</span>
            <strong>{money(food.price * qty)}</strong>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button full" onClick={claimFood}>
            {state.user ? "Confirm reservation" : "Sign in to reserve"}
            <ArrowRight size={17} />
          </button>
          <p className="fine-print">
            By reserving, you agree to collect during the pickup window.
          </p>
        </Modal>
      )}
      {report && (
        <Modal
          title="Help keep this neighborhood good"
          onClose={() => setReport(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setReport(false);
              notify("Your report has been recorded in this demo.");
            }}
          >
            <label className="field">
              What’s the concern?
              <select required>
                <option value="">Choose a reason</option>
                <option>Incorrect information</option>
                <option>Food quality concern</option>
                <option>Misleading photo</option>
                <option>Other</option>
              </select>
            </label>
            <label className="field">
              Tell us a little more
              <textarea required placeholder="What should we know?" />
            </label>
            <button className="button full">
              Submit report <Flag size={16} />
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Orders() {
  const { state, ready } = useDemo();
  const [tab, setTab] = useState("active");
  const shown = state.claims.filter((c) =>
    tab === "active" ? c.status === "reserved" : c.status !== "reserved",
  );
  return (
    <>
      <PageTitle
        title="My orders"
        description="Your neighborhood finds, all in one place."
      />
      <div className="tabs">
        <button
          className={tab === "active" ? "active" : ""}
          onClick={() => setTab("active")}
        >
          Active{" "}
          <span>
            {state.claims.filter((c) => c.status === "reserved").length}
          </span>
        </button>
        <button
          className={tab === "past" ? "active" : ""}
          onClick={() => setTab("past")}
        >
          Past orders
        </button>
      </div>
      {!ready ? (
        <div className="skeleton" />
      ) : shown.length ? (
        <div className="order-list">
          {shown.map((c) => (
            <article className="order-card" key={c.id}>
              <img
                src={
                  c.food.image.startsWith("data:")
                    ? c.food.image
                    : "/food/" + c.food.image + ".jpg"
                }
                alt={c.food.name}
              />
              <div>
                <span className={"status " + c.status}>{c.status}</span>
                <h2>{c.food.name}</h2>
                <p>
                  {c.food.shop} · {c.quantity} packs
                </p>
                <small>
                  <Clock size={13} />
                  Today, {pickup(c.food)}
                </small>
              </div>
              <div className="order-actions">
                <strong>{money(c.food.price * c.quantity)}</strong>
                <Link className="button outline small" href={"/ticket/" + c.id}>
                  {c.status === "reserved"
                    ? "View pickup ticket"
                    : "View order"}
                  <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title={tab === "active" ? "No active orders" : "No past orders"}
          description={
            tab === "active"
              ? "Reserve something delicious nearby. Your pickup ticket will be right here."
              : "Collected and cancelled orders will appear here."
          }
        >
          <Link className="button" href="/">
            Discover food <ArrowRight size={16} />
          </Link>
        </Empty>
      )}
    </>
  );
}
export function PickupTicket({ id }: { id: string }) {
  const { state, update, ready, notify } = useDemo();
  const c = state.claims.find((c) => c.id === id);
  if (!ready) return <div className="skeleton" />;
  if (!c)
    return (
      <Empty
        title="Ticket not found"
        description="Check your orders for the right pickup ticket."
      >
        <Link href="/orders" className="button">
          My orders
        </Link>
      </Empty>
    );
  return (
    <div className="ticket-page">
      <Link href="/orders" className="back-link">
        <ArrowLeft size={16} />
        My orders
      </Link>
      <div className="ticket-title">
        <span className="success-circle">
          <Check size={26} />
        </span>
        <h1>
          {c.status === "reserved"
            ? "Reservation confirmed"
            : c.status === "collected"
              ? "Order collected"
              : "Reservation cancelled"}
        </h1>
        <p>
          {c.status === "reserved"
            ? "Show this ticket at the shop. Your food is waiting."
            : "All your food finds are saved in My orders."}
        </p>
      </div>
      <article className="pickup-ticket">
        <div className="ticket-top">
          <Logo />
          <span className={"status " + c.status}>{c.status}</span>
        </div>
        <div className="ticket-food">
          <img
            src={
              c.food.image.startsWith("data:")
                ? c.food.image
                : "/food/" + c.food.image + ".jpg"
            }
            alt={c.food.name}
          />
          <div>
            <h2>{c.food.name}</h2>
            <p>{c.food.shop}</p>
            <strong>
              {c.quantity} packs · {money(c.quantity * c.food.price)}
            </strong>
          </div>
        </div>
        <div className="ticket-tear" />
        <div className="ticket-code">
          <span className="eyebrow">YOUR PICKUP CODE</span>
          <strong aria-label={c.code.split("").join(" ")}>
            {c.status === "reserved" ? c.code : "— — — — — —"}
          </strong>
          {c.status === "reserved" && (
            <QRCodeSVG
              value={JSON.stringify({ claim_id: c.id, code: c.code })}
              size={132}
              bgColor="#fff"
              fgColor="#231f1a"
            />
          )}
          <p>One ticket. One pickup. All your packs together.</p>
        </div>
        <div className="ticket-details">
          <div>
            <Clock size={19} />
            <span>
              Pickup today<strong>{pickup(c.food)}</strong>
            </span>
          </div>
          <div>
            <MapPin size={19} />
            <span>
              {c.food.shop}
              <strong>Road 7, {c.food.area}, Dhaka</strong>
            </span>
          </div>
          <div>
            <ShoppingBag size={19} />
            <span>
              {c.food.price ? "Pay at pickup" : "No payment needed"}
              <strong>
                {c.food.price
                  ? money(c.quantity * c.food.price) + " directly to the shop"
                  : "This food is free to take."}
              </strong>
            </span>
          </div>
        </div>
      </article>
      {c.status === "reserved" && (
        <button
          className="text-button danger-text"
          onClick={() => {
            if (
              confirm(
                "Cancel this reservation? Your packs will become available again.",
              )
            ) {
              update((s) => ({
                ...s,
                claims: s.claims.map((x) =>
                  x.id === id ? { ...x, status: "cancelled" } : x,
                ),
              }));
              notify("Reservation cancelled.");
            }
          }}
        >
          Cancel reservation
        </button>
      )}
      {c.status === "collected" && (
        <div className="review-box">
          <h2>How was your find?</h2>
          <p>Your feedback helps your neighbors.</p>
          <div className="stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                aria-label={`Rate ${n} stars`}
                onClick={() => {
                  update((s) => ({
                    ...s,
                    claims: s.claims.map((x) =>
                      x.id === id ? { ...x, review: n } : x,
                    ),
                  }));
                  notify("Thanks. Your rating has been saved.");
                }}
              >
                <Star
                  size={30}
                  fill={(c.review || 0) >= n ? "currentColor" : "none"}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
export function Notifications() {
  const { state } = useDemo();
  return (
    <>
      <PageTitle
        title="Notifications"
        description="Reservation and pickup updates."
      />
      {state.claims.length ? (
        <div className="notification-list">
          {state.claims.map((c) => (
            <Link href={"/ticket/" + c.id} className="notification" key={c.id}>
              <span className="note-icon">
                <TicketIcon size={22} />
              </span>
              <div>
                <h3>
                  {c.status === "reserved"
                    ? "Your pickup ticket is ready"
                    : `Order ${c.status}`}
                </h3>
                <p>
                  {c.food.name} · {c.food.shop}
                </p>
                <small>{new Date(c.date).toLocaleDateString("en-GB")}</small>
              </div>
              <ChevronRight size={18} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty
          title="All quiet for now"
          description="When you reserve food, your updates will appear here."
        />
      )}
    </>
  );
}
