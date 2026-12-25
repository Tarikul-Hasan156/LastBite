"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  Eye,
  Trash2,
  CalendarDays,
  Package,
  FileText,
} from "lucide-react";
import {
  marketRequest,
  useResource,
  pickupWindowLabel,
  type FoodPost,
  type PostPage,
} from "@/lib/market";
import { Empty } from "./ui";
import {
  PostBadge,
  postStatus,
  PostPreview,
  usePostClock,
} from "./seller-post-ui";
import { useSellerWorkspace } from "./seller-workspace";
import { VisualFreshness } from "./visual-freshness";
export function SellerFoodPosts() {
  const now = usePostClock();
  const { profile } = useSellerWorkspace(),
    [page, setPage] = useState(1),
    [status, setStatus] = useState(""),
    [search, setSearch] = useState(""),
    [applied, setApplied] = useState(""),
    [sort, setSort] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [preview, setPreview] = useState<FoodPost | null>(null),
    lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null);
  const q = new URLSearchParams({
    page: String(page),
    limit: "10",
    status,
    search: applied,
    sort,
  });
  const resource = useResource<PostPage>("/seller/posts?" + q);
  async function remove(post: FoodPost, archive: boolean) {
    if (
      lock.current ||
      !confirm(
        archive
          ? "Archive this post? Existing records will be preserved."
          : "Cancel this post? Reserved orders, if any, will be cancelled and customers notified.",
      )
    )
      return;
    lock.current = true;
    setBusy(post.id);
    setError("");
    try {
      await marketRequest(
        "/seller/posts/" +
          post.id +
          (archive ? "?version=" + post.version : "/cancel"),
        archive ? undefined : { version: post.version },
        archive ? "DELETE" : "POST",
      );
      resource.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update this post.");
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setApplied(search.trim());
  }
  return (
    <div className="sg-posts">
      <header className="sg-heading">
        <div>
          <span className="sg-heading-icon">
            <FileText />
          </span>
          <div>
            <h1>My Posts</h1>
            <p>Manage drafts, live listings, and archived food posts.</p>
          </div>
        </div>
        <Link className="button" href="/seller/new">
          <Plus size={20} />
          New post
        </Link>
      </header>
      <div className="sg-toolbar">
        <form onSubmit={submit}>
          <label className="sg-search">
            <Search size={19} />
            <input
              aria-label="Search food posts"
              maxLength={160}
              placeholder="Search food posts or shop name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button className="button outline small">Search</button>
        </form>
        <div className="sg-tabs" aria-label="Post status filters">
          {[
            "",
            "draft",
            "live",
            "sold_out",
            "hidden",
            "closed",
            "cancelled",
          ].map((s) => (
            <button
              key={s}
              className={s === status ? "active" : ""}
              aria-pressed={s === status}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {s ? postStatus(s) : "All"}
            </button>
          ))}
        </div>
        <label className="sg-sort">
          Sort
          <select
            aria-label="Sort food posts"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Latest first</option>
            <option value="pickup">Pickup ending soon</option>
            <option value="price">Price: low to high</option>
          </select>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {resource.loading ? (
        <div className="skeleton" role="status" aria-label="Loading posts" />
      ) : resource.error ? (
        <Empty title="Unable to load posts" description={resource.error}>
          <button className="button outline" onClick={resource.reload}>
            Retry
          </button>
        </Empty>
      ) : !resource.data?.items.length ? (
        <Empty
          title="No food posts found"
          description="Try another search or create a new draft."
        >
          <Link className="button" href="/seller/new">
            Create a draft
          </Link>
        </Empty>
      ) : (
        <>
          <p className="fine-print">{resource.data.total} matching posts</p>
          <div className="sg-post-list">
            {resource.data.items.map((p) => (
              <article className="sg-post-card panel" key={p.id}>
                <div className="sg-post-image">
                  {p.images[0] ? (
                    <img
                      src={p.images[0].thumbnail_url}
                      alt={p.title || "Food draft"}
                    />
                  ) : (
                    <div className="sg-placeholder">
                      <Package />
                      <span>No photo yet</span>
                    </div>
                  )}
                  {p.images.length > 0 && (
                    <span>
                      {p.images.length}{" "}
                      {p.images.length === 1 ? "photo" : "photos"}
                    </span>
                  )}
                </div>
                <div className="sg-post-content">
                  <div className="button-row">
                    <PostBadge status={p.status} />
                    <span className="sg-type">
                      {p.post_type === "free" ? "Free to take" : "Sell"}
                    </span>
                    {p.material_edited_at && (
                      <span className="sg-type">Edited</span>
                    )}
                  </div>
                  <h2>{p.title || "Untitled draft"}</h2>
                  <p>{p.description || "Add a description to your draft."}</p>
                  <div className="sg-post-meta">
                    <strong>
                      <Package size={19} />
                      {p.remaining_quantity} portions left
                    </strong>
                    <span>
                      <CalendarDays size={18} />
                      {pickupWindowLabel(p.pickup_start, p.pickup_end)}
                    </span>
                  </div>
                </div>
                <div className="sg-post-actions">
                  <Link
                    className="button outline small"
                    href={"/seller/edit/" + p.id}
                  >
                    <Pencil size={16} />
                    {p.status === "draft" ? "Edit / publish" : "Edit post"}
                  </Link>
                  <button
                    className="button outline small"
                    onClick={() => {
                      setPreview(p);
                      dialog.current?.showModal();
                    }}
                  >
                    <Eye size={16} />
                    Preview
                  </button>
                  {p.status === "live" &&
                    p.remaining_quantity > 0 &&
                    p.pickup_end &&
                    Date.parse(p.pickup_end) > now &&
                    profile?.verification_status === "approved" && (
                      <Link
                        className="button outline small"
                        href={"/food/" + p.id}
                      >
                        View live post
                      </Link>
                    )}
                  {!["draft", "cancelled", "closed"].includes(p.status) && (
                    <button
                      className="button outline small danger-text"
                      disabled={busy === p.id}
                      onClick={() => void remove(p, false)}
                    >
                      Cancel post
                    </button>
                  )}
                  <button
                    className="button outline small danger-text"
                    disabled={busy === p.id}
                    aria-label={"Archive " + (p.title || "draft")}
                    onClick={() => void remove(p, true)}
                  >
                    <Trash2 size={16} />
                    Archive
                  </button>
                </div>
              </article>
            ))}
          </div>
          <nav className="sg-pagination" aria-label="Post pages">
            <span>
              Page {page} · {resource.data.total} posts
            </span>
            <button
              className="button outline small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              className="button outline small"
              disabled={page * 10 >= resource.data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </nav>
        </>
      )}
      <dialog
        aria-label="Food post preview"
        onClose={() => setPreview(null)}
        className="sg-preview-dialog"
        ref={dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button
          className="button outline small"
          onClick={() => dialog.current?.close()}
          autoFocus
        >
          Close preview
        </button>
        {preview && profile && (
          <>
            {preview.category === "fruit_vegetable" && preview.images.length > 0 &&
              profile.verification_status === "approved" && preview.seller_id === profile.user_id &&
              <VisualFreshness key={preview.id + ":" + preview.version} post={preview} />}
            <PostPreview post={preview} profile={profile} review />
          </>
        )}
      </dialog>
    </div>
  );
}
