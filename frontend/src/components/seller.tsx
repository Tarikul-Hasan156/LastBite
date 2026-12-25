"use client";
import { VisualFreshness, choices } from "./visual-freshness";
import { RecordReference } from "./record-reference";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState, useRef, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Trash2,
  ArrowUp,
  ArrowDown,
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
} from "@/lib/market";
import { Empty, PageTitle } from "./ui";
import { SellerFoodPosts } from "./seller-posts";
import { PostPreview, PublishedPost, usePostClock } from "./seller-post-ui";
import { SellerReservations } from "./reservations";
import {
  SellerDashboard,
  SellerReviews,
  useSellerWorkspace,
} from "./seller-workspace";
import { SellerReservationPage } from "./seller-reservation";
const uncertainResponse = (e: unknown) =>
  !(e instanceof ApiError) || e.code === "UNAVAILABLE" || e.status >= 500;
const errorText = (e: unknown) =>
  e instanceof ApiError && e.code === "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN"
    ? "This pickup time cannot be moved earlier because customers have already reserved this food."
    : e instanceof Error
      ? e.message
      : "The request could not be completed.";
export default function Seller({ path }: { path: string[] }) {
  if (!path[1]) return <SellerDashboard />;
  if (path[1] === "reviews") return <SellerReviews />;
  if (path[1] === "reservations")
    return (
      <SellerReservationPage id={path[2] || ""} verify={path[3] === "verify"} />
    );
  if (path[1] === "new" || path[1] === "edit")
    return <EditorLoader id={path[2]} />;
  if (path[1] === "profile") return <ShopProfile />;
  if (path[1] === "orders" || path[1] === "collect")
    return <SellerReservations collect={path[1] === "collect"} />;
  return <SellerFoodPosts />;
}
export function ShopProfile() {
  const workspace = useSellerWorkspace();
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
      onSave={() => {
        resource.reload();
        workspace.reload();
      }}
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
      <div className="notice" id="business-verification">
        <div>
          <strong>Verification: {initial.verification_status}</strong>
          {initial.rejection_reason && <p>{initial.rejection_reason}</p>}
          {initial.verification_status === "rejected" && (
            <p>Reapplication is not connected yet.</p>
          )}
        </div>
      </div>
      <RecordReference value={initial.reference} label="Shop reference" />
      <form className="editor panel" onSubmit={submit}>
        <label className="field">
          Shop name
          <input
            name="shop_name"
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
            name="address"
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
              name="city"
              value={form.city}
              onChange={(e) => patch("city", e.target.value)}
              maxLength={120}
            />
          </label>
          <label className="field">
            Area
            <input
              name="area"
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
            name="shop_phone"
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
  const { notify } = useDemo();
  const [post, setPost] = useState<FoodPost | null>(initial || null);
  const currentPost = useRef<FoodPost | null>(initial || null);
  const mutation = useRef(false);
  const uploadHashes = useRef(new Map<string, string>());
  const now = usePostClock();
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const [published, setPublished] = useState<FoodPost | null>(null);
  const options = useResource<{
    freshness_reports?: boolean;
    max_image_bytes: number;
    max_images: number;
    image_types: string[];
  }>("/seller/post-options");
  function acceptPost(value: FoodPost) {
    currentPost.current = value;
    setPost(value);
  }

  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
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
    consume_by: localInput(initial?.consume_by || null),
    storage_type: initial?.storage_type || "room_temp",
    ingredients: initial?.ingredients || "",
    allergens: initial?.allergens.join(", ") || "",
  });
  const [produce, setProduce] = useState(initial?.produce || "");
  const [reviewed, review] = useState("");
  const fruit =
    options.data?.freshness_reports && form.category === "fruit_vegetable";
  const fifth = fruit && !!choices[produce];
  const patch = (key: string, value: string) =>
    setForm((s) => ({ ...s, [key]: value }));
  const safetyLocked = Boolean(
    post &&
    post.status !== "draft" &&
    post.pickup_start &&
    now >= Date.parse(post.pickup_start) - 30 * 60000,
  );
  function payload(publish: boolean) {
    const saved = currentPost.current;
    const timestamp = (value: string, original: string | null | undefined) =>
      original && value === localInput(original) ? original : utcInput(value);
    return {
      title: form.title,
      description: form.description,
      category: form.category,
      post_type: form.post_type,
      unit_price: form.post_type === "free" ? null : form.unit_price || null,
      total_quantity: Number(form.total_quantity),
      max_per_user: Number(form.max_per_user || 1),
      pickup_start: timestamp(form.pickup_start, saved?.pickup_start),
      pickup_end: timestamp(form.pickup_end, saved?.pickup_end),
      cooked_at: timestamp(form.cooked_at, saved?.cooked_at),
      consume_within_hours: Number(form.consume_within_hours),
      consume_by: timestamp(form.consume_by, saved?.consume_by),
      clear_consume_by: !!saved?.consume_by && !form.consume_by,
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
    if (currentPost.current) return currentPost.current;
    if (uncertainCreate)
      throw Error(
        "The draft creation result is unknown. Check My Posts before starting another draft.",
      );
    const result = await marketRequest<{ post: FoodPost }>("/seller/posts", {
      ...payload(false),
      image_order: [],
    });
    acceptPost(result.post);
    return result.post;
  }
  function validatePublication() {
    const issues: {
      field: keyof typeof form | "image";
      message: string;
      step: number;
    }[] = [];
    if (!form.title.trim())
      issues.push({ field: "title", message: "Enter a food title.", step: 2 });
    if (
      !Number.isInteger(Number(form.total_quantity)) ||
      Number(form.total_quantity) < 1 ||
      Number(form.total_quantity) > 4294967295
    )
      issues.push({
        field: "total_quantity",
        message: "Enter a positive whole quantity.",
        step: 2,
      });
    if (
      !Number.isInteger(Number(form.max_per_user || 1)) ||
      Number(form.max_per_user || 1) < 1 ||
      Number(form.max_per_user || 1) > 4294967295
    )
      issues.push({
        field: "max_per_user",
        message: "Enter a positive per-consumer quantity limit.",
        step: 2,
      });
    if (
      form.post_type === "sell" &&
      (!/^\d{1,8}(\.\d{1,2})?$/.test(form.unit_price) ||
        Number(form.unit_price) <= 0)
    )
      issues.push({
        field: "unit_price",
        message: "Enter a positive BDT price with at most two decimal places.",
        step: 2,
      });
    if (form.category === "cooked" && !form.cooked_at)
      issues.push({
        field: "cooked_at",
        message: "Declare when this food was prepared.",
        step: 3,
      });
    if (
      !Number.isInteger(Number(form.consume_within_hours)) ||
      Number(form.consume_within_hours) < 1 ||
      Number(form.consume_within_hours) > 65535
    )
      issues.push({
        field: "consume_within_hours",
        message: "Enter a positive consume-within duration.",
        step: 3,
      });
    if (!form.pickup_start)
      issues.push({
        field: "pickup_start",
        message: "Choose a pickup start.",
        step: 4,
      });
    if (!form.pickup_end || form.pickup_end <= form.pickup_start)
      issues.push({
        field: "pickup_end",
        message: "Choose a pickup end after the start.",
        step: 4,
      });
    if (!order.length)
      issues.push({
        field: "image",
        message: "Upload at least one food photo before publishing.",
        step: 1,
      });
    const first = issues[0];
    if (!first) return true;
    setError(first.message);
    setStep(first.step);
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>(
        `[name="${first.field}"]`,
      );
      field?.focus();
      field?.scrollIntoView({ block: "center", behavior: "auto" });
    });
    return false;
  }
  async function save(publish = false, advance = false) {
    if (mutation.current || uncertainCreate) return;
    if ((publish || advance) && !validatePublication()) return;
    mutation.current = true;
    setBusy(true);
    setError("");
    try {
      if (publish && profile.verification_status !== "approved")
        throw new ApiError(
          403,
          "SELLER_APPROVAL_REQUIRED",
          "Your shop must be approved before publishing.",
        );
      const p = await draft();
      const input = {
        ...payload(publish),
        prepare_report: advance || undefined,
        version: p.version,
        produce: fruit ? produce : undefined,
        reviewed_assessment_id:
          step === 5 && !advance && (publish || p.status !== "draft")
            ? reviewed
            : undefined,
      };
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
      acceptPost(result.post);
      if (advance) {
        review("");
        setStep(5);
      }
      if (!advance) notify(publish ? "Post published." : "Post saved.");
      setOrder(result.post.images.map((i) => i.id));
      if (publish) setPublished(result.post);
      // Keep this mounted wizard and post identity; reload restores the saved draft.
      window.history.replaceState(null, "", "/seller/edit/" + result.post.id);
    } catch (e) {
      if (uncertainResponse(e)) {
        const known = currentPost.current;
        if (known) {
          try {
            const actual = await marketRequest<{ post: FoodPost }>(
              "/seller/posts/" + known.id,
            );
            acceptPost(actual.post);
            if (publish && actual.post.status !== "draft") {
              setPublished(actual.post);
              window.history.replaceState(
                null,
                "",
                "/seller/edit/" + actual.post.id,
              );
            } else
              setError(
                "The save result was uncertain. Current version refreshed; your entered values are preserved. Review before saving again.",
              );
          } catch {
            setError(
              "Unable to confirm the saved state. Reopen this post from My Posts before retrying.",
            );
            setUncertainCreate(true);
          }
        } else {
          setUncertainCreate(true);
          setError(
            "Draft creation could not be confirmed. Check My Posts before creating another draft.",
          );
        }
      } else {
        setError(errorText(e));
        setConflict(e instanceof ApiError && e.code === "VERSION_CONFLICT");
        if (e instanceof ApiError && e.code !== "VERSION_CONFLICT") {
          if (e.code === "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN") setStep(4);
          else if (e.code === "SAFETY_EDIT_LOCKED") setStep(3);
          else if (e.code === "INVALID_INPUT") {
            const text = e.message.toLowerCase();
            if (/image|photo/.test(text)) setStep(1);
            else if (
              /quantity|per.consumer|price|title|category|sell or free/.test(
                text,
              )
            )
              setStep(2);
            else if (
              /storage|consume|preparation|ingredient|allergen|safety/.test(
                text,
              )
            )
              setStep(3);
            else if (/pickup|location/.test(text)) setStep(4);
          }
        }
      }
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (mutation.current || !options.data || safetyLocked || uncertainCreate)
      return;
    mutation.current = true;
    setBusy(true);
    setError("");
    try {
      if (file.size > options.data.max_image_bytes || file.size === 0)
        throw new ApiError(
          400,
          "INVALID_IMAGE",
          "Choose a nonempty image within the displayed size limit.",
        );
      if (!options.data.image_types.includes(file.type))
        throw new ApiError(
          400,
          "INVALID_IMAGE",
          "Choose a JPEG, PNG or WebP image.",
        );
      if ((currentPost.current?.images.length || 0) >= options.data.max_images)
        throw new ApiError(
          400,
          "INVALID_IMAGE",
          "The image count limit has been reached.",
        );
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
        ),
      )
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const previous = uploadHashes.current.get(digest);
      if (
        previous &&
        currentPost.current?.images.some((image) => image.id === previous)
      )
        throw new ApiError(
          400,
          "DUPLICATE_IMAGE",
          "This photo was already uploaded in this editor.",
        );
      const p = await draft();
      const data = new FormData();
      data.append("version", String(p.version));
      data.append("image", file);
      const result = await marketRequest<{ post: FoodPost }>(
        "/seller/posts/" + p.id + "/images",
        data,
      );
      acceptPost(result.post);
      setOrder(result.post.images.map((i) => i.id));
      const added = result.post.images.find(
        (image) => !p.images.some((old) => old.id === image.id),
      );
      if (added) uploadHashes.current.set(digest, added.id);
      window.history.replaceState(null, "", "/seller/edit/" + result.post.id);
      notify("Image processed and saved.");
    } catch (e) {
      if (uncertainResponse(e) && !currentPost.current) {
        setUncertainCreate(true);
        setError(
          "Draft creation could not be confirmed. Check My Posts before trying again.",
        );
      } else {
        setError(errorText(e));
        if (currentPost.current && uncertainResponse(e)) {
          try {
            const actual = await marketRequest<{ post: FoodPost }>(
              "/seller/posts/" + currentPost.current.id,
            );
            acceptPost(actual.post);
            setOrder(actual.post.images.map((i) => i.id));
            setError(
              "The upload result was uncertain. Saved images and version have been refreshed. Check the gallery before uploading again.",
            );
          } catch {
            setUncertainCreate(true);
          }
        }
      }
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function remove(id: string) {
    if (
      !post ||
      mutation.current ||
      !confirm(
        "Remove this image from the post? Its historical reference will be preserved.",
      )
    )
      return;
    mutation.current = true;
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
      acceptPost(result.post);
      setOrder(result.post.images.map((i) => i.id));
    } catch (e) {
      setError(errorText(e));
    } finally {
      mutation.current = false;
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
  const preview: FoodPost = {
    id: post?.id || "",
    seller_id: profile.user_id,
    title: form.title,
    description: form.description,
    category: form.category,
    post_type: form.post_type as FoodPost["post_type"],
    unit_price: form.post_type === "free" ? null : form.unit_price,
    total_quantity: Number(form.total_quantity) || 0,
    remaining_quantity: post?.remaining_quantity || 0,
    max_per_user: Number(form.max_per_user || 1) || 1,
    pickup_start: utcInput(form.pickup_start),
    pickup_end: utcInput(form.pickup_end),
    cooked_at: utcInput(form.cooked_at),
    consume_within_hours: Number(form.consume_within_hours) || 0,
    consume_by: utcInput(form.consume_by),
    storage_type: form.storage_type,
    ingredients: form.ingredients,
    allergens: form.allergens
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
    status: post?.status || "draft",
    version: post?.version || 0,
    pickup_address:
      post && post.status !== "draft" ? post.pickup_address : profile.address,
    city: post && post.status !== "draft" ? post.city : profile.city,
    area: post && post.status !== "draft" ? post.area : profile.area,
    material_edited_at: post?.material_edited_at || null,
    shop_name: profile.shop_name,
    rating: null,
    images,
    warnings: post?.warnings || [],
  };
  if (published)
    return (
      <div className="sg-editor">
        <PublishedPost
          initial={published}
          profile={profile}
          onEdit={() => setPublished(null)}
        />
      </div>
    );
  return (
    <div className="sg-editor">
      <p className="sg-breadcrumb">
        <Link href="/seller/posts">Food Posts</Link>
        <span>›</span>
        {initial ? "Edit Post" : "Create New Post"}
      </p>
      <PageTitle
        title={initial ? "Edit food post" : "Create New Post"}
        description="Add photos, food information and pickup details."
      >
        <button
          className="button outline"
          disabled={busy || uncertainCreate}
          onClick={() => void save(false)}
        >
          {post?.status && post.status !== "draft"
            ? "Save changes"
            : "Save draft"}
        </button>
      </PageTitle>
      <RecordReference value={post?.reference} label="Food reference" />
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
      <nav className="sg-stepper" aria-label="Post creation steps">
        {[
          "Photos",
          "Basics",
          "Food information",
          "Pickup & review",
          ...(fifth ? ["ML Report"] : []),
        ].map((s, i) => (
          <button
            type="button"
            className={
              step === i + 1 ? "active" : step > i + 1 ? "complete" : ""
            }
            aria-current={step === i + 1 ? "step" : undefined}
            key={s}
            disabled={busy || (i === 4 && step !== 5)}
            onClick={() => setStep(i + 1)}
          >
            <b>{i + 1}</b>
            {s}
          </button>
        ))}
      </nav>
      <div className={"sg-editor-grid sg-step-" + step}>
        <form
          className="editor panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 4) setStep(step + 1);
            else if (step === 4 && fifth) void save(false, true);
            else if (step !== 5 || reviewed)
              void save(post?.status === "draft" || !post);
          }}
        >
          {step === 1 ? (
            <>
              <h2>
                <Camera size={24} /> Photos
              </h2>
              <p className="muted">
                Add clear, appetizing photos and choose your cover image.
              </p>
              <p>
                {options.data
                  ? `JPEG, PNG or WebP. Up to ${options.data.max_image_bytes / 1048576} MB each and ${options.data.max_images} active images per post.`
                  : "Loading secure upload limits…"}
              </p>
              {options.error && (
                <p role="alert" className="form-error">
                  Unable to load upload limits.{" "}
                  <button type="button" onClick={options.reload}>
                    Retry
                  </button>
                </p>
              )}
              <label
                className="upload-box"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const file = event.dataTransfer.files[0];
                  if (event.dataTransfer.files.length > 1)
                    setError("Upload one image at a time.");
                  else if (file) void upload(file);
                }}
              >
                <Camera size={34} />
                <strong>
                  {busy ? "Processing image…" : "Drag and drop a photo here"}
                </strong>
                <span>or</span>
                <span className="button">Upload photos</span>
                <strong className="sr-only">Choose photo</strong>
                <input
                  name="image"
                  aria-label="Food photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={
                    busy ||
                    safetyLocked ||
                    !options.data ||
                    uncertainCreate ||
                    images.length >= (options.data?.max_images || 0)
                  }
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <h3>
                Uploaded photos ({images.length}
                {options.data ? " / " + options.data.max_images : ""})
              </h3>
              <p className="fine-print">
                First photo is the cover. Use the arrow controls to reorder,
                then save.
              </p>
              <div className="uploaded-images">
                {images.map((img, i) => (
                  <div key={img.id}>
                    <img
                      src={img.thumbnail_url}
                      alt={"Food photo " + (i + 1)}
                    />
                    {i === 0 && <span className="sg-cover">Cover image</span>}
                    <div className="post-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={"Move image " + (i + 1) + " earlier"}
                        disabled={i === 0 || busy || safetyLocked}
                        onClick={() => move(img.id, -1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={"Move image " + (i + 1) + " later"}
                        disabled={
                          i === images.length - 1 || busy || safetyLocked
                        }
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
              <h2>Basics</h2>
              <p className="muted">
                Set up the key details for your food listing.
              </p>
              <label className="field">
                Food name
                <input
                  required
                  maxLength={160}
                  name="title"
                  value={form.title}
                  onChange={(e) => patch("title", e.target.value)}
                />
              </label>
              <fieldset className="sg-listing-type">
                <legend>Listing type</legend>
                <div>
                  <label className={form.post_type === "free" ? "active" : ""}>
                    <input
                      type="radio"
                      name="post_type"
                      aria-label="Share for free"
                      checked={form.post_type === "free"}
                      onChange={() => {
                        patch("post_type", "free");
                        patch("unit_price", "");
                      }}
                    />
                    Free to take
                  </label>
                  <label className={form.post_type === "sell" ? "active" : ""}>
                    <input
                      type="radio"
                      name="post_type"
                      aria-label="Sell food"
                      checked={form.post_type === "sell"}
                      onChange={() => patch("post_type", "sell")}
                    />
                    Sell
                  </label>
                </div>
              </fieldset>

              <div className="form-two">
                <label className="field">
                  Category
                  <select
                    disabled={safetyLocked}
                    name="category"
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

                {form.post_type === "sell" && (
                  <label className="field">
                    Unit price (BDT)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      name="unit_price"
                      value={form.unit_price}
                      onChange={(e) => patch("unit_price", e.target.value)}
                    />
                  </label>
                )}
              </div>
              <div className="form-two">
                <label className="field">
                  Total quantity
                  <input
                    type="number"
                    min="1"
                    max="4294967295"
                    step="1"
                    required
                    name="total_quantity"
                    value={form.total_quantity}
                    onChange={(e) => patch("total_quantity", e.target.value)}
                  />
                </label>
                <label className="field">
                  Maximum per consumer
                  <input
                    type="number"
                    min="1"
                    max="4294967295"
                    step="1"
                    placeholder="Defaults to 1"
                    name="max_per_user"
                    value={form.max_per_user}
                    onChange={(e) => patch("max_per_user", e.target.value)}
                  />
                </label>
              </div>
              <label className="field">
                Description
                <textarea
                  maxLength={20000}
                  name="description"
                  value={form.description}
                  onChange={(e) => patch("description", e.target.value)}
                />
              </label>
            </>
          ) : step === 3 ? (
            <>
              <h2>Food Information</h2>
              <p className="muted">
                Provide your food declarations so consumers can make an informed
                choice.
              </p>
              <label className="field sg-info-row">
                <span>
                  Ingredients
                  <small>List the main ingredients of this food.</small>
                </span>
                <textarea
                  disabled={safetyLocked}
                  aria-label="Ingredients"
                  name="ingredients"
                  value={form.ingredients}
                  onChange={(e) => patch("ingredients", e.target.value)}
                />
              </label>
              <label className="field sg-info-row">
                <span>
                  Allergens, separated by commas
                  <small>Declare the allergens present in this food.</small>
                </span>
                <input
                  disabled={safetyLocked}
                  aria-label="Allergens, separated by commas"
                  name="allergens"
                  value={form.allergens}
                  onChange={(e) => patch("allergens", e.target.value)}
                />
              </label>
              <label className="field sg-info-row">
                <span>
                  Storage<small>How is the food stored before pickup?</small>
                </span>
                <select
                  disabled={safetyLocked}
                  aria-label="Storage"
                  name="storage_type"
                  value={form.storage_type}
                  onChange={(e) => patch("storage_type", e.target.value)}
                >
                  <option value="room_temp">Room temperature</option>
                  <option value="refrigerated">Refrigerated</option>
                  <option value="hot_held">Kept warm</option>
                  <option value="frozen">Frozen</option>
                </select>
              </label>
              <label className="field sg-info-row">
                <span>
                  Consume within (hours)
                  <small>Seller-declared time to consume after pickup.</small>
                </span>
                <input
                  type="number"
                  min="1"
                  required
                  disabled={safetyLocked}
                  aria-label="Consume within (hours)"
                  name="consume_within_hours"
                  value={form.consume_within_hours}
                  onChange={(e) =>
                    patch("consume_within_hours", e.target.value)
                  }
                />
              </label>
              {form.category === "cooked" && (
                <label className="field sg-info-row">
                  <span>
                    Preparation time (Dhaka)
                    <small>Required for cooked food.</small>
                  </span>
                  <input
                    type="datetime-local"
                    disabled={safetyLocked}
                    required
                    aria-label="Preparation time (Dhaka)"
                    name="cooked_at"
                    value={form.cooked_at}
                    onChange={(e) => patch("cooked_at", e.target.value)}
                  />
                </label>
              )}
              <label className="field sg-info-row">
                <span>
                  Food description
                  <small>The same description entered in Basics.</small>
                </span>
                <textarea
                  name="description"
                  maxLength={20000}
                  value={form.description}
                  onChange={(event) => patch("description", event.target.value)}
                />
              </label>
              <details className="sg-deadline">
                <summary>Optional declared deadline</summary>
                <label className="field sg-info-row">
                  <span>
                    Consume-within deadline (Dhaka, optional)
                    <small>Optional explicit declaration.</small>
                  </span>
                  <input
                    type="datetime-local"
                    disabled={safetyLocked}
                    aria-label="Consume-within deadline (Dhaka, optional)"
                    name="consume_by"
                    value={form.consume_by}
                    onChange={(e) => patch("consume_by", e.target.value)}
                  />
                </label>
              </details>
            </>
          ) : step === 5 && post ? (
            <VisualFreshness
              key={post.id + ":" + post.version}
              post={post}
              onReview={review}
            />
          ) : (
            <>
              <h2>Pickup Details</h2>
              {fruit && (
                <label className="field">
                  Produce type
                  <select
                    required
                    value={produce}
                    onChange={(e) => {
                      setProduce(e.target.value);
                      review("");
                    }}
                  >
                    <option value="">Select produce</option>
                    {Object.entries(choices).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                    <option value="unsupported">
                      Other produce (not supported)
                    </option>
                  </select>
                </label>
              )}
              <p className="muted">
                Set when the food can be picked up. All times are in Dhaka.
              </p>
              <label className="field">
                Pickup starts (Dhaka)
                <input
                  type="datetime-local"
                  required
                  name="pickup_start"
                  value={form.pickup_start}
                  onChange={(e) => patch("pickup_start", e.target.value)}
                />
              </label>
              <label className="field">
                Pickup ends (Dhaka)
                <input
                  type="datetime-local"
                  required
                  name="pickup_end"
                  value={form.pickup_end}
                  onChange={(e) => patch("pickup_end", e.target.value)}
                />
              </label>
              <label className="field">
                Pickup address
                <input value={preview.pickup_address} readOnly />
              </label>
              <div className="form-two">
                <label className="field">
                  City
                  <input value={preview.city} readOnly />
                </label>
                <label className="field">
                  Area
                  <input value={preview.area} readOnly />
                </label>
              </div>
              <div className="notice">
                <div>
                  <strong>Pickup location</strong>
                  <p>
                    {preview.pickup_address}
                    <br />
                    {preview.area}, {preview.city}
                  </p>
                  <Link className="text-button" href="/seller/profile">
                    Shop profile
                  </Link>
                </div>
              </div>
              <p className="fine-print">
                Pickup address, City and Area come from your Shop profile.
                Published posts retain their recorded location.
              </p>
            </>
          )}
          {error && (
            <div>
              <p className="form-error" role="alert">
                {error}
              </p>
              {conflict && (
                <button
                  type="button"
                  className="button outline small"
                  onClick={() => {
                    if (
                      confirm(
                        "Reload the saved post? Unsaved form changes will be lost.",
                      )
                    )
                      window.location.reload();
                  }}
                >
                  Reload saved post
                </button>
              )}
            </div>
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
                uncertainCreate ||
                (step === 5 && !reviewed) ||
                (step === 4 &&
                  (post?.status === "draft" || !post) &&
                  profile.verification_status !== "approved")
              }
            >
              {busy
                ? "Saving…"
                : step < 4
                  ? [
                      "",
                      "Continue to Basics",
                      "Continue to Food Information",
                      "Continue to Pickup & Review",
                    ][step]
                  : step === 4 && fifth
                    ? "Continue to ML Report"
                    : step === 5 && post?.status !== "draft"
                      ? "Publish report"
                      : post?.status === "draft" || !post
                        ? "Publish post"
                        : "Save changes"}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
        {step === 5 ? null : step === 1 ? (
          <aside className="panel sg-photo-tips">
            <h2>Tips for great food photos</h2>
            {[
              [
                "Use good lighting",
                "Natural light works best. Keep the food bright and clear.",
              ],
              [
                "Show the real portion",
                "Capture the actual quantity and presentation.",
              ],
              [
                "Keep it focused",
                "Make sure the food is in focus and not blurry.",
              ],
              [
                "Be honest and real",
                "Use recent, unedited photos that represent the food accurately.",
              ],
            ].map(([title, text]) => (
              <article key={title}>
                <Camera size={24} />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </aside>
        ) : (
          <PostPreview post={preview} profile={profile} review={step === 4} />
        )}
      </div>
      <div className="notice sg-draft-note">
        Save as draft anytime: You can return to this post later. Image changes
        are saved as you upload or remove them; save to persist your field
        values and image order.
      </div>
    </div>
  );
}
