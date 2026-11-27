"use client";
import { RecordReference } from "./record-reference";
import { useState } from "react";
import {
  ShieldCheck,
  RefreshCw,
  TriangleAlert,
  CircleX,
  CheckCircle2,
  Info,
  CalendarDays,
  User,
  Mail,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useResource } from "@/lib/market";
type AccountEvent = {
  id?: unknown;
  action?: unknown;
  reason?: unknown;
  created_at?: unknown;
};
const status = {
  user_warning: {
    title: "Account warning",
    badge: "Warning",
    tone: "warning",
    Icon: TriangleAlert,
  },
  user_reactivated: {
    title: "Account reactivated",
    badge: "Reactivated",
    tone: "reactivated",
    Icon: RefreshCw,
  },
  user_suspended: {
    title: "Account suspended",
    badge: "Suspended",
    tone: "suspended",
    Icon: CircleX,
  },
};
function eventStatus(action: unknown) {
  return typeof action === "string" && Object.hasOwn(status, action)
    ? status[action as keyof typeof status]
    : { title: "Account update", badge: "Update", tone: "neutral", Icon: Info };
}
function timestamp(value: unknown) {
  return typeof value === "string" &&
    value.trim() &&
    Number.isFinite(Date.parse(value))
    ? Date.parse(value)
    : null;
}
function dateLabel(value: unknown) {
  const time = timestamp(value);
  return time === null
    ? "Timestamp unavailable"
    : new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      })
        .format(time)
        .replace(/\b(am|pm)\b/gi, (v) => v.toUpperCase());
}
export function AccountStatusTimeline({
  heading = "Account updates",
}: {
  heading?: string;
}) {
  const { user } = useAuth();
  return user ? <OwnerTimeline key={user.id} heading={heading} /> : null;
}
function OwnerTimeline({ heading }: { heading: string }) {
  const [page, setPage] = useState(1);
  const r = useResource<{ items: AccountEvent[]; total: number }>(
    "/me/moderation-notices?page=" + page,
  );
  const valid =
      Array.isArray(r.data?.items) &&
      r.data.items.every(
        (v) => !!v && typeof v === "object" && !Array.isArray(v),
      ),
    total =
      typeof r.data?.total === "number" &&
      Number.isInteger(r.data.total) &&
      r.data.total >= 0
        ? r.data.total
        : null;
  const events = valid
    ? r
        .data!.items.filter(
          (v): v is AccountEvent => !!v && typeof v === "object",
        )
        .map((v, index) => ({ ...v, index }))
        .sort(
          (a, b) =>
            (timestamp(b.created_at) ?? -Infinity) -
            (timestamp(a.created_at) ?? -Infinity),
        )
    : [];
  return (
    <section className="am-timeline panel" aria-label={heading}>
      <header className="am-card-heading">
        <span>
          {heading === "Account status" ? <ShieldCheck /> : <RefreshCw />}
        </span>
        <div>
          <h2>{heading}</h2>
          <p>
            A record of important activity and status updates on your account.
          </p>
        </div>
      </header>
      {r.loading ? (
        <p role="status" className="am-state">
          Loading account updates…
        </p>
      ) : r.error || (!valid && r.data) ? (
        <div className="am-state">
          <p role="alert">
            {r.error || "Account history is temporarily unavailable."}
          </p>
          <button className="button outline small" onClick={r.reload}>
            Retry account updates
          </button>
        </div>
      ) : events.length ? (
        <>
          <ol className="am-event-list">
            {events.map((e) => {
              const { title, badge, tone, Icon } = eventStatus(e.action),
                time = timestamp(e.created_at);
              return (
                <li
                  className={`am-event am-event-${tone}`}
                  key={`${typeof e.id === "string" ? e.id : "event"}-${e.index}`}
                >
                  <span className="am-event-marker" aria-hidden="true">
                    {tone === "reactivated" ? (
                      <CheckCircle2 />
                    ) : tone === "warning" ? (
                      <Info />
                    ) : tone === "suspended" ? (
                      <CircleX />
                    ) : (
                      <Info />
                    )}
                  </span>
                  <article>
                    <span className="am-event-icon" aria-hidden="true">
                      <Icon />
                    </span>
                    <div className="am-event-copy">
                      <div className="am-event-title">
                        <h3>{title}</h3>
                        <span className="am-status-badge">
                          <Icon aria-hidden="true" />
                          {badge}
                        </span>
                      </div>
                      <p className="review-body">
                        {typeof e.reason === "string" && e.reason.trim()
                          ? e.reason
                          : "No description provided."}
                      </p>
                    </div>
                    <div className="am-event-time">
                      <CalendarDays aria-hidden="true" />
                      {time === null ? (
                        <span>Timestamp unavailable</span>
                      ) : (
                        <time
                          dateTime={new Date(time).toISOString()}
                          title="Asia/Dhaka"
                        >
                          {dateLabel(e.created_at)}
                          <span className="sr-only"> (Asia/Dhaka)</span>
                        </time>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
          <p className="am-history-note sr-only">
            Historical updates; these do not describe your current account
            status.
          </p>
        </>
      ) : (
        <p className="am-state am-empty">
          <CheckCircle2 aria-hidden="true" />
          No account updates.
        </p>
      )}
      {!r.loading && !r.error && total !== null && total > 20 && (
        <nav className="am-history-pages" aria-label="Account update pages">
          <button
            className="button outline small"
            disabled={page === 1}
            onClick={() => setPage((v) => v - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="button outline small"
            disabled={page * 20 >= total}
            onClick={() => setPage((v) => v + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
export function ProfileIdentity({ seller = false }: { seller?: boolean }) {
  const { user: u } = useAuth();
  if (!u) return null;
  const name =
      typeof u.name === "string" && u.name.trim() ? u.name : "Name unavailable",
    email =
      typeof u.email === "string" && u.email
        ? u.email
        : "Email address unavailable",
    verified = u.email_verified === true;
  return (
    <div className={`am-identity ${seller ? "am-seller-identity" : ""}`}>
      <div className="am-avatar" aria-hidden="true">
        {Array.from(
          typeof u.name === "string" ? u.name.trim() : "",
        )[0]?.toUpperCase() || "?"}
      </div>
      <div>
        <h2>{name}</h2>
        {!seller && (
          <span className="am-role">
            <User aria-hidden="true" />
            {u.role === "consumer"
              ? "Consumer"
              : u.role === "seller"
                ? "Seller"
                : "Admin"}
          </span>
        )}
        <p className="am-email">
          <Mail aria-hidden="true" />
          {email}
        </p>
        <span
          className={`am-email-status ${verified ? "verified" : "unverified"}`}
        >
          {verified ? (
            <CheckCircle2 aria-hidden="true" />
          ) : (
            <Info aria-hidden="true" />
          )}
          {verified ? "Email verified" : "Email verification required"}
        </span>
        {seller && <p className="am-role-note">Account role: seller</p>}
          <RecordReference value={u.reference} label="Account ID" />
      </div>
    </div>
  );
}
