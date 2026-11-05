"use client";
import { PublicReviews } from "./public-reviews";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  ArrowLeft,
  ArrowRight,
  Camera,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
} from "lucide-react";
import { useAuth, ApiError } from "@/lib/auth";
import { useDemo } from "@/lib/demo";
import {
  marketRequest,
  useResource,
  localInput,
  utcInput,
  type FoodPost,
  type SellerProfile,
  type PostPage,
} from "@/lib/market";
import { Empty, PageTitle } from "./ui";
import { SellerReservations } from "./reservations";
const errorText = (e: unknown) =>
  e instanceof ApiError && e.code === "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN"
    ? "This pickup time cannot be moved earlier because customers have already reserved this food."
    : e instanceof Error
      ? e.message
      : "The request could not be completed.";
export default function Seller({ path }: { path: string[] }) {
  if (path[1] === "new" || path[1] === "edit")
    return <EditorLoader id={path[2]} />;
  if (path[1] === "profile") return <ShopProfile />;
  if (path[1] === "orders" || path[1] === "collect")
    return <SellerReservations collect={path[1] === "collect"} />;
  return <SellerPosts dashboard={!path[1]} />;
}
function SellerPosts({ dashboard }: { dashboard: boolean }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useResource<PostPage>(
    "/seller/posts?limit=20&page=" + page,
  );
  const profile = useResource<{ profile: SellerProfile }>("/seller/profile");
  const { notify } = useDemo();
  const [busy, setBusy] = useState("");
  async function remove(p: FoodPost, archive: boolean) {
    if (
      !confirm(
        archive
          ? "Archive this post? Existing records will be preserved."
          : "Cancel this post? Reserved orders, if any, will be cancelled and customers notified.",
      )
    )
      return;
    setBusy(p.id);
    try {
      if (archive)
        await marketRequest(
          "/seller/posts/" + p.id + "?version=" + p.version,
          undefined,
          "DELETE",
        );
      else
        await marketRequest("/seller/posts/" + p.id + "/cancel", {
          version: p.version,
        });
      notify(
        archive
          ? "Post archived or cancelled as required by existing reservations."
          : "Post cancelled. Required notifications queued.",
      );
      setPage(1);
      reload();
    } catch (e) {
      notify(errorText(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <PageTitle
        title={dashboard ? "Seller dashboard" : "My posts"}
        description="Manage your shop’s food posts."
      >
        <Link href="/seller/new" className="button">
          <Plus size={17} />
          New post
        </Link>
      </PageTitle>
      {dashboard &&
        profile.data?.profile.verification_status === "approved" && (
          <PublicReviews sellerID={profile.data.profile.user_id} />
        )}
      {profile.data && (
        <div
          className={
            "notice " +
            (profile.data.profile.verification_status === "approved"
              ? "success"
              : "")
          }
        >
          <ShieldCheck size={22} />
          <div>
            <strong>
              {profile.data.profile.verification_status === "approved"
                ? "Your shop is verified"
                : profile.data.profile.verification_status === "pending"
                  ? "Your verification is in progress"
                  : "Your application was rejected"}
            </strong>
            <p>
              {profile.data.profile.rejection_reason ||
                "Drafts can be saved. Only approved Sellers can publish."}
            </p>
          </div>
          <Link className="text-button" href="/seller/profile">
            Shop profile
          </Link>
        </div>
      )}
      {loading ? (
        <div className="skeleton" role="status" aria-label="Loading posts" />
      ) : error ? (
        <Empty title="Unable to load posts" description={error}>
          <button className="button outline" onClick={reload}>
            Retry
          </button>
        </Empty>
      ) : !data?.items.length ? (
        <Empty
          title="No food posts yet"
          description="Create a draft, add photos and publish after your shop is approved."
        >
          <Link className="button" href="/seller/new">
            Create a draft
          </Link>
        </Empty>
      ) : (
        <>
          <div className="section-heading">
            <h2>{dashboard ? "Recent posts" : "Food posts"}</h2>
            <span className="muted">{data.total} posts</span>
          </div>
          <div className="food-grid">
            {data.items.map((p) => (
              <article className="panel seller-post" key={p.id}>
                {p.images[0] ? (
                  <img
                    className="manage-post-photo"
                    src={p.images[0].thumbnail_url}
                    alt={p.title || "Food draft"}
                  />
                ) : (
                  <div className="empty-photo">No photo yet</div>
                )}
                <span className={"status " + p.status}>
                  {p.status.replaceAll("_", " ")}
                </span>
                {p.material_edited_at && <span className="status">Edited</span>}
                <h2>{p.title || "Untitled draft"}</h2>
                <p>
                  {p.remaining_quantity} / {p.total_quantity} packs available
                </p>
                <div className="post-actions">
                  <Link className="text-button" href={"/seller/edit/" + p.id}>
                    Edit post
                  </Link>
                  {p.status !== "draft" && p.status !== "cancelled" && (
                    <button
                      className="text-button danger-text"
                      disabled={busy === p.id}
                      onClick={() => void remove(p, false)}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    className="icon-btn danger-text"
                    aria-label={"Archive " + (p.title || "draft")}
                    disabled={busy === p.id}
                    onClick={() => void remove(p, true)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
          {data.total > 20 && (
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
                disabled={page * 20 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
export function ShopProfile() {
  const resource = useResource<{ profile: SellerProfile }>("/seller/profile");
  if (resource.loading)
    return (
      <div
        className="skeleton"
        role="status"
        aria-label="Loading shop profile"
      />
    );
  if (resource.error || !resource.data)
    return (
      <Empty title="Unable to load shop profile" description={resource.error}>
        <button className="button" onClick={resource.reload}>
          Retry
        </button>
      </Empty>
    );
  return (
    <ProfileForm
      key={
        resource.data.profile.user_id +
        resource.data.profile.verification_status
      }
      initial={resource.data.profile}
      onSave={resource.reload}
    />
  );
}
function ProfileForm({
  initial,
  onSave,
}: {
  initial: SellerProfile;
  onSave: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { notify } = useDemo();
  const auth = useAuth();
  const patch = (key: keyof SellerProfile, value: string) =>
    setForm((s) => ({ ...s, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await marketRequest<{ profile: SellerProfile }>(
        "/seller/profile",
        {
          shop_name: form.shop_name,
          address: form.address,
          city: form.city,
          area: form.area,
          shop_phone: form.shop_phone,
        },
        "PUT",
      );
      setForm(result.profile);
      notify("Shop profile saved.");
      await auth.reload();
      onSave();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Shop profile"
        description="Your shop details and verification status."
      />
      <div className="notice">
        <div>
          <strong>Verification: {initial.verification_status}</strong>
          {initial.rejection_reason && <p>{initial.rejection_reason}</p>}
          {initial.verification_status === "rejected" && (
            <p>Reapplication is not connected yet.</p>
          )}
        </div>
      </div>
      <form className="editor panel" onSubmit={submit}>
        <label className="field">
          Shop name
          <input
            value={form.shop_name}
            onChange={(e) => patch("shop_name", e.target.value)}
            required
            maxLength={160}
            disabled={initial.verification_status === "approved"}
          />
        </label>
        <label className="field">
          Shop address
          <textarea
            value={form.address}
            onChange={(e) => patch("address", e.target.value)}
            required
            maxLength={500}
            disabled={initial.verification_status === "approved"}
          />
        </label>
        {initial.verification_status === "approved" && (
          <p className="muted">
            Approved shop identity details are locked pending the
            re-verification policy.
          </p>
        )}
        <div className="form-two">
          <label className="field">
            City
            <input
              value={form.city}
              onChange={(e) => patch("city", e.target.value)}
              maxLength={120}
            />
          </label>
          <label className="field">
            Area
            <input
              value={form.area}
              onChange={(e) => patch("area", e.target.value)}
              maxLength={120}
            />
          </label>
        </div>
        <label className="field">
          Shop contact phone
          <input
            type="tel"
            value={form.shop_phone}
            onChange={(e) => patch("shop_phone", e.target.value)}
          />
          <small>This does not change your sign-in phone number.</small>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
      </form>
    </>
  );
}
function EditorLoader({ id }: { id?: string }) {
  const post = useResource<{ post: FoodPost }>(
    id ? "/seller/posts/" + id : null,
  );
  const profile = useResource<{ profile: SellerProfile }>("/seller/profile");
  if (profile.loading || (id && post.loading))
    return (
      <div className="skeleton" role="status" aria-label="Loading editor" />
    );
  if (profile.error || (id && post.error) || !profile.data)
    return (
      <Empty
        title="Unable to load editor"
        description={profile.error || post.error}
      />
    );
  return (
    <PostEditor
      key={id || "new"}
      initial={post.data?.post}
      profile={profile.data.profile}
    />
  );
}
function PostEditor({
  initial,
  profile,
}: {
  initial?: FoodPost;
  profile: SellerProfile;
}) {
  const router = useRouter();
  const { notify } = useDemo();
  const [post, setPost] = useState<FoodPost | null>(initial || null);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState((initial?.images || []).map((i) => i.id));
  const [form, setForm] = useState({
    title: initial?.title || "",
    description: initial?.description || "",
    category: initial?.category || "bakery",
    post_type: initial?.post_type || "sell",
    unit_price: initial?.unit_price || "",
    total_quantity: String(initial?.total_quantity || 5),
    max_per_user: String(initial?.max_per_user || 1),
    pickup_start: localInput(initial?.pickup_start || null),
    pickup_end: localInput(initial?.pickup_end || null),
    cooked_at: localInput(initial?.cooked_at || null),
    consume_within_hours: String(initial?.consume_within_hours || 4),
    storage_type: initial?.storage_type || "room_temp",
    ingredients: initial?.ingredients || "",
    allergens: initial?.allergens.join(", ") || "",
  });
  const patch = (key: string, value: string) =>
    setForm((s) => ({ ...s, [key]: value }));
  const safetyLocked = Boolean(
    post &&
    post.status !== "draft" &&
    post.pickup_start &&
    new Date().getTime() >= Date.parse(post.pickup_start) - 30 * 60000,
  );
  function payload(publish: boolean) {
    return {
      title: form.title,
      description: form.description,
      category: form.category,
      post_type: form.post_type,
      unit_price: form.post_type === "free" ? null : form.unit_price || null,
      total_quantity: Number(form.total_quantity),
      max_per_user: Number(form.max_per_user),
      pickup_start:
        initial?.pickup_start &&
        form.pickup_start === localInput(initial.pickup_start)
          ? initial.pickup_start
          : utcInput(form.pickup_start),
      pickup_end:
        initial?.pickup_end &&
        form.pickup_end === localInput(initial.pickup_end)
          ? initial.pickup_end
          : utcInput(form.pickup_end),
      cooked_at: utcInput(form.cooked_at),
      consume_within_hours: Number(form.consume_within_hours),
      storage_type: form.storage_type,
      ingredients: form.ingredients,
      allergens: form.allergens
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      status: publish ? "live" : post?.status || "draft",
      version: post?.version || 0,
      image_order: order.map(Number),
    };
  }
  async function draft() {
    if (post) return post;
    const result = await marketRequest<{ post: FoodPost }>("/seller/posts", {
      ...payload(false),
      image_order: [],
    });
    setPost(result.post);
    return result.post;
  }
  async function save(publish = false) {
    setBusy(true);
    setError("");
    try {
      if (publish && profile.verification_status !== "approved")
        throw Error("Your shop must be approved before publishing.");
      const p = await draft();
      const input = { ...payload(publish), version: p.version };
      if (
        p.status !== "draft" &&
        !confirm(
          "Save these post changes? If active reservations are affected, notifications and cancellation eligibility will be recorded.",
        )
      )
        return;
      const result = await marketRequest<{ post: FoodPost }>(
        "/seller/posts/" + p.id,
        input,
        "PUT",
      );
      setPost(result.post);
      notify(publish ? "Post published." : "Post saved.");
      if (publish) router.push("/seller/posts");
      else if (!initial) router.replace("/seller/edit/" + result.post.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      if (file.size > 5 * 1024 * 1024)
        throw Error("Choose an image up to 5 MB.");
      const p = await draft();
      const data = new FormData();
      data.append("version", String(p.version));
      data.append("image", file);
      const result = await marketRequest<{ post: FoodPost }>(
        "/seller/posts/" + p.id + "/images",
        data,
      );
      setPost(result.post);
      setOrder(result.post.images.map((i) => i.id));
      notify("Image processed and saved.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    if (
      !post ||
      !confirm(
        "Remove this image from the post? Its historical reference will be preserved.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await marketRequest<{ post: FoodPost }>(
        "/seller/posts/" +
          post.id +
          "/images/" +
          id +
          "?version=" +
          post.version,
        undefined,
        "DELETE",
      );
      setPost(result.post);
      setOrder(result.post.images.map((i) => i.id));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function move(id: string, direction: number) {
    setOrder((ids) => {
      const copy = [...ids];
      const index = copy.indexOf(id);
      const target = index + direction;
      if (target >= 0 && target < copy.length)
        [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }
  const images = order
    .map((id) => post?.images.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
  return (
    <>
      <PageTitle
        title={initial ? "Edit food post" : "New food post"}
        description="Add photos, food information and pickup details."
      >
        <button
          className="button outline"
          disabled={busy}
          onClick={() => void save(false)}
        >
          {post?.status && post.status !== "draft"
            ? "Save changes"
            : "Save draft"}
        </button>
      </PageTitle>
      {profile.verification_status !== "approved" && (
        <div className="notice">
          <p>You can save drafts. Publishing requires Admin approval.</p>
        </div>
      )}
      {safetyLocked && (
        <div className="notice">
          <p>Safety information is locked starting 30 minutes before pickup.</p>
        </div>
      )}
      <div className="wizard-progress">
        {["Photos", "Food", "Food information", "Pickup & review"].map(
          (s, i) => (
            <span className={step >= i + 1 ? "active" : ""} key={s}>
              <b>{i + 1}</b>
              {s}
            </span>
          ),
        )}
      </div>
      <form
        className="editor panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 4) setStep(step + 1);
          else void save(post?.status === "draft" || !post);
        }}
      >
        {step === 1 ? (
          <>
            <h2>Food photos</h2>
            <p>
              JPEG, PNG or WebP. Up to 5 MB each and 5 active images per post.
            </p>
            <label className="upload-box">
              <Camera size={34} />
              <strong>
                {busy ? "Processing image…" : "Upload a food photo"}
              </strong>
              <input
                aria-label="Food photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                disabled={busy || safetyLocked}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </label>
            <div className="uploaded-images">
              {images.map((img, i) => (
                <div key={img.id}>
                  <img src={img.thumbnail_url} alt={"Food photo " + (i + 1)} />
                  <div className="post-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={"Move image " + (i + 1) + " earlier"}
                      disabled={i === 0 || busy}
                      onClick={() => move(img.id, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={"Move image " + (i + 1) + " later"}
                      disabled={i === images.length - 1 || busy}
                      onClick={() => move(img.id, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger-text"
                      aria-label={"Remove image " + (i + 1)}
                      disabled={busy || safetyLocked}
                      onClick={() => void remove(img.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : step === 2 ? (
          <>
            <h2>Food details</h2>
            <label className="field">
              Food name
              <input
                required
                maxLength={160}
                value={form.title}
                onChange={(e) => patch("title", e.target.value)}
              />
            </label>
            <label className="field">
              Description
              <textarea
                maxLength={20000}
                value={form.description}
                onChange={(e) => patch("description", e.target.value)}
              />
            </label>
            <label className="field">
              Category
              <select
                disabled={safetyLocked}
                value={form.category}
                onChange={(e) => patch("category", e.target.value)}
              >
                {[
                  ["fruit_vegetable", "Fruit & vegetables"],
                  ["cooked", "Cooked food"],
                  ["bakery", "Bakery"],
                  ["packaged", "Packaged food"],
                  ["other", "Other"],
                ].map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.post_type === "free"}
                onChange={(e) => {
                  patch("post_type", e.target.checked ? "free" : "sell");
                  if (e.target.checked) patch("unit_price", "");
                }}
              />
              Share for free
            </label>
            {form.post_type === "sell" && (
              <label className="field">
                Unit price (BDT)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={form.unit_price}
                  onChange={(e) => patch("unit_price", e.target.value)}
                />
              </label>
            )}
            <div className="form-two">
              <label className="field">
                Total quantity
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={form.total_quantity}
                  onChange={(e) => patch("total_quantity", e.target.value)}
                />
              </label>
              <label className="field">
                Maximum per consumer
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={form.max_per_user}
                  onChange={(e) => patch("max_per_user", e.target.value)}
                />
              </label>
            </div>
          </>
        ) : step === 3 ? (
          <>
            <h2>Seller-declared food information</h2>
            {form.category === "cooked" && (
              <label className="field">
                Preparation time (Dhaka)
                <input
                  type="datetime-local"
                  disabled={safetyLocked}
                  required
                  value={form.cooked_at}
                  onChange={(e) => patch("cooked_at", e.target.value)}
                />
              </label>
            )}
            <label className="field">
              Consume within (hours)
              <input
                type="number"
                min="1"
                required
                disabled={safetyLocked}
                value={form.consume_within_hours}
                onChange={(e) => patch("consume_within_hours", e.target.value)}
              />
            </label>
            <label className="field">
              Storage
              <select
                disabled={safetyLocked}
                value={form.storage_type}
                onChange={(e) => patch("storage_type", e.target.value)}
              >
                <option value="room_temp">Room temperature</option>
                <option value="refrigerated">Refrigerated</option>
                <option value="hot_held">Kept warm</option>
                <option value="frozen">Frozen</option>
              </select>
            </label>
            <label className="field">
              Ingredients
              <textarea
                disabled={safetyLocked}
                value={form.ingredients}
                onChange={(e) => patch("ingredients", e.target.value)}
              />
            </label>
            <label className="field">
              Allergens, separated by commas
              <input
                disabled={safetyLocked}
                value={form.allergens}
                onChange={(e) => patch("allergens", e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <h2>Pickup & review</h2>
            <label className="field">
              Pickup starts (Dhaka)
              <input
                type="datetime-local"
                required
                value={form.pickup_start}
                onChange={(e) => patch("pickup_start", e.target.value)}
              />
            </label>
            <label className="field">
              Pickup ends (Dhaka)
              <input
                type="datetime-local"
                required
                value={form.pickup_end}
                onChange={(e) => patch("pickup_end", e.target.value)}
              />
            </label>
            <div className="notice">
              <div>
                <strong>Pickup location</strong>
                <p>
                  {post?.pickup_address || profile.address}
                  <br />
                  {post?.area || profile.area}, {post?.city || profile.city}
                </p>
                <Link className="text-button" href="/seller/profile">
                  Shop profile
                </Link>
              </div>
            </div>
            <div className="reserve-summary">
              {images[0] && (
                <img src={images[0].thumbnail_url} alt={form.title} />
              )}
              <div>
                <h3>{form.title || "Untitled post"}</h3>
                <p>
                  {form.total_quantity} packs · {form.max_per_user} per consumer
                </p>
                <strong>
                  {form.post_type === "free"
                    ? "Free"
                    : "BDT " + form.unit_price + " per pack"}
                </strong>
              </div>
            </div>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          {step > 1 ? (
            <button
              type="button"
              className="button outline"
              onClick={() => setStep(step - 1)}
            >
              <ArrowLeft size={16} />
              Back
            </button>
          ) : (
            <Link className="text-button" href="/seller/posts">
              Cancel
            </Link>
          )}
          <button
            className="button"
            disabled={
              busy ||
              (step === 4 &&
                (post?.status === "draft" || !post) &&
                profile.verification_status !== "approved")
            }
          >
            {busy
              ? "Saving…"
              : step < 4
                ? "Continue"
                : post?.status === "draft" || !post
                  ? "Publish post"
                  : "Save changes"}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </>
  );
}
