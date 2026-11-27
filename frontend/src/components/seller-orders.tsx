"use client";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import {
  ShoppingBag,
  Package,
  CheckCircle2,
  History,
  Search,
  CalendarDays,
  Eye,
  ScanLine,
  RefreshCw,
} from "lucide-react";
import {
  useLiveResource,
  type ReservationsPage,
  claimStatus,
} from "@/lib/claims";
import { useSellerWorkspace } from "./seller-workspace";
import { ReservationAmount, ReservationStatus } from "./reservation-ui";
import { SellerPickupTime } from "./seller-ui";
const blank = {
  search: "",
  status: "",
  from: "",
  to: "",
  sort: "newest",
  window: "all",
};
function ShopTotal({
  label,
  query,
  Icon,
}: {
  label: string;
  query: string;
  Icon: typeof Package;
}) {
  const r = useLiveResource<ReservationsPage>(
    "/seller/claims?" + query + "&limit=1&page=1",
  );
  return (
    <div className="sf-order-total">
      <Icon aria-hidden="true" />
      <div>
        <span>{label}</span>
        <strong>{r.error ? "Unavailable" : (r.data?.total ?? "—")}</strong>
        <small>All time for this shop</small>
      </div>
      {r.error && (
        <span role="alert" className="sf-sr">
          {r.error}
        </span>
      )}
    </div>
  );
}
export function SellerOrders({
  collect = false,
  today = false,
}: {
  collect?: boolean;
  today?: boolean;
}) {
  const { profile } = useSellerWorkspace();
  const [draft, setDraft] = useState({
      ...blank,
      window: today ? "today" : "all",
      sort: collect ? "pickup" : "newest",
    }),
    [applied, setApplied] = useState({
      ...blank,
      window: today ? "today" : "all",
      sort: collect ? "pickup" : "newest",
    }),
    [tab, setTab] = useState(collect ? "active" : "all"),
    [page, setPage] = useState(1),
    [error, setError] = useState("");
  const params = new URLSearchParams({
    filter:
      applied.window === "today"
        ? "today"
        : tab === "active"
          ? "active"
          : tab === "history"
            ? "history"
            : "",
    page: String(page),
    limit: "20",
    sort: applied.sort,
  });
  if (applied.search.trim()) params.set("search", applied.search.trim());
  if (applied.status) params.set("status", applied.status);
  else if (tab === "active") params.set("status", "reserved");
  else if (tab === "collected") params.set("status", "collected");
  if (applied.from && applied.to) {
    params.set("pickup_from", applied.from + "T00:00:00+06:00");
    params.set(
      "pickup_to",
      new Date(
        Date.parse(applied.to + "T00:00:00+06:00") + 86400000,
      ).toISOString(),
    );
  }
  const r = useLiveResource<ReservationsPage>("/seller/claims?" + params);
  function apply() {
    setError("");
    if (!!draft.from !== !!draft.to || (draft.from && draft.to < draft.from)) {
      setError("Choose a valid pickup date range.");
      return;
    }
    if (
      (tab === "active" && draft.status && draft.status !== "reserved") ||
      (tab === "collected" && draft.status && draft.status !== "collected") ||
      (tab === "history" && draft.status === "reserved")
    )
      setTab("all");
    setApplied({ ...draft, search: draft.search.trim() });
    setPage(1);
  }
  return (
    <div className="sf-orders">
      <header className="sf-page-heading">
        <div>
          <h1>
            <ShoppingBag aria-hidden="true" />
            {collect ? "Pickup & Handover" : "Orders & Reservations"}
          </h1>
          <p>
            {collect
              ? "Choose a reserved order to verify pickup and confirm physical handover."
              : "All active reservations and completed orders from the last 30 days."}
          </p>
        </div>
        <button className="button outline small" onClick={r.reload}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </header>
      <div className="sf-order-totals" aria-label="Shop reservation totals">
        <ShopTotal
          label="Total Reservations"
          query="filter="
          Icon={ShoppingBag}
        />
        <ShopTotal
          label="Active Reservations"
          query="filter=active"
          Icon={Package}
        />
        <ShopTotal
          label="Collected"
          query="filter=&status=collected"
          Icon={CheckCircle2}
        />
        <ShopTotal
          label="Reservation History"
          query="filter=history"
          Icon={History}
        />
      </div>
      <div className="sf-order-tabs" aria-label="Reservation filters">
        {[
          ["all", "All Reservations"],
          ["active", "Active"],
          ["collected", "Collected"],
          ["history", "History"],
        ].map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "active" : ""}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setPage(1);
              setDraft((d) => ({
                ...d,
                status: "",
                window: key === "history" ? "all" : d.window,
              }));
              setApplied((a) => ({
                ...a,
                status: "",
                window: key === "history" ? "all" : a.window,
              }));
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="sf-order-search"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <label className="sf-search-field">
          Search reservations
          <span>
            <Search size={18} aria-hidden="true" />
            <input
              aria-label="Search reservations"
              maxLength={120}
              placeholder="Food title or reservation reference"
              value={draft.search}
              onChange={(e) => setDraft({ ...draft, search: e.target.value })}
            />
          </span>
        </label>
        <label>
          Reservation status
          <select
            aria-label="Reservation status"
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value })}
          >
            <option value="">All statuses</option>
            {Object.entries(claimStatus).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Pickup from
          <input
            type="date"
            min="1000-01-01"
            max="9999-12-31"
            value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </label>
        <label>
          Pickup through
          <input
            type="date"
            min="1000-01-01"
            max="9999-12-31"
            value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </label>
        <label>
          Pickup window
          <select
            aria-label="Pickup window"
            value={draft.window}
            onChange={(e) => setDraft({ ...draft, window: e.target.value })}
          >
            <option value="all">All windows</option>
            <option value="today" disabled={tab === "history"}>
              Today in Dhaka
            </option>
          </select>
        </label>
        <label>
          Sort reservations
          <select
            aria-label="Sort reservations"
            value={draft.sort}
            onChange={(e) => setDraft({ ...draft, sort: e.target.value })}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="pickup">Pickup time</option>
          </select>
        </label>
        <div className="sf-filter-actions">
          <button className="button" type="submit">
            Search reservations
          </button>
          <button
            className="button outline"
            type="button"
            onClick={() => {
              setDraft({ ...blank });
              setApplied({ ...blank });
              setTab("all");
              setPage(1);
              setError("");
            }}
          >
            Clear Filters
          </button>
        </div>
      </form>
      <p className="sf-muted">
        Search is limited to this shop’s food titles and reservation references.
        Totals above are shop-wide; results below follow your submitted filters.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {r.loading && !r.data ? (
        <p role="status">Loading reservations…</p>
      ) : r.error ? (
        <div className="sf-panel">
          <p role="alert">{r.error}</p>
          <button className="button outline" onClick={r.reload}>
            Try again
          </button>
        </div>
      ) : !r.data?.items.length ? (
        <div className="sf-panel sf-empty">
          <Package aria-hidden="true" />
          <h2>No reservations here</h2>
          <p>No reservations match the selected filters.</p>
        </div>
      ) : (
        <div className="sf-orders-table-wrap">
          <table className="sf-orders-table">
            <caption className="sf-sr">
              Reservations for {profile?.shop_name || "your shop"}
            </caption>
            <thead>
              <tr>
                <th scope="col">Reservation</th>
                <th scope="col">Quantity</th>
                <th scope="col">Amount</th>
                <th scope="col">Pickup time (Dhaka)</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {r.data.items.map((c) => (
                <tr className="manage-post" key={c.id}>
                  <td data-label="Reservation">
                    <div className="sf-order-food">
                      {c.snapshot.images?.[0] && (
                        <img
                          src={
                            c.snapshot.images[0].thumbnail_url ||
                            c.snapshot.images[0].url
                          }
                          alt=""
                        />
                      )}
                      <div>
                        <strong>{c.snapshot.title}</strong>
                        <small>Reservation #{c.id}</small>
                        <RecordReference value={c.reference} label="Reservation reference"/>
                      </div>
                    </div>
                  </td>
                  <td data-label="Quantity">
                    {c.quantity} {c.quantity === 1 ? "portion" : "portions"}
                  </td>
                  <td data-label="Amount">
                    <ReservationAmount claim={c} />
                  </td>
                  <td data-label="Pickup">
                    <CalendarDays size={15} aria-hidden="true" />
                    <SellerPickupTime claim={c} />
                  </td>
                  <td data-label="Status">
                    <ReservationStatus claim={c} />
                  </td>
                  <td data-label="Actions">
                    <Link
                      className="button outline small"
                      href={
                        "/seller/reservations/" +
                        c.id +
                        (collect ? "/verify" : "")
                      }
                    >
                      {collect ? <ScanLine size={15} /> : <Eye size={15} />}{" "}
                      {collect ? "Verify pickup" : "View Details"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!r.error && r.data && (
        <div className="sf-orders-pagination">
          <span>
            {r.data.total
              ? `Showing ${(page - 1) * 20 + 1}–${Math.min(page * 20, r.data.total)} of ${r.data.total} reservations`
              : "0 reservations"}
          </span>
          <nav aria-label="Reservation pages">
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
        </div>
      )}
    </div>
  );
}
