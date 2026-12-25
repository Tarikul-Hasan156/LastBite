"use client";
/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Package } from "lucide-react";
import type { Reservation } from "@/lib/claims";
import { pickupWindowLabel } from "@/lib/market";
import { ReservationAmount, ReservationStatus } from "./reservation-ui";
export type SellerClaim = Reservation & {
  attempts?: number;
  collected_at?: string | null;
  cancelled_at?: string | null;
  no_show_at?: string | null;
};
export function sellerMoment(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Not recorded";
  return (
    new Date(value).toLocaleString("en-US", {
      timeZone: "Asia/Dhaka",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }) + " (Dhaka)"
  );
}
export function SFPanel({
  title,
  Icon,
  children,
  className = "",
}: {
  title: string;
  Icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"sf-panel panel " + className}>
      <h2>
        {Icon && <Icon aria-hidden="true" size={20} />} {title}
      </h2>
      {children}
    </section>
  );
}
export function SFInfo({
  label,
  children,
  Icon,
}: {
  label: string;
  children: ReactNode;
  Icon: LucideIcon;
}) {
  return (
    <div className="sf-info">
      <Icon size={19} aria-hidden="true" />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
export function SellerFoodSummary({ claim: c }: { claim: SellerClaim }) {
  const image = c.snapshot.images?.[0];
  return (
    <div className="sf-food-summary">
      {image ? (
        <img src={image.thumbnail_url || image.url} alt={c.snapshot.title} />
      ) : (
        <div className="sf-no-photo">
          <Package aria-hidden="true" />
          <span>No photo</span>
        </div>
      )}
      <div>
        <span className="sf-offer">
          {c.snapshot.post_type === "free" ? "Free" : "Sell"}
        </span>
        <h2>{c.snapshot.title}</h2>
        <p>{c.snapshot.shop_name}</p>
        <strong>
          {c.quantity} {c.quantity === 1 ? "portion" : "portions"} ·{" "}
          <ReservationAmount claim={c} />
        </strong>
      </div>
    </div>
  );
}
export function SellerClaimStatus({ claim }: { claim: SellerClaim }) {
  return <ReservationStatus claim={claim} />;
}
export function SellerPickupTime({ claim }: { claim: SellerClaim }) {
  return <>{pickupWindowLabel(claim.pickup_start, claim.pickup_end)}</>;
}
export function SellerAddress({ claim }: { claim: SellerClaim }) {
  return (
    <>
      {[claim.snapshot.pickup_address, claim.snapshot.area, claim.snapshot.city]
        .filter(Boolean)
        .join(", ")}
    </>
  );
}
