"use client";
import { useEffect } from "react";
import { useResource, FoodPost } from "./market";
export type Reservation = {
  reference?: string;
  id: string;
  post_id: string;
  seller_id: string;
  quantity: number;
  unit_price: string;
  total_price: string;
  status: string;
  moderation_cancelled: boolean;
  snapshot: FoodPost & {
    quantity: number;
    total_price: string;
    shop_phone: string;
  };
  pickup_start: string | null;
  pickup_end: string | null;
  reserved_at: string;
  verification_locked_until?: string | null;
  pickup_code?: string;
  qr_value?: string;
  cancel_without_penalty: boolean;
  material_change_post_version: number | null;
};
export type ReservationsPage = {
  items: Reservation[];
  total: number;
  page: number;
  limit: number;
};
export const claimStatus: Record<string, string> = {
  reserved: "Reserved",
  collected: "Collected",
  cancelled: "Cancelled",
  no_show: "Missed Pickup",
  expired: "Expired",
  cancelled_by_provider: "Cancelled by Seller",
  cancelled_due_to_edit: "Cancelled After Update",
};
export function useLiveResource<T>(path: string) {
  const resource = useResource<T>(path);
  const { reload } = resource;
  useEffect(() => {
    const timer = setInterval(reload, 30000);
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);
  return resource;
}
