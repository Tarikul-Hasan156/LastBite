"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { MapPin, ChevronDown } from "lucide-react";
import { usePublicSeed } from "@/lib/public-data";
export function subscribeDiscovery(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener("lastbite-discovery", callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener("lastbite-discovery", callback);
  };
}
export function useDiscoveryQuery() {
  const seed = usePublicSeed<string>("__discoveryQuery") || "";
  return useSyncExternalStore(
    subscribeDiscovery,
    () => window.location.search,
    () => seed,
  );
}
export function writeDiscovery(params: URLSearchParams) {
  const query = params.toString();
  window.history.pushState(
    null,
    "",
    window.location.pathname + (query ? "?" + query : ""),
  );
  window.dispatchEvent(new Event("lastbite-discovery"));
}
export function DiscoveryLocation() {
  const params = new URLSearchParams(useDiscoveryQuery());
  params.set("filters", "1");
  return (
    <Link
      href={"/?" + params.toString() + "#marketplace-filters"}
      className="location"
      aria-label="Choose pickup location"
    >
      <MapPin size={17} />
      <span>{params.get("city") || "All cities"}</span>
      <ChevronDown size={14} />
    </Link>
  );
}
