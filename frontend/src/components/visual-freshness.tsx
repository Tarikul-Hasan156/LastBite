"use client";
import { useEffect, useRef, useState } from "react";
import { Leaf } from "lucide-react";
import { marketRequest, type FoodPost } from "@/lib/market";

export const choices: Record<string, string> = {
  banana: "Banana",
  bittermelon: "Bitter Melon",
  cucumber: "Cucumber",
  eggplant: "Eggplant",
  orange: "Orange",
  papaya: "Papaya",
  pineapple: "Pineapple",
  tomato: "Tomato",
};
type Assessment = {
  id: string;
  post_id: string;
  image_id: string;
  generation: number;
  current: boolean;
  status: string;
  produce: string;
  label: string | null;
  confidence: number | null;
  notice: string | null;
};
type Status = {
  post_version: number;
  eligible: boolean;
  items: Assessment[];
  public_visibility: boolean;
};

export function FreshCard({
  post,
  result,
  children,
  seller = false,
}: {
  post: FoodPost;
  result?: FoodPost["freshness"];
  children?: React.ReactNode;
  seller?: boolean;
}) {
  const bad = result?.label === "rotten";
  return (
    <section
      className="panel seller-freshness report14"
      aria-label="Visual freshness"
    >
      <h3>
        <Leaf size={22} />
        Visual freshness{" "}
        {seller && (
          <small>{post.status === "draft" ? "Draft" : "Published"}</small>
        )}
      </h3>
      <div className="food14">
        {post.images[0] && <img src={post.images[0].url} alt="Cover photo" />}
        <div>
          <strong>{post.title}</strong>
          <p>
            {post.total_quantity}{" "}
            {post.total_quantity === 1 ? "portion" : "portions"} &middot;{" "}
            {post.post_type === "free" ? "Free" : "BDT " + post.unit_price}
          </p>
          <p>
            Cover photo &middot;{" "}
            {choices[result?.produce || post.produce || ""] || "Produce"}
          </p>
        </div>
      </div>
      {children}
      {result && (
        <>
          <div className={bad ? "tone14 bad14" : "tone14"}>
            <div>
              ML prediction<strong>{bad ? "Rotten" : "Fresh"}</strong>
            </div>
            <div>
              Model score
              <strong>{(result.confidence * 100).toFixed(1)}%</strong>
            </div>
          </div>
          {bad && (
            <p className="warning14">
              {seller
                ? "Signs of spoilage detected. Inspect the food before deciding whether to offer it."
                : "The photo shows possible signs of spoilage. Inspect the food before deciding whether to take it."}
            </p>
          )}
        </>
      )}
      <p>
        {result?.notice ||
          "Visual estimate only. This model cannot determine whether food is safe to eat."}
      </p>
      {seller && post.status === "draft" && (
        <p className="muted">
          This report will appear on the public food details page when you
          publish.
        </p>
      )}
    </section>
  );
}
export function VisualFreshness({
  post,
  onReview,
}: {
  post: FoodPost;
  onReview?: (id: string) => void;
}) {
  const [choice, select] = useState(post.produce || ""),
    [row, setRow] = useState<Assessment>(),
    [state, setState] = useState("hidden");
  const submitting = useRef(false),
    epoch = useRef(0);
  const path = "/seller/posts/" + post.id + "/assessments";
  const [request, setRequest] = useState("");
  const [refreshKey, reload] = useState(0);
  useEffect(() => {
    let timer: number,
      attempts = 0;
    const refresh = async () => {
      const version = ++epoch.current;
      if (document.hidden) return;
      try {
        const data = await marketRequest<Status>(path);
        if (version !== epoch.current) return;
        if (!data.eligible) {
          setState("hidden");
          return;
        }
        const r = data.items.find((x) => x.current);
        if (
          (r &&
            (r.post_id !== post.id ||
              data.post_version !== post.version ||
              (post.produce && post.produce !== r.produce) ||
              r.image_id !== post.images[0]?.id)) ||
          (request && r?.id !== request)
        ) {
          setState("stale");
          return;
        }
        setRow(r);
        onReview?.(
          r?.status === "assessed" &&
            r.notice &&
            typeof r.confidence === "number" &&
            ["fresh", "rotten"].includes(r.label ?? "")
            ? r.id
            : "",
        );
        if (!r) {
          setState("idle");
          return;
        }
        if (r.status === "pending") {
          if (++attempts > 15) {
            setState("timeout");
            return;
          }
          setState("pending");
          timer = window.setTimeout(refresh, Math.min(5000, 1200 * attempts));
          return;
        }
        setState(
          r.status === "assessed" &&
            typeof r.confidence === "number" &&
            r.notice &&
            ["fresh", "rotten"].includes(r.label ?? "")
            ? "done"
            : "failed",
        );
      } catch {
        if (version === epoch.current) setState("unavailable");
      }
    };
    const visibility = () => {
      clearTimeout(timer);
      epoch.current++;
      if (!document.hidden && !submitting.current) void refresh();
    };
    document.addEventListener("visibilitychange", visibility);
    void refresh();
    return () => {
      epoch.current++;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [path, post, request, refreshKey, onReview]);
  async function submit() {
    if (!(choice || row?.produce) || submitting.current) return;
    submitting.current = true;
    epoch.current++;
    setState("pending");
    try {
      const { assessment_id } = await marketRequest<{ assessment_id: string }>(
        path,
        {
          produce: choice || row?.produce,
          post_version: post.version,
          retry_id: row?.status === "failed" ? row.id : undefined,
        },
        "POST",
      );
      setRequest(assessment_id);
      reload((k) => k + 1);
    } catch {
      setState("unavailable");
    } finally {
      submitting.current = false;
    }
  }
  if (post.produce==="unsupported" || (state === "hidden" && !onReview)) return null;
  return (
    <FreshCard
      seller
      post={post}
      result={
        state === "done" && row
          ? {
              produce: row.produce,
              label: row.label!,
              confidence: row.confidence!,
              notice: row.notice!,
            }
          : undefined
      }
    >
      <div role="status">
        {state === "idle" && (
          <>
            {!post.produce && (
              <label className="field">
                Produce
                <select value={choice} onChange={(e) => select(e.target.value)}>
                  <option value="">Select produce</option>
                  {Object.entries(choices).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className="button"
              disabled={!choice}
              onClick={submit}
            >
              Check Cover Photo
            </button>
          </>
        )}
        {state === "pending" && (
          <>
            <progress aria-label="Checking" /> Checking your cover photo…
          </>
        )}
        {state === "failed" && (
          <>
            Could not assess this photo.
            <button type="button" className="button" onClick={submit}>
              Retry
            </button>
          </>
        )}
        {state === "stale" &&
          "This listing changed. Reopen the draft to check the current cover."}
        {["timeout", "unavailable", "hidden"].includes(state) && (
          <>
            Report unavailable. You can save the draft.
            <button
              type="button"
              className="button outline"
              onClick={() => reload((k) => k + 1)}
            >
              Retry
            </button>
          </>
        )}
      </div>
    </FreshCard>
  );
}
