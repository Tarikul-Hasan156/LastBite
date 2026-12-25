"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useAuth, ApiError } from "@/lib/auth";
import {
  marketRequest,
  FoodPost,
  dhakaDate,
  dhakaTime,
  pickupWindowLabel,
} from "@/lib/market";
import {
  Reservation,
  ReservationsPage,
  claimStatus,
  useLiveResource,
} from "@/lib/claims";
import { Empty, Modal, PageTitle, Logo } from "./ui";
import { RecordReference } from "./record-reference";
import { ClaimReview } from "./reviews";
import { SellerOrders } from "./seller-orders";
import { SellerReservationPage } from "./seller-reservation";
import {
  CalendarDays,
  MapPin,
  CreditCard,
  Info,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  ConsumerReservations,
  ReservationSuccess,
  ReservationStatus,
  canCancelReservation,
  useReservationCancellation,
} from "./reservation-ui";
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to complete this request.";
function Amount({ claim: c }: { claim: Reservation }) {
  return (
    <>{c.snapshot.post_type === "free" ? "Free" : "BDT " + c.total_price}</>
  );
}
function reservationTotal(p: FoodPost, quantity: number) {
  if (p.post_type === "free") return "Free";
  if (!Number.isInteger(quantity) || quantity < 1 || !p.unit_price) return "—";
  const [whole, fraction = ""] = p.unit_price.split(".");
  const total =
    (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))) * BigInt(quantity);
  return (
    "BDT " + String(total / 100n) + "." + String(total % 100n).padStart(2, "0")
  );
}
function PickupWindow({ claim: c }: { claim: Reservation }) {
  return <>{pickupWindowLabel(c.pickup_start, c.pickup_end)}</>;
}
export function ReserveFood({
  post: p,
  reload,
}: {
  post: FoodPost;
  reload: () => void;
}) {
  const auth = useAuth();
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [successClaim, setSuccessClaim] = useState<Reservation | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const submission = useRef(false);
  const [error, setError] = useState("");
  const pending = useRef<{
    key: string;
    payload: { quantity: number; post_version: number };
  } | null>(null);
  async function reserve() {
    if (submission.current || busy || !auth.user) return;
    submission.current = true;
    setBusy(true);
    setError("");
    const storageKey =
      "lastbite:pending-reservation:" + auth.user.id + ":" + p.id;
    try {
      if (!pending.current) {
        try {
          const stored = JSON.parse(
            sessionStorage.getItem(storageKey) || "null",
          );
          if (
            stored &&
            typeof stored.key === "string" &&
            stored.key.length >= 8 &&
            Number.isInteger(stored.payload?.quantity) &&
            stored.payload.quantity > 0 &&
            Number.isInteger(stored.payload?.post_version)
          )
            pending.current = stored;
        } catch {}
      }
      if (pending.current && pending.current.payload.quantity !== quantity) {
        setQuantity(pending.current.payload.quantity);
        throw Error(
          "An earlier request must be resolved first. Confirm again to retry that reservation, or check My Reservations.",
        );
      }
      if (!pending.current)
        pending.current = {
          key: crypto.randomUUID(),
          payload: { quantity, post_version: p.version },
        };
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(pending.current));
      } catch {}
      const response = await marketRequest<{
        claim: Reservation;
        replayed?: boolean;
      }>("/posts/" + p.id + "/claims", pending.current.payload, "POST", {
        "Idempotency-Key": pending.current.key,
      });
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      pending.current = null;
      if (response.replayed) {
        router.push("/ticket/" + response.claim.id);
      } else {
        setOpen(false);
        setSuccessClaim(response.claim);
      }
    } catch (e) {
      if (
        e instanceof ApiError &&
        [
          "VERSION_CONFLICT",
          "POST_UNAVAILABLE",
          "INSUFFICIENT_STOCK",
          "CLAIM_LIMIT_EXCEEDED",
          "QUANTITY_LIMIT_EXCEEDED",
        ].includes(e.code)
      ) {
        pending.current = null;
        try {
          sessionStorage.removeItem(storageKey);
        } catch {}
      }
      setError(message(e));
      reload();
    } finally {
      submission.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      {successClaim && (
        <Modal
          title="Reservation confirmed"
          onClose={() => {
            setSuccessClaim(null);
            reload();
          }}
          className="reservation-success"
        >
          <ReservationSuccess claim={successClaim} />
        </Modal>
      )}

      <label className="field">
        Quantity
        <input
          type="number"
          min="1"
          max={Math.min(p.max_per_user, p.remaining_quantity)}
          step="1"
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value))}
          disabled={busy}
        />
      </label>
      <p
        className={
          "reservation-total" + (p.post_type === "free" ? " free-total" : "")
        }
        aria-live="polite"
      >
        Total at pickup: <strong>{reservationTotal(p, quantity)}</strong>
      </p>
      <button
        className="button"
        disabled={
          auth.loading ||
          busy ||
          p.status !== "live" ||
          p.remaining_quantity < 1 ||
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > Math.min(p.max_per_user, p.remaining_quantity)
        }
        onClick={() => {
          if (!auth.user) {
            router.push("/login?next=" + encodeURIComponent("/food/" + p.id));
            return;
          }
          if (auth.user.role !== "consumer") {
            setError("Sign in with a Consumer account to reserve food.");
            return;
          }
          setError("");
          setOpen(true);
        }}
      >
        Reserve food
      </button>
      {error && !open && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {open && (
        <Modal
          title="Confirm reservation"
          className="reservation-confirm"
          trapFocus
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <div className="rc-food">
            {p.images[0] && (
              <img
                src={p.images[0].thumbnail_url || p.images[0].url}
                alt={p.title}
              />
            )}
            <div>
              <h3>{p.title}</h3>
              <p>{p.shop_name}</p>
              {(p.area || p.city) && (
                <p className="rc-location">
                  <MapPin size={16} />
                  {[p.area, p.city].filter(Boolean).join(", ")}
                </p>
              )}
            </div>
            <span className="rc-mode">
              {p.post_type === "free" ? "Free" : "Paid"}
            </span>
          </div>
          <div className="rc-amounts">
            <div>
              <span>Quantity</span>
              <strong>
                {quantity} {quantity === 1 ? "portion" : "portions"}
              </strong>
            </div>
            <div>
              <span>Price per portion</span>
              <strong>
                {p.post_type === "free" ? "Free" : "BDT " + p.unit_price}
              </strong>
            </div>
            <div className="rc-total">
              <span>Total payable</span>
              <strong>
                {p.post_type === "free"
                  ? "BDT 0.00"
                  : reservationTotal(p, quantity)}
              </strong>
            </div>
          </div>
          <div className="rc-pickup">
            <CalendarDays />
            <div>
              <span>Pickup date</span>
              <strong>
                {p.pickup_start
                  ? new Date(p.pickup_start).toLocaleDateString("en-GB", {
                      timeZone: "Asia/Dhaka",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "Unavailable"}
              </strong>
            </div>
            <div>
              <span>Pickup time (Dhaka)</span>
              <strong>
                {p.pickup_start &&
                p.pickup_end &&
                dhakaDate(p.pickup_start) !== dhakaDate(p.pickup_end)
                  ? pickupWindowLabel(p.pickup_start, p.pickup_end)
                  : `${dhakaTime(p.pickup_start)} – ${dhakaTime(p.pickup_end)}`}
              </strong>
            </div>
          </div>
          <p className="rc-payment">
            <Info size={20} />
            {p.post_type === "free"
              ? "No payment is required."
              : "Pay the reserved amount directly to the Seller at pickup. No online payment is collected."}
          </p>
          <details className="rc-safety">
            <summary>
              Review the ingredients and allergens before reserving.
            </summary>
            <p>
              <strong>Ingredients:</strong> {p.ingredients || "Not specified"}
            </p>
            <p>
              <strong>Allergens:</strong>{" "}
              {p.allergens?.join(", ") || "Not specified"}
            </p>
          </details>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="rc-actions">
            <button
              type="button"
              className="button outline danger"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              className="button"
              disabled={
                busy ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > Math.min(p.max_per_user, p.remaining_quantity)
              }
              onClick={() => void reserve()}
            >
              {busy ? "Reserving…" : "Confirm reservation"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Orders({ history = false }: { history?: boolean }) {
  return (
    <ConsumerReservations
      key={history ? "history" : "active"}
      history={history}
      renderTicket={(id, onUpdated) => (
        <PickupTicket key={id} id={id} embedded onUpdated={onUpdated} />
      )}
    />
  );
}
export function Notifications() {
  return (
    <>
      <PageTitle
        title="Reservation updates"
        description="Current reservation statuses. Email notifications are sent to your verified address."
      />
      <ReservationList seller={false} compact />
    </>
  );
}
export function SellerReservations({
  collect = false,
  today = false,
}: {
  collect?: boolean;
  today?: boolean;
}) {
  return <SellerOrders collect={collect} today={today} />;
}
function ReservationList({
  today = false,
  seller,
  collect = false,
  compact = false,
  history = false,
}: {
  today?: boolean;
  seller: boolean;
  collect?: boolean;
  compact?: boolean;
  history?: boolean;
}) {
  const [searchDraft, setSearchDraft] = useState({
    search: "",
    status: "",
    from: "",
    to: "",
    sort: "newest",
  });
  const [appliedSearch, setAppliedSearch] = useState("");
  const [searchError, setSearchError] = useState("");
  const [filter, setFilter] = useState(
    today ? "today" : history ? "history" : "active",
  );
  const [page, setPage] = useState(1);
  const r = useLiveResource<ReservationsPage>(
    (seller ? "/seller" : "/consumer") +
      "/claims?filter=" +
      filter +
      "&page=" +
      page +
      (seller ? appliedSearch : ""),
  );
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      {!compact && (
        <PageTitle
          title={
            seller
              ? collect
                ? "Verify pickup"
                : "Incoming Reservations"
              : "My Reservations"
          }
          description={
            seller
              ? "Review reservations and confirm food handover."
              : "Your reserved food and reservation history."
          }
        />
      )}
      {seller && (
        <form
          className="search-panel panel"
          onSubmit={(e) => {
            e.preventDefault();
            setSearchError("");
            if (
              !!searchDraft.from != !!searchDraft.to ||
              (searchDraft.from && searchDraft.to < searchDraft.from)
            ) {
              setSearchError("Choose a valid pickup date range.");
              return;
            }
            const params = new URLSearchParams({
              search: searchDraft.search.trim(),
              status: searchDraft.status,
              sort: searchDraft.sort,
            });
            if (searchDraft.from) {
              params.set("pickup_from", searchDraft.from + "T00:00:00+06:00");
              const end = new Date(searchDraft.to + "T00:00:00+06:00");
              params.set(
                "pickup_to",
                new Date(end.getTime() + 86400000).toISOString(),
              );
            }
            setAppliedSearch("&" + params);
            setFilter("");
            setPage(1);
          }}
        >
          <div className="form-grid">
            <label className="field">
              Search reservations
              <input
                value={searchDraft.search}
                maxLength={120}
                placeholder="Food title or reservation reference"
                onChange={(e) =>
                  setSearchDraft({ ...searchDraft, search: e.target.value })
                }
              />
            </label>
            <label className="field">
              Reservation status
              <select
                value={searchDraft.status}
                onChange={(e) =>
                  setSearchDraft({ ...searchDraft, status: e.target.value })
                }
              >
                <option value="">All statuses</option>
                {Object.entries(claimStatus).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Pickup from
              <input
                type="date"
                value={searchDraft.from}
                onChange={(e) =>
                  setSearchDraft({ ...searchDraft, from: e.target.value })
                }
              />
            </label>
            <label className="field">
              Pickup through
              <input
                type="date"
                value={searchDraft.to}
                onChange={(e) =>
                  setSearchDraft({ ...searchDraft, to: e.target.value })
                }
              />
            </label>
            <label className="field">
              Sort reservations
              <select
                value={searchDraft.sort}
                onChange={(e) =>
                  setSearchDraft({ ...searchDraft, sort: e.target.value })
                }
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="pickup">Pickup time</option>
              </select>
            </label>
          </div>
          <div className="button-row">
            <button className="button" type="submit">
              Search reservations
            </button>
            <button
              className="button outline"
              type="button"
              onClick={() => {
                setSearchDraft({
                  search: "",
                  status: "",
                  from: "",
                  to: "",
                  sort: "newest",
                });
                setAppliedSearch("");
                setSearchError("");
                setFilter(today ? "today" : "active");
                setPage(1);
              }}
            >
              Clear Filters
            </button>
          </div>
          {searchError && (
            <p role="alert" className="form-error">
              {searchError}
            </p>
          )}
        </form>
      )}
      <div className="button-row">
        {[
          ["active", "Active Reservations"],
          ["history", "Reservation History"],
          ...(seller ? [["today", "Today's Pickup Schedule"]] : []),
        ].map(([id, label]) => (
          <button
            className={"button small " + (filter === id ? "" : "outline")}
            key={id}
            onClick={() => {
              setFilter(id);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
        <button className="text-button" onClick={r.reload}>
          Refresh
        </button>
      </div>
      {r.loading && !r.data ? (
        <p role="status">Loading reservations…</p>
      ) : r.error ? (
        <p role="alert" className="form-error">
          {r.error}
        </p>
      ) : (
        <section className="panel">
          {r.data?.items.map((c) => (
            <article className="manage-post" key={c.id}>
              <div>
                <h2>{c.snapshot.title}</h2>
                <p>
                  {c.snapshot.shop_name} · {c.quantity} portions ·{" "}
                  <Amount claim={c} />
                </p>
                <p>
                  <PickupWindow claim={c} />
                </p>
                <span className={"status " + c.status}>
                  {(c.moderation_cancelled
                    ? "Cancelled by LastBite moderation"
                    : claimStatus[c.status]) || c.status}
                </span>
              </div>
              {seller ? (
                <button
                  className="button outline small"
                  onClick={() => setSelected(c.id)}
                >
                  View reservation
                </button>
              ) : (
                <Link className="button outline small" href={"/ticket/" + c.id}>
                  Pickup Ticket
                </Link>
              )}
            </article>
          ))}
          {!r.data?.items.length && (
            <Empty
              title="No reservations here"
              description="Reservations will appear here when confirmed."
            />
          )}
          <div className="button-row">
            <button
              className="button outline small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              className="button outline small"
              disabled={page * 20 >= (r.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {selected && (
        <Modal
          title="Reservation details"
          onClose={() => {
            setSelected(null);
            r.reload();
          }}
        >
          <SellerReservationPage id={selected} verify onCollected={r.reload} />
        </Modal>
      )}
    </>
  );
}
export function PickupTicket({
  id,
  embedded = false,
  onUpdated,
}: {
  id: string;
  embedded?: boolean;
  onUpdated?: () => void;
}) {
  const r = useLiveResource<{ claim: Reservation }>(
    "/consumer/claims/" + encodeURIComponent(id),
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const cancellation = useReservationCancellation(() => {
    r.reload();
    onUpdated?.();
  });
  if (r.loading && !r.data) return <p role="status">Loading Pickup Ticket…</p>;
  if (r.error || !r.data)
    return (
      <Empty
        title="Ticket unavailable"
        description={r.error || "Reservation not found."}
      >
        <Link href="/orders" className="button">
          My Reservations
        </Link>
      </Empty>
    );
  const c = r.data.claim;
  const locked =
    !!c.verification_locked_until &&
    Date.parse(c.verification_locked_until) > now;
  const credentials =
    c.status === "reserved" &&
    !!c.pickup_end &&
    Date.parse(c.pickup_end) > now &&
    !locked &&
    !!c.pickup_code &&
    !!c.qr_value;
  return (
    <div
      className={
        "ticket-page reservation-ticket-page" +
        (embedded ? " ticket-embedded" : "")
      }
    >
      {!embedded && (
        <>
          <Link href="/orders" className="back-link">
            ← My Reservations
          </Link>
          <h1 className="reservation-ticket-heading">Pickup Ticket</h1>
        </>
      )}
      <div className="reservation-ticket-status">
        <ReservationStatus claim={c} />
      </div>
      <article className="pickup-ticket">
        <div className="ticket-top">
          <Logo />
          <ReservationStatus claim={c} />
        </div>
        <RecordReference value={c.reference} label="Reservation reference" />
        <div className="ticket-food">
          {c.snapshot.images?.[0] && (
            <img
              src={
                c.snapshot.images[0].thumbnail_url || c.snapshot.images[0].url
              }
              alt={c.snapshot.title}
            />
          )}
          <div>
            <h2>{c.snapshot.title}</h2>
            <p>{c.snapshot.shop_name}</p>
            <strong>
              {c.quantity} {c.quantity === 1 ? "portion" : "portions"} ·{" "}
              <Amount claim={c} />
            </strong>
          </div>
        </div>
        <div className="ticket-tear" />
        <div className="ticket-code">
          {credentials ? (
            <>
              <span className="eyebrow">YOUR PICKUP CODE</span>
              <strong aria-label="Pickup code">{c.pickup_code}</strong>
              <QRCodeSVG
                value={c.qr_value!}
                size={144}
                marginSize={4}
                bgColor="#fff"
                fgColor="#231f1a"
                title="Private pickup QR code"
              />
              <p>
                Show this ticket to the Seller. All portions are collected
                together.
              </p>
            </>
          ) : (
            <p>
              {locked
                ? "Pickup verification is temporarily locked. Try again after the verification lock ends."
                : "Pickup credentials are unavailable for this reservation status or pickup window."}
            </p>
          )}
        </div>
      </article>
      <div className="ticket-details">
        <div className="reservation-info-row">
          <CalendarDays aria-hidden="true" />
          <div>
            <span>Pickup</span>
            <strong>
              <PickupWindow claim={c} />
            </strong>
          </div>
        </div>
        <div className="reservation-info-row">
          <MapPin aria-hidden="true" />
          <div>
            <span>Pickup location</span>
            <strong>
              {[c.snapshot.pickup_address, c.snapshot.area, c.snapshot.city]
                .filter(Boolean)
                .join(", ")}
            </strong>
          </div>
        </div>
        {c.snapshot.shop_phone && (
          <div className="reservation-info-row">
            <Info aria-hidden="true" />
            <div>
              <span>Shop contact</span>
              <strong>{c.snapshot.shop_phone}</strong>
            </div>
          </div>
        )}
        <div className="reservation-info-row">
          <CreditCard aria-hidden="true" />
          <div>
            <span>
              {c.snapshot.post_type === "free"
                ? "No payment required"
                : "Pay directly to the Seller"}
            </span>
            <strong>
              <Amount claim={c} />
            </strong>
          </div>
        </div>
        {c.material_change_post_version && (
          <p className="notice">
            The Seller updated this post. Your original order information is
            preserved. You may cancel without penalty before the pickup window
            ends.
          </p>
        )}
        <details>
          <summary>Original food information</summary>
          <dl className="reservation-original-info">
            <div>
              <dt>Ingredients</dt>
              <dd>{c.snapshot.ingredients || "Not specified"}</dd>
            </div>
            <div>
              <dt>Allergens</dt>
              <dd>{c.snapshot.allergens?.join(", ") || "None declared"}</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>{c.snapshot.storage_type?.replaceAll("_", " ")}</dd>
            </div>
            <div>
              <dt>Consume within</dt>
              <dd>{c.snapshot.consume_within_hours} hours</dd>
            </div>
            <div>
              <dt>Original pickup</dt>
              <dd>
                {pickupWindowLabel(
                  c.snapshot.pickup_start,
                  c.snapshot.pickup_end,
                )}
              </dd>
            </div>
          </dl>
        </details>
      </div>
      {c.status === "collected" && <ClaimReview claimID={c.id} />}
      {cancellation.error && (
        <p role="alert" className="form-error">
          {cancellation.error}
        </p>
      )}
      <div className="reservation-ticket-actions">
        <button className="button" onClick={r.reload}>
          <RefreshCw size={18} aria-hidden="true" />
          Refresh status
        </button>
        {canCancelReservation(c, now) && (
          <button
            className="button outline reservation-danger"
            disabled={!!cancellation.busy}
            onClick={() => void cancellation.cancel(c)}
          >
            <Trash2 size={18} aria-hidden="true" />
            Cancel reservation
          </button>
        )}
      </div>
    </div>
  );
}
