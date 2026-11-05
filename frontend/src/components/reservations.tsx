"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useAuth, ApiError } from "@/lib/auth";
import { marketRequest, FoodPost, dhakaDate, dhakaTime } from "@/lib/market";
import {
  Reservation,
  ReservationsPage,
  claimStatus,
  useLiveResource,
} from "@/lib/claims";
import { useDemo } from "@/lib/demo";
import { Empty, Modal, PageTitle, Logo } from "./ui";
import { ClaimReview } from "./reviews";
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
  return (
    <>
      {dhakaDate(c.pickup_start)} · {dhakaTime(c.pickup_start)}–
      {dhakaTime(c.pickup_end)} (Dhaka)
    </>
  );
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
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<{
    key: string;
    payload: { quantity: number; post_version: number };
  } | null>(null);
  async function reserve() {
    if (busy || !auth.user) return;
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
      const response = await marketRequest<{ claim: Reservation }>(
        "/posts/" + p.id + "/claims",
        pending.current.payload,
        "POST",
        { "Idempotency-Key": pending.current.key },
      );
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      pending.current = null;
      router.push("/ticket/" + response.claim.id);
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
      setBusy(false);
    }
  }
  return (
    <>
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
      <button
        className="button"
        disabled={
          auth.loading ||
          busy ||
          p.status !== "live" ||
          p.remaining_quantity < 1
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
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p>
            {p.title} · {quantity} portions · {reservationTotal(p, quantity)}
          </p>
          <p>
            {p.post_type === "free"
              ? "No payment is required."
              : "Pay the reserved amount directly to the Seller at pickup. No online payment is collected."}
          </p>
          <p>
            {dhakaDate(p.pickup_start)} · {dhakaTime(p.pickup_start)}–
            {dhakaTime(p.pickup_end)} (Dhaka)
          </p>
          <p>Review the ingredients and allergens before reserving.</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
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
        </Modal>
      )}
    </>
  );
}
export function Orders() {
  return <ReservationList seller={false} />;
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
export function SellerReservations({ collect = false }: { collect?: boolean }) {
  return <ReservationList seller collect={collect} />;
}
function ReservationList({
  seller,
  collect = false,
  compact = false,
}: {
  seller: boolean;
  collect?: boolean;
  compact?: boolean;
}) {
  const [filter, setFilter] = useState("active");
  const [page, setPage] = useState(1);
  const r = useLiveResource<ReservationsPage>(
    (seller ? "/seller" : "/consumer") +
      "/claims?filter=" +
      filter +
      "&page=" +
      page,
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
          <SellerPickup id={selected} onCollected={r.reload} />
        </Modal>
      )}
    </>
  );
}
export function PickupTicket({ id }: { id: string }) {
  const r = useLiveResource<{ claim: Reservation }>(
    "/consumer/claims/" + encodeURIComponent(id),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { notify } = useDemo();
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
  async function cancel() {
    if (!confirm("Cancel this reservation? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      await marketRequest("/consumer/claims/" + c.id + "/cancel", {});
      notify("Reservation cancelled.");
      r.reload();
    } catch (e) {
      setError(message(e));
      r.reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ticket-page">
      <Link href="/orders" className="back-link">
        ← My Reservations
      </Link>
      <div className="ticket-title">
        <h1>Pickup Ticket</h1>
        <p>
          {c.moderation_cancelled
            ? "Cancelled by LastBite moderation"
            : claimStatus[c.status]}
        </p>
      </div>
      <article className="pickup-ticket">
        <div className="ticket-top">
          <Logo />
          <span className={"status " + c.status}>
            {c.moderation_cancelled
              ? "Cancelled by LastBite moderation"
              : claimStatus[c.status]}
          </span>
        </div>
        <div className="ticket-food">
          {c.snapshot.images?.[0] && (
            <img
              src={c.snapshot.images[0].thumbnail_url}
              alt={c.snapshot.title}
            />
          )}
          <div>
            <h2>{c.snapshot.title}</h2>
            <p>{c.snapshot.shop_name}</p>
            <strong>
              {c.quantity} portions · <Amount claim={c} />
            </strong>
          </div>
        </div>
        <div className="ticket-tear" />
        <div className="ticket-code">
          {c.status === "reserved" && c.pickup_code && c.qr_value ? (
            <>
              <span className="eyebrow">YOUR PICKUP CODE</span>
              <strong aria-label="Pickup code">{c.pickup_code}</strong>
              <QRCodeSVG
                value={c.qr_value}
                size={160}
                bgColor="#fff"
                fgColor="#231f1a"
              />
              <p>
                Show this ticket to the Seller. All portions are collected
                together.
              </p>
            </>
          ) : (
            <p>
              Pickup credentials are unavailable for this reservation status or
              pickup window.
            </p>
          )}
        </div>
        <div className="ticket-details">
          <div>
            <span>
              Pickup
              <strong>
                <PickupWindow claim={c} />
              </strong>
            </span>
          </div>
          <div>
            <span>
              Pickup location
              <strong>
                {c.snapshot.pickup_address}, {c.snapshot.area},{" "}
                {c.snapshot.city}
              </strong>
            </span>
          </div>
          {c.snapshot.shop_phone && (
            <div>
              <span>
                Shop contact<strong>{c.snapshot.shop_phone}</strong>
              </span>
            </div>
          )}
          <div>
            <span>
              {c.snapshot.post_type === "free"
                ? "No payment required"
                : "Pay directly to the Seller"}
              <strong>
                <Amount claim={c} />
              </strong>
            </span>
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
            <p>Ingredients: {c.snapshot.ingredients || "Not specified"}</p>
            <p>
              <strong>
                Allergens: {c.snapshot.allergens?.join(", ") || "None declared"}
              </strong>
            </p>
            <p>
              Storage: {c.snapshot.storage_type} · Consume within{" "}
              {c.snapshot.consume_within_hours} hours
            </p>
            <p>
              Original pickup: {dhakaDate(c.snapshot.pickup_start)} ·{" "}
              {dhakaTime(c.snapshot.pickup_start)}–
              {dhakaTime(c.snapshot.pickup_end)}
            </p>
          </details>
        </div>
      </article>
      {c.status === "collected" && <ClaimReview claimID={c.id} />}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="button-row">
        <button className="button outline" onClick={r.reload}>
          Refresh status
        </button>
        {c.status === "reserved" && (
          <button
            className="text-button danger-text"
            disabled={busy}
            onClick={() => void cancel()}
          >
            Cancel reservation
          </button>
        )}
      </div>
    </div>
  );
}
function SellerPickup({
  id,
  onCollected,
}: {
  id: string;
  onCollected: () => void;
}) {
  const r = useLiveResource<{ claim: Reservation }>("/seller/claims/" + id);
  const [mode, setMode] = useState("otp");
  const [value, setValue] = useState("");
  const [proof, setProof] = useState("");
  const [summary, setSummary] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);
  async function verify() {
    setBusy(true);
    setError("");
    setProof("");
    try {
      const result = await marketRequest<{
        claim: Reservation;
        confirmation_token: string;
      }>(
        "/seller/claims/" + id + "/verify",
        mode === "otp" ? { otp: value } : { qr: value },
      );
      setSummary(result.claim);
      setProof(result.confirmation_token);
      setValue("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function collect() {
    setBusy(true);
    setError("");
    try {
      await marketRequest("/seller/claims/" + id + "/collect", {
        confirmation: proof,
      });
      setProof("");
      setSummary(null);
      r.reload();
      onCollected();
    } catch (e) {
      setProof("");
      setError(message(e));
      r.reload();
    } finally {
      setBusy(false);
    }
  }
  if (r.loading && !r.data) return <p role="status">Loading reservation…</p>;
  if (r.error || !r.data)
    return <p role="alert">{r.error || "Reservation unavailable."}</p>;
  const c = r.data.claim;
  return (
    <>
      <h2>{c.snapshot.title}</h2>
      <p>
        {c.quantity} portions · <Amount claim={c} />
      </p>
      <p>
        <PickupWindow claim={c} />
      </p>
      <p>
        Status:{" "}
        <strong>
          {c.moderation_cancelled
            ? "Cancelled by LastBite moderation"
            : claimStatus[c.status]}
        </strong>
      </p>
      {c.status === "reserved" &&
        (proof && summary ? (
          <section className="notice">
            <div>
              <h3>Confirm food handover</h3>
              <p>
                {summary.snapshot.title} · {summary.quantity} portions ·{" "}
                <Amount claim={summary} />
              </p>
              <p>
                Confirm only after handing over all portions. This records
                collection, not electronic payment processing.
              </p>
              <button
                className="button"
                disabled={busy}
                onClick={() => void collect()}
              >
                Confirm handover
              </button>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => {
                  setProof("");
                  setSummary(null);
                }}
              >
                Verify again
              </button>
            </div>
          </section>
        ) : (
          <>
            <label className="field">
              Verification method
              <select
                aria-label="Verification method"
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setCamera(false);
                  setError("");
                  setValue("");
                  setProof("");
                }}
              >
                <option value="otp">Manual pickup code</option>
                <option value="qr">QR credential</option>
              </select>
            </label>
            <label className="field">
              {mode === "otp" ? "Six-digit pickup code" : "QR credential"}
              <input
                type="text"
                autoComplete="off"
                inputMode={mode === "otp" ? "numeric" : "text"}
                maxLength={mode === "otp" ? 6 : 127}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                disabled={busy}
              />
            </label>
            {mode === "qr" && (
              <button
                className="button outline"
                type="button"
                onClick={() => {
                  setError("");
                  setCamera(!camera);
                }}
              >
                {camera ? "Stop camera" : "Scan QR with camera"}
              </button>
            )}
            {camera && (
              <QRScanner
                onRead={(qr) => {
                  setValue(qr);
                  setMode("qr");
                  setCamera(false);
                }}
                onError={setError}
              />
            )}
            <button
              className="button"
              disabled={busy || !value}
              onClick={() => void verify()}
            >
              {busy ? "Verifying…" : "Verify pickup"}
            </button>
          </>
        ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
function QRScanner({
  onRead,
  onError,
}: {
  onRead: (value: string) => void;
  onError: (value: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const read = useRef(onRead);
  const fail = useRef(onError);
  useEffect(() => {
    read.current = onRead;
    fail.current = onError;
  }, [onRead, onError]);
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    type Detector = {
      detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
    };
    const DetectorClass = (
      globalThis as unknown as {
        BarcodeDetector?: new (options: { formats: string[] }) => Detector;
      }
    ).BarcodeDetector;
    async function start() {
      if (!DetectorClass || !navigator.mediaDevices?.getUserMedia) {
        fail.current(
          "Camera QR scanning is unavailable. Enter the manual pickup code instead.",
        );
        return;
      }
      try {
        const detector = new DetectorClass({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
        async function scan() {
          if (stopped) return;
          try {
            if (video.current && video.current.readyState >= 2) {
              const found = await detector.detect(video.current);
              if (found[0]) {
                read.current(found[0].rawValue);
                return;
              }
            }
          } catch {}
          timer = setTimeout(() => void scan(), 300);
        }
        void scan();
      } catch {
        fail.current(
          "Unable to access the camera. Enter the manual pickup code instead.",
        );
      }
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <video
      ref={video}
      playsInline
      muted
      className="pickup-camera"
      aria-label="QR camera preview"
    />
  );
}
