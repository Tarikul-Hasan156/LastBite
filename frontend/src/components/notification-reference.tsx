"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  ShieldCheck,
  User,
  CheckCheck,
  Mail,
} from "lucide-react";
import { marketRequest, useResource, dhakaDate, dhakaTime } from "@/lib/market";
import { AccountHeading } from "./account-reference";
type Notice = {
  id: string;
  title: string;
  created_at: string;
  read: boolean;
  category?: string;
};
export function NotificationReference() {
  const [page, setPage] = useState(1),
    [category, setCategory] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    lock = useRef(false);
  const resource = useResource<{ items: Notice[]; unread: number }>(
    "/me/notifications?page=" + page + "&category=" + category,
  );
  useEffect(() => {
    const timer = setInterval(resource.reload, 30000);
    window.addEventListener("focus", resource.reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", resource.reload);
    };
  }, [resource.reload]);
  async function read(id: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(id);
    setError("");
    try {
      await marketRequest(
        id === "all"
          ? "/me/notifications/read-all"
          : "/me/notifications/" + id + "/read",
        {},
      );
      resource.reload();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update notifications.",
      );
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  return (
    <div className="ah-page ah-notifications">
      <AccountHeading
        title={
          "Notifications" +
          (resource.data ? ` (${resource.data.unread} unread)` : "")
        }
        description="Reservation, account and moderation updates in one place."
        Icon={Bell}
      />
      <div className="ah-notification-toolbar">
        <div className="ah-tabs">
          {[
            ["", "All", Bell],
            ["reservations", "Reservations", CalendarDays],
            ["account", "Account", User],
            ["moderation", "Moderation", ShieldCheck],
          ].map(([id, label, Icon]) => {
            const Glyph = Icon as typeof Bell;
            return (
              <button
                key={String(id)}
                className={category === id ? "active" : ""}
                aria-pressed={category === id}
                onClick={() => {
                  setCategory(String(id));
                  setPage(1);
                }}
              >
                <Glyph size={18} />
                {String(label)}
              </button>
            );
          })}
        </div>
        <button
          className="button outline small"
          disabled={!!busy || !resource.data?.unread}
          onClick={() => void read("all")}
        >
          <CheckCheck size={18} />
          Mark all as read
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="ah-notification-grid">
        <section className="panel ah-panel">
          {resource.loading && !resource.data ? (
            <p role="status">Loading notifications…</p>
          ) : resource.error ? (
            <div>
              <p role="alert">{resource.error}</p>
              <button className="button outline" onClick={resource.reload}>
                Retry notifications
              </button>
            </div>
          ) : (
            <>
              <ul className="ah-notification-list">
                {resource.data?.items.map((n) => {
                  const Icon =
                    n.category === "moderation"
                      ? ShieldCheck
                      : n.category === "account"
                        ? User
                        : CalendarDays;
                  return (
                    <li key={n.id} className={n.read ? "read" : "unread"}>
                      <span
                        className="ah-read-dot"
                        aria-label={n.read ? "Read" : "Unread"}
                      />
                      <span className="ah-notice-icon">
                        <Icon size={25} />
                      </span>
                      <div>
                        <h3>{n.title}</h3>
                        <p>Account update</p>
                        {!n.read && (
                          <button
                            className="text-button"
                            disabled={!!busy}
                            onClick={() => void read(n.id)}
                          >
                            Mark as read
                          </button>
                        )}
                      </div>
                      <time dateTime={n.created_at}>
                        {dhakaDate(n.created_at)} · {dhakaTime(n.created_at)}
                      </time>
                    </li>
                  );
                })}
              </ul>
              {!resource.data?.items.length && <p>No notifications yet.</p>}
              <nav
                className="ah-notice-pagination"
                aria-label="Notification pages"
              >
                <button
                  className="button outline small"
                  disabled={page === 1 || resource.loading}
                  onClick={() => setPage(page - 1)}
                >
                  Previous notifications
                </button>
                <span>Page {page}</span>
                <button
                  className="button outline small"
                  disabled={
                    resource.loading || (resource.data?.items.length || 0) < 20
                  }
                  onClick={() => setPage(page + 1)}
                >
                  Next notifications
                </button>
              </nav>
              <button className="text-button" onClick={resource.reload}>
                Refresh notifications
              </button>
            </>
          )}
        </section>
        <aside className="panel ah-panel">
          <h2>
            <Mail />
            Notification delivery
          </h2>
          <p>
            Important account, reservation and moderation updates are managed by
            LastBite.
          </p>
          <div className="ah-policy">
            <ShieldCheck />
            <p>
              Security and critical reservation notices remain enabled.
              Notification preference controls and promotional subscriptions are
              not available.
            </p>
          </div>
          <p className="muted">
            Only your authorized account events are shown. Verification links,
            reset links and pickup codes are excluded.
          </p>
        </aside>
      </div>
    </div>
  );
}
