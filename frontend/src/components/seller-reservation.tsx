"use client";
import { RecordReference } from "./record-reference";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Info,
  MapPin,
  Package,
  CreditCard,
  Clock,
  Utensils,
  ScanLine,
  CheckCircle2,
  ShieldCheck,
  LockKeyhole,
  Camera,
  RefreshCw,
  HandHelping,
  TriangleAlert,
  X,
} from "lucide-react";
import { useLiveResource } from "@/lib/claims";
import { marketRequest, pickupWindowLabel } from "@/lib/market";
import { ApiError } from "@/lib/auth";
import { Modal } from "./ui";
import { QRScanner } from "./pickup-scanner";
import { useSellerWorkspace } from "./seller-workspace";
import {
  SFPanel,
  SFInfo,
  SellerFoodSummary,
  SellerClaimStatus,
  SellerPickupTime,
  SellerAddress,
  sellerMoment,
  type SellerClaim,
} from "./seller-ui";
import { ReservationAmount, reservationStatus } from "./reservation-ui";
type Proof = { token: string; expires: number };
export function SellerReservationPage({
  id,
  verify = false,
  onCollected,
}: {
  id: string;
  verify?: boolean;
  onCollected?: () => void;
}) {
  if (!/^\d+$/.test(id))
    return (
      <div className="sf-panel">
        <h1>Reservation unavailable</h1>
        <Link className="button" href="/seller/orders">
          Back to reservations
        </Link>
      </div>
    );
  return (
    <SellerClaimController
      key={id + (verify ? ":verify" : ":details")}
      id={id}
      verify={verify}
      onCollected={onCollected}
    />
  );
}
function SellerClaimController({
  id,
  verify,
  onCollected,
}: {
  id: string;
  verify: boolean;
  onCollected?: () => void;
}) {
  const r = useLiveResource<{ claim: SellerClaim }>(
    "/seller/claims/" + encodeURIComponent(id),
  );
  const { profile } = useSellerWorkspace();
  const [confirmed, setConfirmed] = useState<SellerClaim | null>(null);
  const [stage, setStage] = useState<
      "details" | "verify" | "verified" | "handover" | "success"
    >(verify ? "verify" : "details"),
    [mode, setMode] = useState("otp"),
    [value, setValue] = useState(""),
    [proof, setProof] = useState<Proof | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [errorCode, setErrorCode] = useState(""),
    [camera, setCamera] = useState(false),
    [confirming, setConfirming] = useState(false),
    [syncRequired, setSyncRequired] = useState(false),
    [now, setNow] = useState(() => Date.now());
  const flight = useRef(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const c = stage === "success" && confirmed ? confirmed : r.data?.claim;
  const locked =
    !!c?.verification_locked_until &&
    Date.parse(c.verification_locked_until) > now;
  const lockedSeconds =
    Math.max(
      0,
      Math.ceil((Date.parse(c?.verification_locked_until || "") - now) / 1000),
    ) || 0;
  const inWindow =
    !!c?.pickup_start &&
    !!c.pickup_end &&
    Date.parse(c.pickup_start) <= now &&
    Date.parse(c.pickup_end) > now;
  const eligible =
    c?.status === "reserved" &&
    inWindow &&
    profile?.verification_status === "approved";
  const proofValid =
    !!proof && proof.expires > now && eligible && !locked && !syncRequired;
  async function current() {
    const fresh = await marketRequest<{ claim: SellerClaim }>(
      "/seller/claims/" + id,
    );
    if (fresh.claim.id !== id) throw Error("Reservation unavailable.");
    r.setData(fresh);
    setSyncRequired(false);
    return fresh.claim;
  }
  async function refresh() {
    setProof(null);
    setCamera(false);
    setSyncRequired(true);
    setError("");
    setErrorCode("");
    try {
      await current();
      if (stage !== "details" && stage !== "success") setStage("verify");
    } catch {
      setError(
        "Unable to refresh reservation status. Refresh again before continuing.",
      );
    }
  }
  async function verifyPickup() {
    if (flight.current || !eligible || locked || syncRequired) return;
    if (mode === "otp" && !/^\d{6}$/.test(value)) return;
    if (mode === "qr" && !value.trim()) return;
    flight.current = true;
    setBusy(true);
    setError("");
    setErrorCode("");
    setProof(null);
    setCamera(false);
    try {
      const result = await marketRequest<{
        claim: SellerClaim;
        confirmation_token: string;
        confirmation_expires_at: string;
      }>(
        "/seller/claims/" + id + "/verify",
        mode === "otp" ? { otp: value } : { qr: value },
      );
      setValue("");
      if (
        result.claim.id !== id ||
        result.claim.status !== "reserved" ||
        typeof result.confirmation_token !== "string" ||
        result.confirmation_token.length !== 43 ||
        !Number.isFinite(Date.parse(result.confirmation_expires_at)) ||
        Date.parse(result.confirmation_expires_at) <= Date.now()
      )
        throw Error(
          "Verification confirmation is unavailable. Refresh and verify again.",
        );
      r.setData({ claim: result.claim });
      setProof({
        token: result.confirmation_token,
        expires: Date.parse(result.confirmation_expires_at),
      });
      setStage("verified");
    } catch (e) {
      setValue("");
      setErrorCode(e instanceof ApiError ? e.code : "REQUEST_FAILED");
      setError(
        e instanceof Error ? e.message : "Verification failed. Try again.",
      );
      setSyncRequired(true);
      try {
        await current();
      } catch {
        setError(
          "Unable to confirm the current verification state. Refresh status before retrying.",
        );
      }
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  async function collect() {
    if (flight.current || !proofValid || !proof) return;
    flight.current = true;
    setBusy(true);
    setError("");
    setErrorCode("");
    setCamera(false);
    try {
      const result = await marketRequest<{ claim: SellerClaim }>(
        "/seller/claims/" + id + "/collect",
        { confirmation: proof.token },
      );
      if (result.claim.id !== id || result.claim.status !== "collected")
        throw Error("Collection response requires status reconciliation.");
      r.setData(result);
      setConfirmed(result.claim);
      setProof(null);
      setStage("success");
      onCollected?.();
    } catch (e) {
      setProof(null);
      setSyncRequired(true);
      try {
        const fresh = await current();
        if (fresh.status === "collected") {
          setConfirmed(fresh);
          setStage("success");
          setError("Collection is confirmed. Status refreshed.");
          onCollected?.();
        } else {
          setStage("verify");
          setError(
            e instanceof ApiError
              ? e.message
              : "Handover was not confirmed. Current status was refreshed; verify again before retrying.",
          );
        }
      } catch {
        setStage("verify");
        setError(
          "Unable to reconcile the handover request. Refresh status before trying again.",
        );
      }
    } finally {
      setConfirming(false);
      flight.current = false;
      setBusy(false);
    }
  }
  if (r.loading && !r.data) return <p role="status">Loading reservation…</p>;
  if (r.error || !c)
    return (
      <div className="sf-panel">
        <h1>Reservation unavailable</h1>
        <p role="alert">{r.error || "Reservation not found."}</p>
        <Link className="button" href="/seller/orders">
          Back to reservations
        </Link>
      </div>
    );
  const events = [
    { at: c.reserved_at, label: "Reservation placed" },
    ...(c.collected_at ? [{ at: c.collected_at, label: "Collected" }] : []),
    ...(c.cancelled_at
      ? [{ at: c.cancelled_at, label: reservationStatus(c) }]
      : []),
    ...(c.no_show_at ? [{ at: c.no_show_at, label: "No-show recorded" }] : []),
  ];
  const details = (
    <>
      <div className="sf-details-top">
        <SFPanel title="Reserved food" Icon={Package}>
          <SellerFoodSummary claim={c} />
          {c.snapshot.description && (
            <p className="sf-muted">{c.snapshot.description}</p>
          )}
        </SFPanel>
        <SFPanel title="Reservation Status">
          <SellerClaimStatus claim={c} />
          <p
            className={
              "sf-state-note " + (c.status === "reserved" ? "success" : "")
            }
          >
            {c.status === "reserved"
              ? "Pickup is scheduled. Verify pickup, then confirm physical handover."
              : "This reservation is read-only. No further handover is available."}
          </p>
          {c.status === "reserved" && (
            <Link
              className="button"
              href={"/seller/reservations/" + id + "/verify"}
            >
              <ScanLine size={18} />
              Verify Pickup (Scan QR / Enter Code)
            </Link>
          )}
          <Link className="button outline" href={"/seller/edit/" + c.post_id}>
            Manage food post
          </Link>
          <p className="sf-muted">
            Manage listing availability and cancellations from My Posts.
          </p>
        </SFPanel>
      </div>
      <div className="sf-details-grid">
        <SFPanel title="Reservation Summary" Icon={ClipboardList}>
          <dl>
            <SFInfo label="Reservation reference" Icon={Package}>
              #{c.id}
            </SFInfo>
            <SFInfo label="Reserved quantity" Icon={Package}>
              {c.quantity} {c.quantity === 1 ? "portion" : "portions"}
            </SFInfo>
            <SFInfo label="Original amount" Icon={CreditCard}>
              <ReservationAmount claim={c} />
            </SFInfo>
            <SFInfo label="Reserved at" Icon={Clock}>
              {sellerMoment(c.reserved_at)}
            </SFInfo>
          </dl>
        </SFPanel>
        <SFPanel title="Pickup Information" Icon={MapPin}>
          <dl>
            <SFInfo label="Current pickup window" Icon={CalendarDays}>
              <SellerPickupTime claim={c} />
            </SFInfo>
            <SFInfo label="Pickup location" Icon={MapPin}>
              <SellerAddress claim={c} />
            </SFInfo>
          </dl>
        </SFPanel>
        <SFPanel title="Order Timeline" Icon={Clock}>
          <ol className="sf-timeline">
            {events.map((event, index) => (
              <li key={event.label + index}>
                <CheckCircle2 aria-hidden="true" />
                <div>
                  <strong>{event.label}</strong>
                  <time dateTime={event.at}>{sellerMoment(event.at)}</time>
                </div>
              </li>
            ))}
          </ol>
          <p className="sf-muted">
            Current status: {reservationStatus(c)}. Only recorded lifecycle
            timestamps are shown.
          </p>
        </SFPanel>
        <SFPanel title="Additional Food Information" Icon={Info}>
          <dl>
            <SFInfo label="Food category" Icon={Utensils}>
              {c.snapshot.category?.replaceAll("_", " ") || "Not specified"}
            </SFInfo>
            <SFInfo label="Storage" Icon={Package}>
              {c.snapshot.storage_type?.replaceAll("_", " ") || "Not specified"}
            </SFInfo>
            <SFInfo label="Consume within" Icon={Clock}>
              {c.snapshot.consume_within_hours} hours
            </SFInfo>
            <SFInfo label="Ingredients" Icon={Utensils}>
              {c.snapshot.ingredients || "Not specified"}
            </SFInfo>
            <SFInfo label="Allergens" Icon={Info}>
              {c.snapshot.allergens?.join(", ") || "None declared"}
            </SFInfo>
            <SFInfo label="Original pickup" Icon={CalendarDays}>
              {pickupWindowLabel(
                c.snapshot.pickup_start,
                c.snapshot.pickup_end,
              )}
            </SFInfo>
          </dl>
        </SFPanel>
      </div>
    </>
  );
  return (
    <div className="sf-reservation-detail">
      <nav className="sf-breadcrumb" aria-label="Breadcrumb">
        <Link href="/seller">Seller Workspace</Link>
        <span>›</span>
        <Link href="/seller/orders">Reservations</Link>
        <span>›</span>
        <span>
          {stage === "details" ? "Reservation Details" : "Pickup & Handover"}
        </span>
      </nav>
      <header className="sf-page-heading">
        <div>
          <h1>
            {stage === "details"
              ? "Reservation Details"
              : stage === "handover"
                ? "Food Handover"
                : stage === "success"
                  ? "Food Handover"
                  : "Pickup Verification"}
          </h1>
            <RecordReference value={c.reference} label="Reservation reference"/>
          <p>
            {stage === "details"
              ? "View reservation information and manage pickup."
              : "Verify the reservation before handing over all reserved portions."}
          </p>
        </div>
        <Link className="button outline small" href="/seller/orders">
          <ArrowLeft size={17} />
          Back to reservations
        </Link>
      </header>
      {stage === "details" ? (
        details
      ) : stage === "success" ? (
        <div className="sf-result sf-panel sf-handover-success">
          <div className="sf-result-symbol success">
            <CheckCircle2 />
          </div>
          <h2>Food Handed Over Successfully!</h2>
          <p>The reservation has been marked Collected.</p>
          <SellerClaimStatus claim={c} />
          <p>Collected at: {sellerMoment(c.collected_at)}</p>
          <SellerFoodSummary claim={c} />
          <Link className="button" href="/seller/orders">
            Back to Seller Orders
          </Link>
        </div>
      ) : c.status !== "reserved" ? (
        <div className="sf-result sf-panel">
          <Info className="sf-result-icon" />
          <h2>Reservation is {reservationStatus(c)}</h2>
          <p>This reservation cannot be verified or collected again.</p>
          <SellerFoodSummary claim={c} />
          <Link className="button outline" href={"/seller/reservations/" + id}>
            View reservation details
          </Link>
        </div>
      ) : stage === "verified" ? (
        <div className="sf-result sf-panel">
          <div className="sf-result-symbol success">
            <ShieldCheck />
          </div>
          <h2>Pickup Verified</h2>
          <p>
            The reservation is still Reserved. Verification does not mark food
            Collected.
          </p>
          <SellerFoodSummary claim={c} />
          {!proofValid && (
            <p role="alert" className="form-error">
              Verification expired or this reservation changed. Verify again.
            </p>
          )}
          <button
            className="button"
            disabled={!proofValid}
            onClick={() => setStage("handover")}
          >
            <HandHelping size={19} />
            Continue to handover
          </button>
          <button
            className="button outline"
            onClick={() => {
              setProof(null);
              setStage("verify");
            }}
          >
            Verify again
          </button>
        </div>
      ) : stage === "handover" ? (
        <div className="sf-handover sf-panel">
          <div className="sf-handover-title">
            <HandHelping />
            <div>
              <h2>Food Handover</h2>
              <p>
                Review the reservation and confirm actual physical handover.
              </p>
            </div>
          </div>
          <div className="sf-reservation-banner">
            <CalendarDays />
            <div>
              <strong>Reservation #{c.id}</strong>
              <RecordReference value={c.reference} label="Reservation reference" />
              <small>Booked on {sellerMoment(c.reserved_at)}</small>
            </div>
            <SellerClaimStatus claim={c} />
          </div>
          <SellerFoodSummary claim={c} />
          <dl>
            <SFInfo label="Reserved quantity" Icon={Package}>
              {c.quantity} {c.quantity === 1 ? "portion" : "portions"}
            </SFInfo>
            <SFInfo label="Original amount" Icon={CreditCard}>
              <ReservationAmount claim={c} />
            </SFInfo>
            <SFInfo label="Pickup time" Icon={CalendarDays}>
              <SellerPickupTime claim={c} />
            </SFInfo>
            <SFInfo label="Pickup location" Icon={MapPin}>
              <SellerAddress claim={c} />
            </SFInfo>
          </dl>
          <p className="sf-state-note success">
            <Info />
            Hand over the full reserved quantity together. Sell payments are
            handled directly at pickup; this action records handover, not
            electronic payment.
          </p>
          {!proofValid && (
            <p role="alert" className="form-error">
              Verification expired or this reservation changed. Verify again
              before confirming.
            </p>
          )}
          <div className="sf-flow-actions">
            <button
              className="button outline"
              disabled={busy}
              onClick={() => {
                setProof(null);
                setStage("verify");
              }}
            >
              Back to verification
            </button>
            <button
              className="button"
              disabled={!proofValid || busy}
              onClick={() => setConfirming(true)}
            >
              <HandHelping size={20} />
              Confirm handover
            </button>
          </div>
        </div>
      ) : (
        <div className="sf-verification-grid">
          <SFPanel title="Reservation Details" Icon={Package}>
            <SellerFoodSummary claim={c} />
            <SellerClaimStatus claim={c} />
            <dl>
              <SFInfo label="Reservation reference" Icon={Package}>
                #{c.id}
              </SFInfo>
              <SFInfo label="Reserved quantity" Icon={Package}>
                {c.quantity} {c.quantity === 1 ? "portion" : "portions"}
              </SFInfo>
              <SFInfo label="Original amount" Icon={CreditCard}>
                <ReservationAmount claim={c} />
              </SFInfo>
              <SFInfo label="Pickup time" Icon={CalendarDays}>
                <SellerPickupTime claim={c} />
              </SFInfo>
              <SFInfo label="Pickup location" Icon={MapPin}>
                <SellerAddress claim={c} />
              </SFInfo>
            </dl>
            <p className="sf-state-note success">
              <Info />
              Verify the customer using their six-digit pickup code or their QR
              from LastBite. Verification never records collection
              automatically.
            </p>
          </SFPanel>
          <section
            className="sf-panel sf-verification-controls"
            aria-label="Pickup verification controls"
          >
            <div
              className="sf-method-tabs"
              role="group"
              aria-label="Verification method"
            >
              <button
                aria-pressed={mode === "otp"}
                disabled={busy}
                onClick={() => {
                  setMode("otp");
                  setValue("");
                  setCamera(false);
                  setError("");
                  setErrorCode("");
                }}
              >
                <Package size={17} />
                Enter OTP
              </button>
              <button
                aria-pressed={mode === "qr"}
                disabled={busy}
                onClick={() => {
                  setMode("qr");
                  setValue("");
                  setCamera(false);
                  setError("");
                  setErrorCode("");
                }}
              >
                <ScanLine size={18} />
                Scan QR
              </button>
            </div>
            {busy ? (
              <div className="sf-result" role="status">
                <RefreshCw className="sf-result-icon sf-spin" />
                <h2>Verifying pickup…</h2>
                <p>Please wait while we verify the reservation.</p>
              </div>
            ) : locked ? (
              <div className="sf-result sf-locked">
                <LockKeyhole className="sf-result-icon" />
                <h2>Verification temporarily locked</h2>
                <p>
                  Too many incorrect attempts. Switching methods does not reset
                  the shared lock.
                </p>
                <strong>
                  Try again in {Math.floor(lockedSeconds / 60)}:
                  {String(lockedSeconds % 60).padStart(2, "0")}
                </strong>
              </div>
            ) : !eligible ? (
              <div className="sf-result">
                <Clock className="sf-result-icon" />
                <h2>Pickup is unavailable</h2>
                <p>
                  {profile?.verification_status !== "approved"
                    ? "Seller approval is required for pickup verification."
                    : !c.pickup_end || Date.parse(c.pickup_end) <= now
                      ? "The pickup window has ended. Refresh status for the current reservation outcome."
                      : "Pickup has not started. Verify only during the current operational window."}
                </p>
              </div>
            ) : errorCode === "INVALID_PICKUP_CREDENTIAL" ? (
              <div className="sf-result sf-invalid">
                <X className="sf-result-icon" />
                <h2>Invalid pickup code</h2>
                <p role="alert">{error}</p>
                <strong>Attempts: {c.attempts ?? 0} of 5</strong>
                <button
                  className="button outline"
                  onClick={() => {
                    setError("");
                    setErrorCode("");
                  }}
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                {mode === "otp" ? (
                  <label className="sf-otp-label">
                    Enter six-digit pickup code
                    <div className="sf-otp">
                      <input
                        aria-label="Six-digit pickup code"
                        aria-describedby="sf-code-help"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={6}
                        pattern="[0-9]{6}"
                        value={value}
                        onChange={(e) =>
                          setValue(e.target.value.replace(/\D/g, ""))
                        }
                        disabled={busy || syncRequired}
                      />
                      <div className="sf-otp-cells" aria-hidden="true">
                        {Array.from({ length: 6 }, (_, i) => (
                          <span key={i}>{value[i] || ""}</span>
                        ))}
                      </div>
                    </div>
                  </label>
                ) : (
                  <div className="sf-qr-entry">
                    <label>
                      QR credential
                      <input
                        type="password"
                        autoComplete="off"
                        maxLength={127}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        disabled={busy || syncRequired}
                      />
                    </label>
                    <button
                      className="button outline"
                      disabled={busy || syncRequired}
                      onClick={() => {
                        setError("");
                        setErrorCode("");
                        setCamera(!camera);
                      }}
                    >
                      <Camera size={19} />
                      {camera ? "Stop camera" : "Scan QR with camera"}
                    </button>
                    {camera && (
                      <QRScanner
                        onRead={(qr) => {
                          setValue(qr);
                          setCamera(false);
                        }}
                        onError={(text) => {
                          setError(text);
                          setCamera(false);
                        }}
                      />
                    )}
                  </div>
                )}
                <p id="sf-code-help" className="sf-muted">
                  Use the code or QR on the Consumer’s private pickup ticket.
                </p>
                <div className="sf-attempts">
                  <span>
                    <ShieldCheck size={16} />
                    Attempts: {c.attempts ?? 0} of 5
                  </span>
                  <span>
                    <Clock size={16} />
                    Shared lockout: 15 minutes
                  </span>
                </div>
                <button
                  className="button sf-verify-button"
                  disabled={
                    busy ||
                    syncRequired ||
                    (mode === "otp" ? !/^\d{6}$/.test(value) : !value.trim())
                  }
                  onClick={() => void verifyPickup()}
                >
                  <CheckCircle2 size={19} />
                  {busy ? "Verifying…" : "Verify pickup"}
                </button>
              </>
            )}
            <div className="sf-flow-actions">
              <Link
                className="button outline"
                href={"/seller/reservations/" + id}
              >
                <X size={16} />
                Back to reservation
              </Link>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void refresh()}
              >
                <RefreshCw size={16} />
                Refresh status
              </button>
            </div>
          </section>
        </div>
      )}
      {error && errorCode !== "INVALID_PICKUP_CREDENTIAL" && (
        <div
          className={
            "sf-state-note " + (stage === "success" ? "success" : "error")
          }
          role={stage === "success" ? "status" : "alert"}
        >
          <TriangleAlert aria-hidden="true" />
          {error}
        </div>
      )}
      {confirming && (
        <Modal
          title="Confirm Food Handover?"
          className="sf-handover-confirm"
          onClose={() => {
            if (!busy) setConfirming(false);
          }}
        >
          <div className="sf-result-symbol">
            <HandHelping />
          </div>
          <p>
            Have you physically handed over all {c.quantity}{" "}
            {c.quantity === 1 ? "portion" : "portions"} of{" "}
            <strong>{c.snapshot.title}</strong>?
          </p>
          <p className="sf-muted">
            This will mark the reservation Collected. All reserved portions are
            handed over together.
          </p>
          <div className="sf-flow-actions">
            <button
              className="button outline"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Back
            </button>
            <button
              className="button"
              disabled={busy || !proofValid}
              onClick={() => void collect()}
            >
              {busy ? "Confirming…" : "Yes, confirm handover"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
