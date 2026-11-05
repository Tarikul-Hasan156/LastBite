"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Heart,
  Leaf,
  Search,
  SlidersHorizontal,
  UtensilsCrossed,
  Wheat,
  Flame,
  Package,
  X,
} from "lucide-react";
import { FoodCard, Modal, Empty } from "./ui";
import { useDemo, money } from "@/lib/demo";
import { useResource, toFood, PostPage } from "@/lib/market";
export const categories = [
  { id: "all", label: "All food", icon: UtensilsCrossed },
  { id: "bakery", label: "Bakery", icon: Wheat },
  { id: "produce", label: "Fruit & vegetables", icon: Leaf },
  { id: "cooked", label: "Cooked meals", icon: Flame },
  { id: "packaged", label: "Packaged", icon: Package },
  { id: "free", label: "Free to take", icon: Heart },
];
export default function Browse() {
  const { state } = useDemo();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [area, setArea] = useState("All neighborhoods");
  const [sort, setSort] = useState("recommended");
  const [maxPrice, setMaxPrice] = useState(400);
  const [filters, setFilters] = useState(false);
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({
    limit: "20",
    page: String(page),
    sort: sort === "recommended" ? "" : sort,
    max_price: String(maxPrice),
  });
  if (query) params.set("search", query);
  if (category === "free") params.set("post_type", "free");
  else if (category !== "all" && category !== "saved")
    params.set(
      "category",
      category === "produce" ? "fruit_vegetable" : category,
    );
  if (area !== "All neighborhoods") params.set("area", area);
  const resource = useResource<PostPage>("/posts?" + params);
  const foods = (resource.data?.items || []).map(toFood);
  const soon = useResource<PostPage>("/posts?limit=3&sort=pickup");
  const filtered = foods
    .filter(
      (f) =>
        (category === "all" ||
          (category === "saved" && state.saved.includes(f.id)) ||
          (category === "free" && f.price === 0) ||
          f.category === category) &&
        (area === "All neighborhoods" || f.area === area) &&
        f.price <= maxPrice &&
        `${f.name} ${f.shop} ${f.area}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "price"
        ? a.price - b.price
        : sort === "pickup"
          ? a.end - b.end
          : 0,
    );
  return (
    <>
      <h1 className="browse-heading">Discover food</h1>
      <section className="search-row" onChange={() => setPage(1)}>
        <div className="search-box">
          <Search size={20} />
          <input
            aria-label="Search food or shops"
            placeholder="What are you in the mood for?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              className="icon-btn"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={17} />
            </button>
          )}
          <span className="search-shortcut">Food, shops & more</span>
        </div>
        <button
          className={
            "filter-button " +
            (maxPrice < 400 || area !== "All neighborhoods" ? "selected" : "")
          }
          onClick={() => setFilters(true)}
        >
          <SlidersHorizontal size={18} />
          Filters
        </button>
      </section>
      <div className="category-row">
        {categories.map((c) => (
          <button
            key={c.id}
            className={"category " + (category === c.id ? "selected" : "")}
            onClick={() => {
              setCategory(c.id);
              setPage(1);
            }}
          >
            <c.icon size={17} />
            {c.label}
          </button>
        ))}
        <button
          className={
            "category saved-filter " + (category === "saved" ? "selected" : "")
          }
          onClick={() => {
            setCategory(category === "saved" ? "all" : "saved");
            setPage(1);
          }}
        >
          <Heart size={17} />
          Saved{state.saved.length > 0 && <span>{state.saved.length}</span>}
        </button>
      </div>
      {!query && category === "all" && (soon.data?.items.length || 0) > 0 && (
        <section className="last-chance">
          <div className="last-chance-label">
            <div className="urgency">
              <Clock size={14} /> PICKUP TIMES
            </div>
            <h2>
              Pickup
              <br />
              soon
            </h2>

            <svg viewBox="0 0 90 40" aria-hidden="true">
              <path d="M5 30Q45 5 76 16M65 5l13 12-17 6" />
            </svg>
          </div>
          <div className="chance-items">
            {(soon.data?.items || []).map(toFood).map((f) => (
              <Link className="chance-card" href={"/food/" + f.id} key={f.id}>
                <img src={f.image} alt={f.name} />
                <div>
                  <span className="chance-time">
                    <Clock size={12} /> Pickup until {Math.floor(f.end)}:
                    {f.end % 1 ? "30" : "00"}
                  </span>
                  <h3>{f.name}</h3>
                  <p>{f.shop}</p>
                  <strong>{money(f.price)}</strong>
                </div>
                <ArrowUpRight className="chance-arrow" size={19} />
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="food-section">
        <div className="section-heading">
          <div>
            <h2>
              {category === "saved"
                ? "Saved food"
                : query
                  ? "Here’s what we found"
                  : "Available food"}
              <span className="result-count">{filtered.length} finds</span>
            </h2>
          </div>
          <label className="sort">
            Sort by{" "}
            <select
              aria-label="Sort food"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recommended">Recommended</option>
              <option value="pickup">Pickup time</option>
              <option value="price">Lowest price</option>
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
        {resource.loading ? (
          <p role="status">Loading food…</p>
        ) : resource.error ? (
          <div className="notice" role="alert">
            {resource.error}
            <button className="button outline" onClick={resource.reload}>
              Try again
            </button>
          </div>
        ) : filtered.length ? (
          <div className="food-grid">
            {filtered.map((f) => (
              <FoodCard key={f.id} food={f} />
            ))}
          </div>
        ) : (
          <Empty
            title="No finds here just yet"
            description="Try another neighborhood or clear your filters. Good food comes and goes."
          >
            <button
              className="button"
              onClick={() => {
                setQuery("");
                setCategory("all");
                setArea("All neighborhoods");
                setMaxPrice(400);
              }}
            >
              Clear filters
            </button>
          </Empty>
        )}
      </section>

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
          disabled={page * 20 >= (resource.data?.total || 0)}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {filters && (
        <Modal title="Filters" onClose={() => setFilters(false)}>
          <label className="field">
            Neighborhood
            <select value={area} onChange={(e) => setArea(e.target.value)}>
              {[
                "All neighborhoods",
                "Dhanmondi",
                "Mohammadpur",
                "Lalmatia",
              ].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Maximum price: ৳{maxPrice}
            <input
              type="range"
              min="0"
              max="400"
              step="10"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
          </label>
          <label className="field">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="recommended">Recommended</option>
              <option value="pickup">Pickup time</option>
              <option value="price">Lowest price</option>
            </select>
          </label>
          <div className="modal-actions">
            <button
              className="text-button"
              onClick={() => {
                setMaxPrice(400);
                setArea("All neighborhoods");
                setSort("recommended");
              }}
            >
              Reset filters
            </button>
            <button className="button" onClick={() => setFilters(false)}>
              Show {filtered.length} finds <Check size={16} />
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
