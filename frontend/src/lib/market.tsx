"use client";
import { useEffect, useState, useCallback } from "react";
import { authRequest, ApiError, currentSession } from "./auth";
import type { Food } from "./data";
import { usePublicSeed } from "./public-data";
export type SellerProfile = {
  reference?: string;
  user_id: string;
  shop_name: string;
  address: string;
  city: string;
  area: string;
  shop_phone: string;
  verification_status: "pending" | "approved" | "rejected";
  rejection_reason?: string;
  verified_at?: string;
};
export type FoodImage = {
  id: string;
  post_id: string;
  url: string;
  thumbnail_url: string;
  mime_type: string;
  width: number;
  height: number;
  sort_order: number;
};
export type FoodPost = {
  produce?: string;
  freshness?: {
    produce: string;
    label: string;
    confidence: number;
    notice: string;
  };
  reference?: string;
  id: string;
  seller_id: string;
  seller_verified?: boolean;
  title: string;
  description: string;
  category: string;
  post_type: "sell" | "free" | "";
  unit_price: string | null;
  total_quantity: number;
  remaining_quantity: number;
  max_per_user: number;
  pickup_start: string | null;
  pickup_end: string | null;
  cooked_at: string | null;
  consume_within_hours: number;
  consume_by?: string | null;
  storage_type: string;
  ingredients: string;
  allergens: string[];
  status: string;
  version: number;
  pickup_address: string;
  city: string;
  area: string;
  material_edited_at: string | null;
  shop_name: string;
  rating: string | null;
  images: FoodImage[];
  warnings: string[];
};
export type PostPage = {
  items: FoodPost[];
  total: number;
  page: number;
  limit: number;
};
export type Application = SellerProfile & {
  name: string;
  email: string;
  documents: {
    id: string;
    document_type: string;
    mime_type: string;
    size_bytes: number;
    download_url: string;
  }[];
};
export async function marketRequest<T>(
  path: string,
  body?: unknown,
  method?: string,
  headers: Record<string, string> = {},
): Promise<T> {
  try {
    return await authRequest<T>(path, body, method, 0, headers);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    await currentSession();
    return authRequest<T>(path, body, method, 0, headers);
  }
}
export function useResource<T>(path: string | null) {
  const seed = usePublicSeed<T>(path);
  const [data, setData] = useState<T | null>(seed ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!seed);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    if (!path) return;
    void Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        setError("");
      }
    });
    marketRequest<T>(path)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "Unable to load this page.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, revision]);
  return { data, error, loading: path !== null && loading, reload, setData };
}
export function dhakaTime(value: string | null) {
  return value
    ? new Date(value)
        .toLocaleTimeString("en-GB", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
        .toUpperCase()
    : "";
}
export function dhakaDate(value: string | null) {
  return value
    ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" })
    : "";
}
// Include the end date when a valid operational window crosses a Dhaka date.
export function pickupWindowLabel(start: string | null, end: string | null) {
  if (
    !start ||
    !end ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    Date.parse(end) <= Date.parse(start)
  )
    return "Pickup time unavailable";
  const date = (value: string) =>
    new Date(value).toLocaleDateString("en-US", {
      timeZone: "Asia/Dhaka",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  return (
    date(start) +
    " · " +
    dhakaTime(start) +
    " – " +
    (dhakaDate(start) !== dhakaDate(end) ? date(end) + " · " : "") +
    dhakaTime(end) +
    " (Dhaka)"
  );
}
export function localInput(value: string | null) {
  return value
    ? dhakaDate(value) +
        "T" +
        new Date(value).toLocaleTimeString("en-GB", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
    : "";
}
export function utcInput(value: string) {
  return value ? new Date(value + ":00+06:00").toISOString() : null;
}
export function toFood(p: FoodPost): Food {
  return {
    id: p.id,
    name: p.title,
    shop: p.shop_name,
    area: p.area,
    category: p.category === "fruit_vegetable" ? "produce" : p.category,
    price: p.unit_price === null ? 0 : Number(p.unit_price),
    original: p.unit_price === null ? 0 : Number(p.unit_price),
    quantity: p.remaining_quantity,
    limit: p.max_per_user,
    image: p.images[0]?.thumbnail_url || p.images[0]?.url || "",
    end: p.pickup_end ? (new Date(p.pickup_end).getUTCHours() + 6) % 24 : 0,
    rating: p.rating || "New",
    allergens: p.allergens.join(", "),
    storage: p.storage_type,
    ingredients: p.ingredients,
    consumeWithin: p.consume_within_hours,
    pickupDate: dhakaDate(p.pickup_start),
    pickupStart: dhakaTime(p.pickup_start),
    pickupEnd: dhakaTime(p.pickup_end),
    edited: Boolean(p.material_edited_at),
    real: true,
  };
}
