"use client";
import { useState, useSyncExternalStore } from "react";
import {
  Search,
  SlidersHorizontal,
  X,
  MapPin,
  PackageOpen,
  Sprout,
  Store,
  Leaf,
  Wheat,
  Flame,
  Package,
  Heart,
} from "lucide-react";
import { FoodCard, Modal } from "./ui";
import {
  useResource,
  toFood,
  type PostPage,
  utcInput,
  pickupWindowLabel,
} from "@/lib/market";
import { discoveryFields, discoveryParams } from "@/lib/discovery-query";
import { useDiscoveryQuery, writeDiscovery } from "./discovery-location";
import { SavedFood } from "./public-marketplace";
export const categories = [
  { id: "all", label: "All", icon: Package },
  { id: "bakery", label: "Bakery", icon: Wheat },
  { id: "cooked", label: "Cooked meals", icon: Flame },
  { id: "fruit_vegetable", label: "Fruit & vegetables", icon: Leaf },
  { id: "packaged", label: "Packaged", icon: Store },
  { id: "other", label: "Other", icon: Heart },
];
const filterKeys = [
  "city",
  "area",
  "category",
  "post_type",
  "max_price",
  "pickup_from",
  "pickup_to",
  "storage_type",
  "consume_within",
];
function useMobile() {
  return useSyncExternalStore(
    (callback) => {
      const m = matchMedia("(max-width: 760px)");
      m.addEventListener("change", callback);
      return () => m.removeEventListener("change", callback);
    },
    () => matchMedia("(max-width: 760px)").matches,
    () => false,
  );
}
function SearchBox({
  query,
  onSearch,
}: {
  query: string;
  onSearch: (s: string) => void;
}) {
  const [draft, setDraft] = useState(query);
  return (
    <form
      className="search-box pk-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(draft.trim());
      }}
    >
      <Search size={21} />
      <input
        aria-label="Search food or shops"
        maxLength={160}
        placeholder="Search for food or shop"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      {draft && (
        <button
          type="button"
          className="icon-btn"
          aria-label="Clear search"
          onClick={() => {
            setDraft("");
            onSearch("");
          }}
        >
          <X size={18} />
        </button>
      )}
      <button className="button" type="submit">
        Search
      </button>
    </form>
  );
}
function localValue(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? new Date(date.getTime() + 6 * 3600000).toISOString().slice(0, 16)
    : "";
}
export default function Browse({ saved = false }: { saved?: boolean }) {
  return saved ? <SavedFood /> : <Discovery />;
}
function Discovery() {
  const [customRange, setCustomRange] = useState(false);
  const raw = useDiscoveryQuery(),
    url = new URLSearchParams(raw),
    params = discoveryParams(raw),
    query = params.get("search") || "",
    page = Number(params.get("page")) || 1;
  const mobile = useMobile();
  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [draftActive, setDraftActive] = useState(false);
  const expanded = opened || url.get("filters") === "1";
  const locations = useResource<{ items: { city: string; area: string }[] }>(
    "/posts/locations",
  );
  const resource = useResource<PostPage>("/posts?" + params.toString());
  const choices = locations.data?.items || [],
    cities = [...new Set(choices.map((v) => v.city))];
  const draft = draftActive ? editing : Object.fromEntries(params.entries());
  const areas = [
    ...new Set(
      choices
        .filter((v) => !draft.city || v.city === draft.city)
        .map((v) => v.area)
        .filter(Boolean),
    ),
  ];
  function update(values: Record<string, string | undefined>, reset = true) {
    const next = new URLSearchParams(raw);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (reset) next.delete("page");
    writeDiscovery(next);
  }
  function clearAll(includeQuery = false) {
    const next = new URLSearchParams(raw);
    for (const key of filterKeys) next.delete(key);
    next.delete("sort");
    next.delete("page");
    if (includeQuery) next.delete("search");
    setDraftActive(false);
    writeDiscovery(next);
  }
  function open() {
    setEditing(Object.fromEntries(params.entries()));
    setDraftActive(true);
    setOpened(true);
    update({ filters: "1" }, false);
  }
  function close() {
    setOpened(false);
    update({ filters: undefined }, false);
  }
  function change(key: string, value: string) {
    setEditing({
      ...draft,
      [key]: value,
      ...(key === "city" ? { area: "" } : {}),
    });
    setDraftActive(true);
  }
  const from = localValue(draft.pickup_from || ""),
    to = localValue(draft.pickup_to || "");
  const rangeError =
    !!(draft.pickup_from || draft.pickup_to) &&
    (!draft.pickup_from ||
      !draft.pickup_to ||
      !Number.isFinite(Date.parse(draft.pickup_from)) ||
      !Number.isFinite(Date.parse(draft.pickup_to)) ||
      Date.parse(draft.pickup_to) <= Date.parse(draft.pickup_from));
  function apply() {
    if (rangeError) return;
    const values: Record<string, string | undefined> = {};
    for (const key of filterKeys) values[key] = draft[key] || undefined;
    values.sort = draft.sort || undefined;
    values.filters = mobile ? undefined : "1";
    update(values);
    setDraftActive(false);
    setOpened(!mobile);
  }
  const panel = (
    <form
      className="pk-filter-panel"
      id="marketplace-filters"
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div className="pk-panel-title">
        <h2>
          <SlidersHorizontal size={19} />
          Advanced Filters
        </h2>
        <button
          className="text-button"
          type="button"
          onClick={() => {
            clearAll();
            setEditing({});
            setDraftActive(true);
          }}
        >
          Reset filters
        </button>
      </div>
      {locations.loading && <p role="status">Loading locations…</p>}
      {locations.error && (
        <p role="alert">
          {locations.error}
          <button
            type="button"
            className="text-button"
            onClick={locations.reload}
          >
            Retry locations
          </button>
        </p>
      )}
      <label>
        City
        <select
          value={draft.city || ""}
          disabled={locations.loading || !!locations.error}
          onChange={(e) => change("city", e.target.value)}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Neighborhood
        <select
          value={draft.area || ""}
          onChange={(e) => change("area", e.target.value)}
        >
          <option value="">All neighborhoods</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select
          value={draft.category || ""}
          onChange={(e) => change("category", e.target.value)}
        >
          <option value="">All categories</option>
          {categories
            .filter((c) => c.id !== "all")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
        </select>
      </label>
      <label>
        Offer type
        <select
          value={draft.post_type || ""}
          onChange={(e) => change("post_type", e.target.value)}
        >
          <option value="">All</option>
          <option value="free">Free</option>
          <option value="sell">Sell</option>
        </select>
      </label>
      <label>
        Maximum price
        <input
          type="number"
          min="0"
          max="99999999.99"
          step="0.01"
          placeholder="Any price"
          value={draft.max_price || ""}
          onChange={(e) => change("max_price", e.target.value)}
        />
      </label>
      <fieldset>
        <legend>Pickup time</legend>
        <div className="pk-segments">
          {["Any", "Today", "Next 2 hours", "Custom"].map((label) => (
            <button
              type="button"
              key={label}
              className="button outline small"
              onClick={() => {
                if (label === "Custom") {
                  setCustomRange(true);
                  return;
                }
                setCustomRange(false);
                let start = "",
                  end = "";
                if (label === "Today") {
                  const now = new Date(),
                    day = new Date(now.getTime() + 6 * 3600000)
                      .toISOString()
                      .slice(0, 10);
                  start = utcInput(day + "T00:00")!;
                  end = new Date(Date.parse(start) + 86400000).toISOString();
                } else if (label !== "Any") {
                  start = new Date().toISOString();
                  end = new Date(Date.now() + 7200000).toISOString();
                }
                setEditing({ ...draft, pickup_from: start, pickup_to: end });
                setDraftActive(true);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {(customRange || draft.pickup_from || draft.pickup_to) && (
        <>
          <label>
            Pickup from (Dhaka)
            <input
              type="datetime-local"
              value={from}
              onChange={(e) =>
                change("pickup_from", utcInput(e.target.value) || "")
              }
            />
          </label>
          <label>
            Pickup to (Dhaka)
            <input
              type="datetime-local"
              value={to}
              onChange={(e) =>
                change("pickup_to", utcInput(e.target.value) || "")
              }
            />
          </label>
        </>
      )}
      {rangeError && (
        <p role="alert" className="form-error">
          Choose both pickup times with the end after the start.
        </p>
      )}
      <label>
        Storage type
        <select
          value={draft.storage_type || ""}
          onChange={(e) => change("storage_type", e.target.value)}
        >
          <option value="">All storage types</option>
          <option value="room_temp">Room temperature</option>
          <option value="refrigerated">Chilled</option>
          <option value="frozen">Frozen</option>
          <option value="hot_held">Hot held</option>
        </select>
      </label>
      <label>
        Consume within
        <select
          value={draft.consume_within || ""}
          onChange={(e) => change("consume_within", e.target.value)}
        >
          <option value="">Any declared interval</option>
          {[2, 4, 6, 12, 24, 48, 72].map((n) => (
            <option key={n} value={n}>
              Up to {n} hours
            </option>
          ))}
        </select>
      </label>
      <small>
        Food information is Seller-declared, not an independent safety
        certification.
      </small>
      <label>
        Sort by
        <select
          value={draft.sort || ""}
          onChange={(e) => change("sort", e.target.value)}
        >
          <option value="">Newest first</option>
          <option value="pickup">Pickup ending soon</option>
          <option value="price">Lowest price</option>
        </select>
      </label>
      <button className="button pk-apply" disabled={rangeError}>
        Apply filters
      </button>
    </form>
  );
  const applied = discoveryFields.filter(
    (k) => k !== "page" && k !== "sort" && params.get(k) && k !== "pickup_to",
  );
  return (
    <div className={"pk-discovery " + (expanded ? "pk-expanded" : "")}>
      <div className="pk-heading">
        <div>
          <h1 className="browse-heading">Discover food</h1>
          <p>Find surplus food from local businesses near you.</p>
        </div>
        <Sprout aria-hidden="true" />
      </div>
      <SearchBox
        key={query}
        query={query}
        onSearch={(search) => update({ search: search || undefined })}
      />
      <div className="pk-categories">
        {categories.map((c) => (
          <button
            key={c.id}
            aria-pressed={(params.get("category") || "all") === c.id}
            className={
              "category " +
              ((params.get("category") || "all") === c.id ? "selected" : "")
            }
            onClick={() =>
              update({ category: c.id === "all" ? undefined : c.id })
            }
          >
            <c.icon size={17} />
            {c.label}
          </button>
        ))}
        <button className="filter-button" onClick={expanded ? close : open}>
          <SlidersHorizontal size={18} />
          Filters
        </button>
        <label className="sort">
          Sort by
          <select
            aria-label="Sort food"
            value={params.get("sort") || "recommended"}
            onChange={(e) =>
              update({
                sort:
                  e.target.value === "recommended" ? undefined : e.target.value,
              })
            }
          >
            <option value="recommended">Newest first</option>
            <option value="pickup">Pickup ending soon</option>
            <option value="price">Lowest price</option>
          </select>
        </label>
      </div>
      {applied.length > 0 && (
        <div className="pk-active-filters" aria-label="Active filters">
          <strong>Active filters:</strong>
          {applied.map((key) => (
            <button
              key={key}
              className="button outline small"
              aria-label={"Remove " + key.replaceAll("_", " ") + " filter"}
              onClick={() =>
                update(
                  key === "pickup_from"
                    ? { pickup_from: undefined, pickup_to: undefined }
                    : key === "city"
                      ? { city: undefined, area: undefined }
                      : { [key]: undefined },
                )
              }
            >
              {key === "pickup_from"
                ? pickupWindowLabel(
                    params.get("pickup_from"),
                    params.get("pickup_to"),
                  )
                : params.get(key)?.replaceAll("_", " ")}
              <X size={13} />
            </button>
          ))}
          <button className="text-button" onClick={() => clearAll()}>
            Clear all filters
          </button>
        </div>
      )}
      <div className="pk-discovery-body">
        {expanded && !mobile ? (
          <aside>{panel}</aside>
        ) : (
          <aside className="pk-nearby">
            <h2>
              <MapPin />
              Pickup nearby
            </h2>
            <p>Choose a public pickup location.</p>
            <label>
              City
              <select
                aria-label="Pickup city"
                value={params.get("city") || ""}
                disabled={locations.loading || !!locations.error}
                onChange={(e) =>
                  update({ city: e.target.value || undefined, area: undefined })
                }
              >
                <option value="">All cities</option>
                {cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {[
              ...new Set(
                choices
                  .filter(
                    (v) => !params.get("city") || v.city === params.get("city"),
                  )
                  .map((v) => v.area)
                  .filter(Boolean),
              ),
            ]
              .slice(0, 6)
              .map((a) => (
                <button
                  key={a}
                  className={params.get("area") === a ? "selected" : ""}
                  onClick={() => update({ area: a })}
                >
                  <MapPin size={14} />
                  {a}
                </button>
              ))}
            {locations.error && (
              <p role="alert">
                {locations.error}
                <button onClick={locations.reload}>Retry locations</button>
              </p>
            )}
            <button className="text-button" onClick={open}>
              View all locations →
            </button>
          </aside>
        )}
        <section className="food-section pk-results">
          <div className="section-heading">
            <h2>
              {query
                ? `Search results for “${query}”`
                : resource.loading || resource.error
                  ? "Available food"
                  : `${resource.data?.total ?? 0} food listings${params.get("city") ? " in " + params.get("city") : ""}`}
              {query && !resource.loading && !resource.error && (
                <span className="result-count">
                  {resource.data?.total ?? 0} food listings
                  {params.get("city") ? " in " + params.get("city") : ""}
                </span>
              )}
            </h2>
          </div>
          {resource.loading ? (
            <p role="status">Loading food…</p>
          ) : resource.error ? (
            <section className="pk-empty" role="alert">
              <h2>Food listings could not be loaded</h2>
              <p>{resource.error}</p>
              <button className="button" onClick={resource.reload}>
                Try again
              </button>
            </section>
          ) : resource.data?.items.length ? (
            <div className="food-grid">
              {resource.data.items.map((p) => (
                <FoodCard key={p.id} post={p} food={toFood(p)} />
              ))}
            </div>
          ) : (
            <section className="pk-empty">
              <PackageOpen size={74} aria-hidden="true" />
              <h2>
                {query || applied.length
                  ? "No matching food found in this area"
                  : params.get("city")
                    ? "No food currently available in this city"
                    : "No food currently available"}
              </h2>
              <p>
                {query
                  ? `No food matches “${query}”${params.get("city") ? " in " + params.get("city") : ""} with the current filters.`
                  : "Try another location or check back for new listings."}
              </p>
              <div className="button-row">
                <button className="button" onClick={() => clearAll(true)}>
                  Browse all food
                </button>
                <button className="button outline" onClick={open}>
                  Change location
                </button>
                <button className="button outline" onClick={() => clearAll()}>
                  Clear filters
                </button>
              </div>
            </section>
          )}
          <nav
            className="button-row pk-pagination"
            aria-label="Food pagination"
          >
            <button
              className="button outline small"
              disabled={page <= 1 || resource.loading || !!resource.error}
              onClick={() => update({ page: String(page - 1) }, false)}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              className="button outline small"
              disabled={
                page * 20 >= (resource.data?.total || 0) ||
                resource.loading ||
                !!resource.error
              }
              onClick={() => update({ page: String(page + 1) }, false)}
            >
              Next
            </button>
          </nav>
        </section>
      </div>
      {expanded && mobile && (
        <Modal title="Advanced Filters" onClose={close}>
          {panel}
        </Modal>
      )}
    </div>
  );
}
