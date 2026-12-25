"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useState, useSyncExternalStore, useEffect } from "react";
import { authRequest, useAuth } from "@/lib/auth";
import { useResource } from "@/lib/market";
import { Modal, PageTitle, Logo } from "./ui";
import { Auth } from "./account";
import {
  ConsumerProfile,
  SellerPersonalAccount,
  SecurityReference,
  RecoveryConfirmation,
  PersonalInformation,
  rememberRecoveryEmail,
  recoveryEmail,
} from "./account-reference";
import { NotificationReference } from "./notification-reference";
import { AccountNotices } from "./moderation";
export function AuthenticationDialog({ close }: { close: () => void }) {
  const [registration, setRegistration] = useState(false);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const dialog =
        document.querySelector<HTMLDialogElement>(".ah-auth-dialog");
      if (!dialog?.open) return;
      const nodes = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
        ),
      ).filter((node) => node.getClientRects().length > 0);
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (!first) return;
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, []);

  return (
    <Modal
      title={registration ? "Create your LastBite account" : "Welcome back"}
      onClose={close}
      className="auth-dialog ah-auth-dialog"
    >
      <div className="ah-auth-brand">
        <Logo />
      </div>
      <div className="button-row ah-auth-tabs">
        <button
          className={"button small " + (registration ? "outline" : "")}
          onClick={() => setRegistration(false)}
        >
          Sign in
        </button>
        <button
          className={"button small " + (!registration ? "outline" : "")}
          onClick={() => setRegistration(true)}
        >
          Create account
        </button>
      </div>
      <Auth
        key={String(registration)}
        registration={registration}
        onComplete={close}
        onGuest={close}
      />
    </Modal>
  );
}
export function PasswordRecovery({ confirm = false }: { confirm?: boolean }) {
  const auth = useAuth();
  const router = useRouter();
  const token = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(location.hash.slice(1)).get("token") || "",
    () => "",
  );
  const [email, setEmail] = useState(recoveryEmail);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  return (
    <section className="auth-page ah-password-request">
      <div className="auth-card">
        <h1>{confirm ? "Choose a new password" : "Reset your password"}</h1>
        <p>
          {confirm
            ? "Your existing sessions will be signed out after this change."
            : "Enter your registration email. If eligible, we will send a single-use reset link."}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              const result = await authRequest<{ message: string }>(
                confirm
                  ? "/auth/password/reset"
                  : "/auth/password/reset-request",
                confirm ? { token, password } : { email },
              );
              setStatus(result.message);
              if (!confirm) {
                rememberRecoveryEmail(email);
                router.push("/check-email?purpose=password-reset");
              }
              if (confirm) {
                history.replaceState(null, "", location.pathname);
                setPassword("");
                await auth.reload();
              }
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : "Password recovery is temporarily unavailable.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirm ? (
            <label className="field">
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                required
                onChange={(e) => setPassword(e.target.value)}
              />
              <small>12–72 UTF-8 bytes. Choose a unique passphrase.</small>
            </label>
          ) : (
            <label className="field">
              Registration email
              <input
                type="email"
                autoComplete="email"
                value={email}
                required
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {status && (
            <p className="notice" role="status">
              {status}
            </p>
          )}
          <button className="button" disabled={busy || (!!status && confirm)}>
            {busy
              ? "Please wait..."
              : confirm
                ? "Update password"
                : "Send reset link"}
          </button>
        </form>
        <Link href="/login" className="text-button">
          Back to sign in
        </Link>
      </div>
    </section>
  );
}
export function NotificationCenter({ compact = false }: { compact?: boolean }) {
  return compact ? <NotificationBell /> : <NotificationReference />;
}
function NotificationBell() {
  const auth = useAuth();
  const r = useResource<{ unread: number }>(
    auth.user ? "/me/notifications?page=1" : null,
  );
  useEffect(() => {
    if (!auth.user) return;
    const timer = setInterval(r.reload, 30000);
    window.addEventListener("focus", r.reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", r.reload);
    };
  }, [auth.user, r.reload]);
  if (!auth.user) return null;
  return (
    <Link
      href="/notifications"
      className="icon-btn notification-bell"
      aria-label={`Notifications${r.data ? `, ${r.data.unread} unread` : ""}`}
    >
      <Bell size={20} />
      {(r.data?.unread || 0) > 0 && <span className="unread-dot" />}
    </Link>
  );
}
export function AccountCenter() {
  const router = useRouter();
  const auth = useAuth();
  const [error, setError] = useState("");
  if (auth.loading) return <p role="status">Loading your account...</p>;
  if (!auth.user)
    return (
      <section className="panel">
        <h1>Your account</h1>
        <Link className="button" href="/login">
          Sign in
        </Link>
      </section>
    );
  if (auth.user.role === "consumer") return <ConsumerProfile />;
  const u = auth.user;
  const sellerProfile = u.role === "seller" ? <SellerPersonalAccount /> : null;
  if (sellerProfile) return sellerProfile;
  return (
    <>
      <PageTitle
        title={u.role === "seller" ? "Personal account" : "Your Account Center"}
        description="Your private profile and account shortcuts."
      />
      <AccountNotices />
      <div className="settings-grid">
        <section className="panel">
          <h2>{u.name}</h2>
          <p>{u.email || "Email ownership verified"}</p>
          <span className="badge">Verified email</span>
          <p>Account role: {u.role}</p>
          <button
            className="button outline"
            onClick={async () => {
              try {
                await auth.logout();
                router.replace("/login");
                router.refresh();
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Unable to sign out.",
                );
              }
            }}
          >
            Sign out
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
        <section className="panel">
          <h2>Account shortcuts</h2>
          <nav className="account-links">
            {u.role === "consumer" ? (
              <>
                <Link href="/orders">My Orders</Link>
                <Link href="/history">Order History</Link>
                <Link href="/saved">Saved Food</Link>
              </>
            ) : u.role === "seller" ? (
              <>
                <Link href="/seller">My Shop</Link>
                <Link href="/seller/profile">
                  Shop Details & Business Verification
                </Link>
                <Link href="/seller/posts">Food Posts</Link>
                <Link href="/seller/orders">Orders and Reservations</Link>
              </>
            ) : (
              <Link href="/admin">Admin workspace</Link>
            )}
            <Link href="/security">Account Security</Link>
          </nav>
        </section>
      </div>
    </>
  );
}
export function AccountSecurity() {
  return <SecurityReference />;
}
export { RecoveryConfirmation, PersonalInformation };
export function AccountAccess({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!auth.loading && !auth.user)
      router.replace("/login?next=" + encodeURIComponent(location.pathname));
  }, [auth.loading, auth.user, router]);
  if (auth.loading || !auth.user)
    return <p role="status">Restoring your account...</p>;
  return children;
}
