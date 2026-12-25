"use client";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  History,
  Package,
  CreditCard,
  MapPin,
  Ticket,
  ScanLine,
  LockKeyhole,
  Info,
  Trash2,
  Check,
  CircleX,
  Clock,
  Leaf,
  ChevronRight,
  Store,
  RefreshCw,
} from "lucide-react";
import {
  Reservation,
  ReservationsPage,
  claimStatus,
  useLiveResource,
} from "@/lib/claims";
import { marketRequest, pickupWindowLabel } from "@/lib/market";
import { useDemo } from "@/lib/demo";
import { Empty, Modal } from "./ui";

export function ReservationAmount({ claim: c }: { claim: Reservation }) {
  return (
    <>{c.snapshot.post_type === "free" ? "Free" : "BDT " + c.total_price}</>
  );
}
export function reservationStatus(c: Reservation) {
  if (c.moderation_cancelled) return "Cancelled by LastBite moderation";
  if (c.status === "cancelled") return "Cancelled by Consumer";
  return claimStatus[c.status] || c.status.replaceAll("_", " ");
}
export function ReservationStatus({ claim: c }: { claim: Reservation }) {
  const Icon =
    c.status === "collected" || c.status === "reserved"
      ? Check
      : c.status.includes("cancelled")
        ? CircleX
        : Clock;
  return (
    <span
      className={"status reservation-status " + c.status}
      data-status={c.status}
    >
      <Icon size={17} aria-hidden="true" />
      {reservationStatus(c)}
    </span>
  );
}
export function ReservationPhoto({ claim: c }: { claim: Reservation }) {
  const image = c.snapshot.images?.[0];
  return image ? (
    <img
      className="reservation-food-photo"
      src={image.thumbnail_url || image.url}
      alt={c.snapshot.title}
    />
  ) : (
    <div className="reservation-photo-placeholder">
      <Package aria-hidden="true" />
      <span>No photo</span>
    </div>
  );
}
export function ReservationPickup({ claim: c }: { claim: Reservation }) {
  return <>{pickupWindowLabel(c.pickup_start, c.pickup_end)}</>;
}
export function ReservationLocation({ claim: c }: { claim: Reservation }) {
  return (
    <>
      {[c.snapshot.pickup_address, c.snapshot.area, c.snapshot.city]
        .filter(Boolean)
        .join(", ")}
    </>
  );
}
export function canCancelReservation(c: Reservation, now = Date.now()) {
  return (
    c.status === "reserved" && !!c.pickup_end && Date.parse(c.pickup_end) > now
  );
}
export function useReservationCancellation(onUpdated: () => void) {
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState("");
  const { notify } = useDemo();
  async function cancel(c: Reservation) {
    if (
      busy ||
      !canCancelReservation(c) ||
      !confirm("Cancel this reservation? This cannot be undone.")
    )
      return;
    setBusy(c.id);
    setError("");
    try {
      await marketRequest("/consumer/claims/" + c.id + "/cancel", {});
      notify("Reservation cancelled.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to cancel this reservation.",
      );
    } finally {
      setBusy(null);
      onUpdated();
    }
  }
  return { cancel, busy, error };
}
export function ReservationSuccess({ claim: c }: { claim: Reservation }) {
  return (
    <div className="reservation-success-body">
      <div className="reservation-success-art" aria-hidden="true">
        <Check />
        <Leaf />
      </div>
      <p className="reservation-success-subtitle">
        Your food has been reserved successfully!
      </p>
      <section className="reservation-success-summary">
        <div className="reservation-summary-food">
          <ReservationPhoto claim={c} />
          <div>
            <h3>{c.snapshot.title}</h3>
            <p>{c.snapshot.shop_name}</p>
              <RecordReference value={c.reference} label="Reservation reference" />
            <strong>
              {c.quantity} {c.quantity === 1 ? "portion" : "portions"} ·{" "}
              <ReservationAmount claim={c} />
            </strong>
          </div>
        </div>
        <div className="reservation-info-row">
          <CalendarDays aria-hidden="true" />
          <div>
            <span>Pickup</span>
            <strong>
              <ReservationPickup claim={c} />
            </strong>
          </div>
        </div>
        <div className="reservation-info-row">
          <MapPin aria-hidden="true" />
          <div>
            <span>Pickup location</span>
            <strong>
              <ReservationLocation claim={c} />
            </strong>
          </div>
        </div>
      </section>
      <p className="reservation-reminder">
        <Info aria-hidden="true" />
        Please arrive within the pickup window to collect your food.
      </p>
      <div className="reservation-success-actions">
        <Link className="button" href={"/ticket/" + c.id}>
          <Ticket size={20} aria-hidden="true" />
          View pickup ticket
        </Link>
        <Link className="button outline" href="/orders">
          <CalendarDays size={19} aria-hidden="true" />
          Go to My Reservations
        </Link>
      </div>
    </div>
  );
}
export function ConsumerReservations({
  history = false,
  renderTicket,
}: {
  history?: boolean;
  renderTicket: (id: string, onUpdated: () => void) => ReactNode;
}) {
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState<string | null>(null);
  const r = useLiveResource<ReservationsPage>(
    "/consumer/claims?filter=" +
      (history ? "history" : "active") +
      "&page=" +
      page,
  );
  const cancellation = useReservationCancellation(r.reload);
  return (
    <div className="consumer-reservations">
      <header className="reservation-page-header">
        <div className="reservation-heading-icon">
          <CalendarDays aria-hidden="true" />
        </div>
        <div>
          <h1>My Reservations</h1>
          <p>Manage your food reservations and pickup tickets.</p>
        </div>
        <div className="reservation-leaf" aria-hidden="true">
          <Leaf />
          <Leaf />
        </div>
      </header>
      <nav className="reservation-tabs" aria-label="Reservation views">
        <Link href="/orders" aria-current={!history ? "page" : undefined}>
          <Ticket aria-hidden="true" />
          Active Reservations
          {!history && r.data && !r.error ? " (" + r.data.total + ")" : ""}
        </Link>
        <Link href="/history" aria-current={history ? "page" : undefined}>
          <History aria-hidden="true" />
          Reservation History
        </Link>
      </nav>
      {history && (
        <div className="reservation-history-heading">
          <h2>Reservation History</h2>
          <p>
            Collected, cancelled and other completed reservations from the last
            30 days.
          </p>
        </div>
      )}
      <div className="reservation-list-toolbar">
        <button className="text-button" onClick={r.reload}>
          <RefreshCw size={16} aria-hidden="true" />
          Refresh reservations
        </button>
      </div>
      {cancellation.error && (
        <p className="form-error" role="alert">
          {cancellation.error}
        </p>
      )}
      {r.loading && !r.data ? (
        <p role="status">Loading reservations…</p>
      ) : r.error ? (
        <div className="panel">
          <p className="form-error" role="alert">
            {r.error}
          </p>
          <button className="button outline" onClick={r.reload}>
            Try again
          </button>
        </div>
      ) : !r.data?.items.length ? (
        <Empty
          title="No reservations here"
          description={
            history
              ? "Your past reservations will appear here."
              : "Your confirmed reservations will appear here."
          }
        >
          <Link className="button" href="/">
            Discover food
          </Link>
        </Empty>
      ) : (
        <section
          className="reservation-card-list"
          aria-label={history ? "Reservation History" : "Active Reservations"}
        >
          {r.data.items.map((c) =>
            history ? (
              <article className="reservation-history-card" key={c.id}>
                <ReservationPhoto claim={c} />
                <div className="reservation-history-summary">
                  <div className="reservation-shop">
                    <Store size={19} aria-hidden="true" />
                    {c.snapshot.shop_name}
                  </div>
                  <h3>{c.snapshot.title}</h3>
                  <RecordReference value={c.reference} label="Reservation reference" />
                  <div className="reservation-history-facts">
                    <div className="reservation-info-row">
                      <CalendarDays aria-hidden="true" />
                      <div>
                        <span>Pickup</span>
                        <strong>
                          <ReservationPickup claim={c} />
                        </strong>
                      </div>
                    </div>
                    <div className="reservation-info-row">
                      <Package aria-hidden="true" />
                      <div>
                        <span>Quantity</span>
                        <strong>
                          {c.quantity}{" "}
                          {c.quantity === 1 ? "portion" : "portions"} ·{" "}
                          <ReservationAmount claim={c} />
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="reservation-history-actions">
                  <ReservationStatus claim={c} />
                  <button
                    className="button outline"
                    onClick={() => setSelected(c.id)}
                  >
                    View details
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ) : (
              <article className="reservation-active-card" key={c.id}>
                <div className="reservation-active-main">
                  <div className="reservation-summary-food">
                    <ReservationPhoto claim={c} />
                    <div>
                      <div className="reservation-food-heading">
                        <h2>{c.snapshot.title}</h2>
                        <ReservationStatus claim={c} />
                      </div>
                      <p>{c.snapshot.shop_name}</p>
                        <RecordReference value={c.reference} label="Reservation reference" />
                      <strong>
                        {c.quantity} {c.quantity === 1 ? "portion" : "portions"}{" "}
                        · <ReservationAmount claim={c} />
                      </strong>
                    </div>
                  </div>
                  <div className="reservation-active-facts">
                    <div className="reservation-info-row">
                      <CalendarDays aria-hidden="true" />
                      <div>
                        <span>Pickup</span>
                        <strong>
                          <ReservationPickup claim={c} />
                        </strong>
                      </div>
                    </div>
                    <div className="reservation-info-row">
                      <MapPin aria-hidden="true" />
                      <div>
                        <span>Pickup location</span>
                        <strong>
                          <ReservationLocation claim={c} />
                        </strong>
                      </div>
                    </div>
                  </div>
                  <div className="reservation-active-amount">
                    <div className="reservation-info-row">
                      <Package aria-hidden="true" />
                      <div>
                        <span>Quantity</span>
                        <strong>
                          {c.quantity}{" "}
                          {c.quantity === 1 ? "portion" : "portions"}
                        </strong>
                      </div>
                    </div>
                    <div className="reservation-info-row">
                      <CreditCard aria-hidden="true" />
                      <div>
                        <span>Price</span>
                        <strong>
                          <ReservationAmount claim={c} />
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="reservation-ticket-preview">
                  <span>Your pickup ticket</span>
                  <Ticket aria-hidden="true" />
                  <strong>Private pickup code &amp; QR</strong>
                  <p>
                    <LockKeyhole size={14} aria-hidden="true" />
                    Open your ticket to view securely.
                  </p>
                </div>
                <div className="reservation-active-actions">
                  <p className="reservation-reminder">
                    <Info aria-hidden="true" />
                    Show your pickup ticket to the Seller when collecting.
                  </p>
                  <button className="button" onClick={() => setSelected(c.id)}>
                    <ScanLine aria-hidden="true" size={20} />
                    View ticket
                  </button>
                  {canCancelReservation(c) && (
                    <button
                      className="button outline reservation-danger"
                      disabled={!!cancellation.busy}
                      onClick={() => void cancellation.cancel(c)}
                    >
                      <Trash2 size={20} aria-hidden="true" />
                      Cancel reservation
                    </button>
                  )}
                </div>
              </article>
            ),
          )}
        </section>
      )}
      {!r.error && !!r.data?.total && (
        <nav className="reservation-pagination" aria-label="Reservation pages">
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
            disabled={page * 20 >= r.data.total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
      {selected && (
        <Modal
          title="Pickup Ticket"
          className="reservation-ticket-modal"
          onClose={() => {
            setSelected(null);
            r.reload();
          }}
        >
          {renderTicket(selected, r.reload)}
          <Link
            className="reservation-full-ticket-link"
            href={"/ticket/" + selected}
          >
            Open full Pickup Ticket
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </Modal>
      )}
    </div>
  );
}
