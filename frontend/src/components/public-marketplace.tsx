"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Heart,
  Clock,
  Store,
  MapPin,
  Sprout,
  ShieldCheck,
  PackageOpen,
  Info,
  RefreshCw,
} from "lucide-react";
import { useDemo } from "@/lib/demo";
import { ApiError } from "@/lib/auth";
import {
  marketRequest,
  useResource,
  toFood,
  type FoodPost,
  type PostPage,
} from "@/lib/market";
import { FoodCard } from "./ui";
import { PublicReviews, ReportAction } from "./public-reviews";
export function publicListingState(p: FoodPost) {
  return p.status === "closed"
    ? "Pickup ended"
    : p.status === "sold_out" || p.remaining_quantity === 0
      ? "Sold out"
      : p.status === "live"
        ? "Available now"
        : "No longer available";
}
type SavedRecord = {
  id: string;
  post?: FoodPost;
  missing?: boolean;
  error?: string;
};
export function SavedFood() {
  const { state, ready, update } = useDemo();
  const ids = [
    ...new Set((Array.isArray(state.saved) ? state.saved : []).map(String)),
  ];
  const key = JSON.stringify(ids);
  const [revision, setRevision] = useState(0),
    [result, setResult] = useState<{
      key: string | null;
      revision: number;
      checkedAt: number;
      items: SavedRecord[];
    }>({ key: null, revision: -1, checkedAt: 0, items: [] });
  const [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("recent"),
    [page, setPage] = useState(1);
  useEffect(() => {
    let active = true;
    const entries: string[] = JSON.parse(key),
      records: SavedRecord[] = new Array(entries.length);
    let cursor = 0;
    async function worker() {
      while (active && cursor < entries.length) {
        const index = cursor++,
          id = entries[index];
        if (!/^[1-9]\d{0,19}$/.test(id)) {
          records[index] = { id, missing: true };
          continue;
        }
        try {
          const data = await marketRequest<{ post: FoodPost }>("/posts/" + id);
          records[index] = { id, post: data.post };
        } catch (e) {
          records[index] =
            e instanceof ApiError && e.status === 404
              ? { id, missing: true }
              : {
                  id,
                  error:
                    e instanceof Error
                      ? e.message
                      : "Unable to check availability.",
                };
        }
      }
    }
    void Promise.all(
      Array.from({ length: Math.min(4, entries.length) }, worker),
    ).then(() => {
      if (active)
        setResult({ key, revision, items: records, checkedAt: Date.now() });
    });
    return () => {
      active = false;
    };
  }, [key, revision]);
  useEffect(() => {
    const refresh = () => setRevision((v) => v + 1);
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const loading = !ready || result.key !== key || result.revision !== revision;
  const items = result.items || [],
    status = (r: SavedRecord) =>
      r.post
        ? publicListingState(r.post)
        : r.error
          ? "Could not check availability"
          : "No longer publicly available";
  const available = items.filter(
      (r) => r.post && status(r) === "Available now",
    ),
    soon = available.filter((r) => {
      const time = Date.parse(r.post!.pickup_end || "") - result.checkedAt;
      return time > 0 && time <= 7200000;
    }),
    unavailable = items.filter(
      (r) => !r.error && status(r) !== "Available now",
    );
  const filtered = items.filter(
    (r) =>
      filter === "all" ||
      (filter === "available" && available.includes(r)) ||
      (filter === "soon" && soon.includes(r)) ||
      (filter === "unavailable" && unavailable.includes(r)),
  );
  filtered.sort((a, b) =>
    sort === "pickup"
      ? (Date.parse(a.post?.pickup_end || "") || Infinity) -
        (Date.parse(b.post?.pickup_end || "") || Infinity)
      : ids.indexOf(b.id) - ids.indexOf(a.id),
  );
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 12)));
  return (
    <div className="pk-saved">
      <div className="pk-heading">
        <div>
          <h1>
            <Heart />
            Saved Food
          </h1>
          <p>Your bookmarked food listings for quick access.</p>
        </div>
        <Sprout aria-hidden="true" />
      </div>
      <p className="pk-storage-note">
        <Info size={16} />
        Saved on this browser, including when accounts change. Items do not sync
        across devices.
      </p>
      {!loading && (
        <div className="pk-saved-summary">
          <strong>{ids.length} saved items</strong>
          <span>
            {available.length}{" "}
            {items.some((r) => r.error)
              ? "confirmed available"
              : "available now"}
          </span>
          <span>{soon.length} pickup ending soon</span>
          {items.some((r) => r.error) && (
            <span>Some availability checks failed</span>
          )}
        </div>
      )}
      <div className="pk-saved-toolbar">
        <div className="pk-segments">
          {[
            ["all", "All saved"],
            ["available", "Available now"],
            ["soon", "Pickup ending soon"],
            ["unavailable", "No longer available"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={"button " + (filter === id ? "" : "outline")}
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          Sort saved food
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="recent">Recently saved</option>
            <option value="pickup">Pickup ending soon</option>
          </select>
        </label>
        <button
          className="icon-btn"
          aria-label="Refresh saved food"
          onClick={() => setRevision((v) => v + 1)}
        >
          <RefreshCw size={20} />
        </button>
      </div>
      {loading ? (
        <p role="status">Checking saved food availability…</p>
      ) : !ids.length ? (
        <section className="pk-empty">
          <Heart size={65} />
          <h2>No saved food yet</h2>
          <p>Save a food listing to find it here later.</p>
          <Link className="button" href="/">
            Explore food
          </Link>
        </section>
      ) : (
        <div className="pk-saved-layout">
          <section>
            {filtered.length ? (
              <div className="food-grid">
                {filtered
                  .slice((safePage - 1) * 12, safePage * 12)
                  .map((r, index) =>
                    r.post ? (
                      <FoodCard
                        key={r.id}
                        post={r.post}
                        food={toFood(r.post)}
                        availability={
                          soon.includes(r) ? "Pickup ending soon" : status(r)
                        }
                      />
                    ) : (
                      <article
                        className="food-card pk-card pk-unavailable"
                        key={r.id}
                      >
                        <PackageOpen size={50} />
                        <h2>
                          {r.error
                            ? "Availability could not be checked"
                            : "Unavailable saved food"}
                        </h2>
                        <p>
                          {r.error ||
                            "This listing is no longer publicly available. Its private details are not shown."}
                        </p>
                        {r.error && (
                          <button
                            className="button outline"
                            onClick={() => setRevision((v) => v + 1)}
                          >
                            Try again
                          </button>
                        )}
                        <button
                          className="button outline"
                          aria-label={
                            "Remove unavailable saved food " + (index + 1)
                          }
                          onClick={() =>
                            update((s) => ({
                              ...s,
                              saved: s.saved.filter((id) => id !== r.id),
                            }))
                          }
                        >
                          Remove saved item
                        </button>
                      </article>
                    ),
                  )}
              </div>
            ) : (
              <section className="pk-empty">
                <PackageOpen size={55} />
                <h2>No saved food in this view</h2>
                <p>
                  Choose another saved-food filter or explore available food.
                </p>
                <button className="button" onClick={() => setFilter("all")}>
                  View all saved food
                </button>
              </section>
            )}
            {filtered.length > 12 && (
              <nav
                className="button-row pk-pagination"
                aria-label="Saved food pagination"
              >
                <button
                  className="button outline"
                  disabled={safePage === 1}
                  onClick={() => setPage(safePage - 1)}
                >
                  Previous
                </button>
                <span>Page {safePage}</span>
                <button
                  className="button outline"
                  disabled={safePage * 12 >= filtered.length}
                  onClick={() => setPage(safePage + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </section>
          <aside className="pk-saved-tips">
            <h2>
              <Heart />
              Your saved food
            </h2>
            <p>
              <Clock />
              Availability can change. Check the pickup window before
              travelling.
            </p>
            <p>
              <MapPin />
              Confirm the pickup address on Food Details.
            </p>
            <p>
              <Store />
              Reserve through Food Details when you are ready.
            </p>
            <Link className="button outline" href="/">
              Explore food
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

type Shop = {
  id: string;
  shop_name: string;
  address: string;
  city: string;
  area: string;
  verified: boolean;
};
export function PublicShop({
  postID,
  sellerID,
}: {
  postID?: string;
  sellerID?: string;
}) {
  const [page, setPage] = useState(1),
    [sort, setSort] = useState("");
  const seed = useResource<{ post: FoodPost }>(
    !sellerID && postID && /^[1-9]\d*$/.test(postID)
      ? "/posts/" + postID
      : null,
  );
  const id = sellerID || seed.data?.post.seller_id;
  const profile = useResource<{ shop: Shop }>(
    id && /^[1-9]\d*$/.test(id) ? "/sellers/" + id + "/shop" : null,
  );
  const list = useResource<PostPage>(
    profile.data
      ? `/posts?limit=20&seller_id=${profile.data.shop.id}&page=${page}&sort=${sort}`
      : null,
  );
  if ((!sellerID && seed.loading) || (profile.loading && id && !profile.data))
    return <p role="status">Loading shop…</p>;
  const error = (!sellerID && seed.error) || profile.error;
  if (error || !profile.data)
    return (
      <section className="pk-empty">
        <Store size={60} />
        <h1>Shop could not be loaded</h1>
        <p>{error || "This public shop is unavailable."}</p>
        <button
          className="button"
          onClick={() => {
            seed.reload();
            profile.reload();
          }}
        >
          Try again
        </button>
        <Link className="button outline" href="/">
          Explore food
        </Link>
      </section>
    );
  const shop = profile.data.shop,
    image = list.data?.items.find((p) => p.images.length)?.images[0]?.url;
  return (
    <div className="pk-shop">
      <section className="pk-shop-hero">
        <div className="pk-shop-photo">
          {image ? (
            <img
              src={image}
              alt={shop.shop_name}
              referrerPolicy="no-referrer"
            />
          ) : (
            <Store size={80} aria-hidden="true" />
          )}
        </div>
        <div>
          <h1>
            {shop.shop_name}
            {shop.verified && (
              <ShieldCheck
                className="pk-verified"
                aria-label="Verified Seller"
              />
            )}
          </h1>
          <p>
            Pickup in{" "}
            {[shop.area, shop.city].filter(Boolean).join(", ") ||
              "the shop's listed location"}
            .
          </p>
          <p>
            <MapPin size={18} />
            {shop.address}
          </p>
          <ReportAction
            targetType="user"
            targetID={shop.id}
            ownerID={shop.id}
              summary={{title:shop.shop_name,image,verified:shop.verified,city:shop.city,area:shop.area,sellerID:shop.id}}
          />
        </div>
        <aside>
          <Store />
          <strong>{shop.verified ? "Verified Seller" : "Seller Shop"}</strong>
          <p>
            Check each food listing for its current pickup window and food
            information.
          </p>
          <Sprout aria-hidden="true" />
        </aside>
      </section>
      <nav className="pk-shop-tabs" aria-label="Shop sections">
        <a href="#shop-food">Available food</a>
        <a href="#shop-about">About this shop</a>
        <a href="#shop-reviews">Customer reviews</a>
      </nav>
      <section id="shop-food">
        <div className="section-heading">
          <h2>
            <Store size={22} />
            Available food
          </h2>
          <label>
            Sort shop food
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Newest first</option>
              <option value="pickup">Pickup ending soon</option>
              <option value="price">Lowest price</option>
            </select>
          </label>
        </div>
        {list.loading ? (
          <p role="status">Loading food…</p>
        ) : list.error ? (
          <div role="alert">
            <p>{list.error}</p>
            <button className="button outline" onClick={list.reload}>
              Try again
            </button>
          </div>
        ) : list.data?.items.length ? (
          <div className="food-grid">
            {list.data.items.map((p) => (
              <FoodCard key={p.id} food={toFood(p)} post={p} />
            ))}
          </div>
        ) : (
          <section className="pk-empty">
            <PackageOpen size={45} />
            <h2>No available food</h2>
            <p>This shop has no eligible food available right now.</p>
          </section>
        )}
        <nav
          className="button-row pk-pagination"
          aria-label="Shop food pagination"
        >
          <button
            className="button outline"
            disabled={page === 1 || list.loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="button outline"
            disabled={
              page * 20 >= (list.data?.total || 0) ||
              list.loading ||
              !!list.error
            }
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      </section>
      <div className="pk-shop-lower">
        <section id="shop-about" className="panel">
          <h2>
            <Info />
            About this shop
          </h2>
          <h3>{shop.shop_name}</h3>
          <p>{shop.address}</p>
          <p>{[shop.area, shop.city].filter(Boolean).join(", ")}</p>
          {shop.verified && (
            <p>
              <ShieldCheck size={18} />
              Verified Seller
            </p>
          )}
        </section>
        <div id="shop-reviews">
          <PublicReviews sellerID={shop.id} />
        </div>
      </div>
    </div>
  );
}
