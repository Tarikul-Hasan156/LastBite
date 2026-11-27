"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRef, useState } from "react";
import {
  Flag,
  Store,
  MapPin,
  ShieldCheck,
  Home,
  ArrowLeft,
  ImageIcon,
} from "lucide-react";
import { useAuth, ApiError } from "@/lib/auth";
import { marketRequest } from "@/lib/market";
import { Badge, Modal } from "./ui";
import { RecordReference } from "./record-reference";
export type ReportSummary = {
  title: string;
  shopName?: string;
  image?: string;
  verified?: boolean;
  city?: string;
  area?: string;
  sellerID?: string;
  postID?: string;
};
const foodReasons = [
  "Incorrect information",
  "Unsafe or suspicious food",
  "Spam or duplicate listing",
  "Inappropriate photo",
  "Other",
];
const sellerReasons = [
  "Fraud or suspicious activity",
  "Abusive behavior",
  "Fake shop or misleading identity",
  "Policy violation",
  "Spam",
  "Other",
];
export function ReportAction({
  targetID,
  targetType,
  ownerID,
  summary,
}: {
  targetID: string;
  targetType: "post" | "user";
  ownerID: string;
  summary?: ReportSummary;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  if (user?.role === "admin" || String(user?.id) === ownerID) return null;
  return (
    <>
      <button className="text-button" onClick={() => setOpen(true)}>
        {targetType === "post" ? "Report food post" : "Report Seller"}
      </button>
      {open && (
        <ReportForm
          key={`${targetType}:${targetID}`}
          targetID={targetID}
          targetType={targetType}
          summary={summary}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
function ReportForm({
  targetID,
  targetType,
  summary,
  close,
}: {
  targetID: string;
  targetType: "post" | "user";
  summary?: ReportSummary;
  close: () => void;
}) {
  const { user } = useAuth();
  const [reason, setReason] = useState(""),
    [detail, setDetail] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState<{ id?: string;reference?:string } | null>(null);
  const lock = useRef(false);
  const food = targetType === "post";
  const limit = Math.max(0, 100 - Array.from(reason).length - 2);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || !reason) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await marketRequest<{ id?: string; status?: string;reference?:string }>(
        "/reports",
        {
          target_type: targetType,
          target_id: targetID,
          reason: reason + (detail.trim() ? ": " + detail.trim() : ""),
        },
      );
      if (result.status !== "open")
        throw new Error(
          "Unable to confirm submission. Check before trying again.",
        );
      setDone({
        id: result.id && /^[1-9]\d*$/.test(result.id) ? result.id : undefined,
        reference:result.reference,
      });
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === "REPORT_ALREADY_OPEN"
          ? "You already have an active report for this item. No new report was created."
          : e instanceof ApiError && e.status > 0 && e.status < 500
            ? e.message
            : "Submission could not be confirmed. It may have been received. There is no automatic retry; an existing open report prevents duplicates.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      trapFocus
      className={`rl-report ${food ? "rl-report-food" : "rl-report-seller"} ${done ? "rl-report-done" : ""}`}
      title={
        done ? "Report confirmation" : food ? "Report food" : "Report seller"
      }
      onClose={() => {
        if (!lock.current) close();
      }}
    >
      {done ? (
        <section className="rl-report-confirm">
          <ShieldCheck className="rl-shield" aria-hidden="true" />
          <h2>Report submitted</h2>
          <p>
            Your report has been received and will be reviewed by the LastBite
            team.
          </p>
          <dl>
            <div>
              <dt>Report type</dt>
              <dd>{food ? "Food report" : "Seller report"}</dd>
            </div>
            {done.id && (
              <div>
                <dt>Reference number</dt>
                  <dd>{done.reference?<RecordReference value={done.reference} label="Report reference"/>:<>#{done.id}</>}</dd>
              </div>
            )}
          </dl>
          <div className="button-row">
            {food && summary?.postID && (
              <button className="button outline" onClick={close}>
                <ArrowLeft />
                Back to food
              </button>
            )}
            {summary?.sellerID && (
              <Link
                className="button outline"
                href={`/shops/seller/${summary.sellerID}`}
                onClick={close}
              >
                <Store />
                Back to shop
              </Link>
            )}
            <Link className="button" href="/" onClick={close}>
              <Home />
              Go to home
            </Link>
          </div>
        </section>
      ) : !user ? (
        <p>
          <Link href="/login">Sign in</Link> with a verified account to submit a
          report.
        </p>
      ) : (
        <>
          <div className="rl-report-summary">
            {summary?.image ? (
              <img src={summary.image} alt="" referrerPolicy="no-referrer" />
            ) : (
              <ImageIcon aria-hidden="true" />
            )}
            <div>
              <h3>
                {summary?.title || (food ? "Food post" : "Seller")}
                {!food && summary?.verified && <Badge />}
              </h3>
              {summary?.shopName && (
                <p>
                  <Store />
                  {summary.shopName}
                  {food && summary.verified && <Badge />}
                </p>
              )}
              {(summary?.city || summary?.area) && (
                <p>
                  <MapPin />
                  {[summary.area, summary.city].filter(Boolean).join(", ")}
                </p>
              )}
            </div>
          </div>
          <h3>
            {food ? "Why are you reporting this food?" : "Report this seller"}
          </h3>
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              <legend className="sr-only">Reason for reporting</legend>
              <div className="rl-reasons">
                {(food ? foodReasons : sellerReasons).map((v) => (
                  <label key={v} className={reason === v ? "selected" : ""}>
                    <input
                      type="radio"
                      name="report-reason"
                      value={v}
                      checked={reason === v}
                      onChange={() => {
                        setReason(v);
                        setDetail("");
                      }}
                      required
                    />
                    <span>{v}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Comments (optional)
              <textarea
                value={detail}
                disabled={busy || !reason}
                maxLength={limit}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="Add details that can help us review this report."
              />
            </label>
            <small className="rl-count">
              {Array.from(detail).length} / {limit} · Reason and comments share
              the existing 100-character limit.
            </small>
            <p className="rl-report-privacy">
              <Flag />
              Your identity stays private. Reporting does not automatically hide
              food or suspend a seller.
            </p>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="button-row">
              <button
                type="button"
                className="button outline"
                disabled={busy}
                onClick={close}
              >
                Cancel
              </button>
              <button className="button" disabled={busy || !reason}>
                {busy ? "Submitting…" : "Submit report"}
              </button>
            </div>
          </form>
        </>
      )}
    </Modal>
  );
}
