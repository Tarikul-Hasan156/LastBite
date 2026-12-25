"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  ShieldCheck,
  Mail,
  Package,
  Bookmark,
  LogOut,
  ArrowLeft,
  Leaf,
  CheckCircle2,
  LockKeyhole,
  Clock,
  Store,
  ClipboardList,
  CalendarDays,
  IdCard,
  ChevronRight,
} from "lucide-react";
import { authRequest, useAuth } from "@/lib/auth";
import { useDemo } from "@/lib/demo";
import { useResource } from "@/lib/market";
import {
  AccountStatusTimeline,
  ProfileIdentity,
} from "./account-status-timeline";
let requestedEmail = "";
export function rememberRecoveryEmail(email: string) {
  requestedEmail = email.trim();
}
export function recoveryEmail() {
  return requestedEmail;
}
export function AccountHeading({
  title,
  description,
  Icon = User,
}: {
  title: string;
  description: string;
  Icon?: typeof User;
}) {
  return (
    <header className="ah-heading">
      <span>
        <Icon size={32} />
      </span>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="ah-sprout" aria-hidden="true">
        <Leaf />
        <Leaf />
      </div>
    </header>
  );
}
export function Identity({ large = false }: { large?: boolean }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className={"ah-identity " + (large ? "ah-identity-large" : "")}>
      <div className="ah-avatar" aria-hidden="true">
        {user.name.trim().slice(0, 1).toUpperCase()}
      </div>
      <div>
        <h2>{user.name}</h2>
        <span className="ah-role">
          <User size={16} />
          {user.role === "consumer"
            ? "Consumer"
            : user.role === "seller"
              ? "Seller"
              : "Admin"}
        </span>
        <p>
          <Mail size={18} />
          {user.email || "Email address unavailable"}
        </p>
        <span className="ah-verified">
          <CheckCircle2 size={16} />
          {user.email_verified
            ? "Email verified"
            : "Email verification required"}
        </span>
      </div>
    </div>
  );
}
export function ResetLinkButton({
  email,
  label = "Send reset link",
}: {
  email: string;
  label?: string;
}) {
  const router = useRouter(),
    lock = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        className="button"
        disabled={busy || !email}
        onClick={async () => {
          if (lock.current) return;
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            await authRequest("/auth/password/reset-request", { email });
            rememberRecoveryEmail(email);
            router.push("/check-email?purpose=password-reset");
          } catch (e) {
            setError(
              e instanceof Error
                ? e.message
                : "Unable to request a reset link.",
            );
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <Mail size={21} />
        {busy ? "Sending…" : label}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
function ProfileCardHeading({
  Icon,
  title,
  description,
}: {
  Icon: typeof User;
  title: string;
  description: string;
}) {
  return (
    <header className="ah-profile-card-heading">
      <span>
        <Icon size={26} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </header>
  );
}
export function ConsumerProfile() {
  const auth = useAuth(),
    router = useRouter(),
    { state, ready } = useDemo(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const all = useResource<{ total: number }>("/consumer/claims?limit=1&page=1"),
    active = useResource<{ total: number }>(
      "/consumer/claims?filter=active&limit=1&page=1",
    );
  if (!auth.user) return null;
  const count = (r: typeof all) => {
    const value = r.loading
      ? "Loading…"
      : r.error
        ? "Unavailable"
        : (r.data?.total ?? "Unavailable");
    return (
      <strong
        className={typeof value === "number" ? "" : "ah-count-placeholder"}
      >
        {value}
      </strong>
    );
  };
  return (
    <div className="ah-page ah-profile am-profile am-consumer">
      <AccountHeading
        title="Your profile"
        description="Manage your account settings and activity."
      />
      <AccountStatusTimeline heading="Account status" />
      <div className="ah-profile-top">
        <section className="panel ah-panel">
          <ProfileCardHeading
            Icon={User}
            title="Personal information"
            description="Your account details and basic information."
          />
          <ProfileIdentity />
          <div className="ah-actions">
            <Link className="button" href="/profile/details">
              View personal information
            </Link>
            <button
              className="button outline"
              disabled={busy}
              onClick={async () => {
                if (lock.current) return;
                lock.current = true;
                setBusy(true);
                try {
                  await auth.logout();
                  rememberRecoveryEmail("");
                  router.replace("/login");
                  router.refresh();
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Unable to sign out.",
                  );
                } finally {
                  setBusy(false);
                  lock.current = false;
                }
              }}
            >
              <LogOut size={20} />
              {busy ? "Signing out…" : "Sign out"}
            </button>
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </section>
        <section className="panel ah-panel ah-security-summary">
          <ProfileCardHeading
            Icon={ShieldCheck}
            title="Account security"
            description="Keep your account secure."
          />
          <p>
            Request a single-use password reset link at your verified email
            {auth.user.email ? ` (${auth.user.email})` : ""}. Resetting your
            password signs out existing sessions.
          </p>
          <ResetLinkButton
            email={auth.user.email || ""}
            label="Reset password"
          />
          <Link className="text-button" href="/security">
            Manage account security
          </Link>
        </section>
      </div>
      <div className="ah-profile-bottom">
        <section className="panel ah-panel am-shortcut-card">
          <ProfileCardHeading
            Icon={Package}
            title="Order history"
            description="Track your past and current reservations."
          />
          <div className="ah-counts">
            <div aria-label="Total reservations">
              Recent + active{count(all)}
            </div>
            <div aria-label="Active reservations">Active{count(active)}</div>
            <Link className="text-button am-active-reservations" href="/orders">
              View active reservations
            </Link>
          </div>
          {(all.error || active.error) && (
            <button
              className="text-button"
              onClick={() => {
                all.reload();
                active.reload();
              }}
            >
              Retry reservation counts
            </button>
          )}
          <Link className="button outline am-card-link" href="/history">
            <span className="sr-only">View order history</span>
            <ChevronRight aria-hidden="true" />
          </Link>
        </section>
        <section className="panel ah-panel am-shortcut-card">
          <ProfileCardHeading
            Icon={Bookmark}
            title="Saved food"
            description="Your bookmarked food items."
          />
          <div className="ah-counts">
            <div>
              <strong>{ready ? state.saved.length : "Loading…"}</strong>Saved on
              this browser
            </div>
          </div>
          <Link className="button outline am-card-link" href="/saved">
            <span className="sr-only">View saved food</span>
            <ChevronRight aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
export function PersonalInformation() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="ah-page">
      <AccountHeading
        title="Personal information"
        description="View your personal details and contact information."
      />
      <section className="panel ah-panel ah-personal">
        <aside>
          <Identity large />
        </aside>
        <div>
          <div className="ah-actions ah-end">
            <Link className="button outline" href="/profile">
              <ArrowLeft size={18} />
              Back to profile
            </Link>
          </div>
          <label className="field">
            Full name
            <input readOnly value={user.name} />
          </label>
          <label className="field">
            Email
            <input
              aria-label="Email"
              readOnly
              value={user.email || "Unavailable"}
            />
            <small>Your verified email cannot be changed here.</small>
          </label>
          <label className="field">
            Account role
            <input readOnly value={user.role} />
          </label>
          <div className="ah-policy">
            <ShieldCheck />
            <div>
              <h3>Account information</h3>
              <p>
                Personal details are read-only. Profile changes and
                communication preferences are not available yet.
              </p>
              <p>
                Important account, reservation and moderation notices remain
                enabled.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
export function SecurityReference() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="ah-page">
      <AccountHeading
        title="Account security"
        description="Manage password and account access."
        Icon={ShieldCheck}
      />
      <div className="ah-security-grid">
        <div>
          <section className="panel ah-panel">
            <h2>
              <Mail />
              Password reset by email
            </h2>
            <p>
              Request a reset link at your verified email. Links expire in 30
              minutes and can be used once.
            </p>
            <div className="ah-reset-row">
              <span>
                <Mail size={19} />
                {user.email || "Email address unavailable"}
              </span>
              {user.role !== "admin" && (
                <ResetLinkButton email={user.email || ""} />
              )}
            </div>
            {user.role === "admin" && (
              <p>
                Public password recovery is not available for Admin accounts.
              </p>
            )}
          </section>
          <section className="panel ah-panel">
            <h2>
              <LockKeyhole />
              Password and sessions
            </h2>
            <p>
              Changing your password through recovery signs out existing
              sessions. Never share verification links or pickup credentials.
            </p>
            <div className="ah-policy">
              <ShieldCheck />
              <p>
                Device-session listings and remote sign-out controls are not
                available. You can sign out of this browser from your profile.
              </p>
            </div>
            <Link className="button outline" href="/profile">
              Go to profile
            </Link>
          </section>
        </div>
        <div>
          <section className="panel ah-panel">
            <h2>
              <ShieldCheck />
              Security status
            </h2>
            <ul className="ah-security-status">
              <li>
                <CheckCircle2 />
                <div>
                  <strong>
                    {user.email_verified
                      ? "Email verified"
                      : "Email verification required"}
                  </strong>
                  <p>{user.email}</p>
                </div>
              </li>
              <li>
                <LockKeyhole />
                <div>
                  <strong>Password sign-in</strong>
                  <p>Use a unique password for your account.</p>
                </div>
              </li>
              <li>
                <Clock />
                <div>
                  <strong>Two-factor authentication</strong>
                  <p>Not available in the current MVP.</p>
                </div>
              </li>
            </ul>
          </section>
          <section className="panel ah-panel">
            <h2>
              <ShieldCheck />
              Account recovery
            </h2>
            <p>
              Use your verified registration email to request password recovery.
              Phone numbers are not recovery credentials.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
export function RecoveryConfirmation() {
  const [email] = useState(recoveryEmail);
  return (
    <div className="ah-page ah-recovery">
      <section className="panel ah-panel">
        <div className="ah-envelope" aria-hidden="true">
          <Mail size={78} />
          <Leaf size={36} />
        </div>
        <h1>Check your email</h1>
        <p role="status">
          If this account is eligible, a password reset link will arrive
          shortly. You can also return to sign in.
        </p>
        <p>Reset links expire in 30 minutes and can be used once.</p>
        {email && (
          <div className="ah-email">
            <Mail />
            {email}
          </div>
        )}
        {email ? (
          <ResetLinkButton email={email} label="Resend reset email" />
        ) : (
          <Link className="button" href="/forgot-password">
            Enter email to resend
          </Link>
        )}
        <div className="ah-actions">
          <Link href="/login">
            <ArrowLeft size={18} />
            Back to sign in
          </Link>
          <Link href="/forgot-password">Change email</Link>
        </div>
        <div className="ah-policy">
          <ShieldCheck />
          <p>
            For your security, this confirmation does not indicate whether an
            account exists. Only use the newest reset link.
          </p>
        </div>
      </section>
    </div>
  );
}

export function SellerPersonalAccount() {
  const auth = useAuth(),
    router = useRouter(),
    lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!auth.user || auth.user.role !== "seller") return null;
  const shortcuts = [
    { label: "My Shop", href: "/seller/profile", Icon: Store },
    {
      label: "Shop Details & Business Verification",
      href: "/seller/profile#business-verification",
      Icon: IdCard,
    },
    { label: "Food Posts", href: "/seller/posts", Icon: ClipboardList },
    {
      label: "Orders and Reservations",
      href: "/seller/orders",
      Icon: CalendarDays,
    },
    { label: "Account Security", href: "/security", Icon: LockKeyhole },
  ];
  return (
    <div className="ah-page am-profile am-seller">
      <AccountHeading
        title="Personal account"
        description="Your private profile and account shortcuts."
      />
      <AccountStatusTimeline />
      <div className="am-seller-columns">
        <section className="panel ah-panel am-seller-card">
          <ProfileCardHeading
            Icon={User}
            title={auth.user.name}
            description="Your seller profile and account information."
          />
          <ProfileIdentity seller />
          <button
            className="button outline am-sign-out"
            disabled={busy}
            onClick={async () => {
              if (lock.current) return;
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                await auth.logout();
                router.replace("/login");
                router.refresh();
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Unable to sign out.",
                );
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            <LogOut aria-hidden="true" />
            {busy ? "Signing out…" : "Sign out"}
          </button>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </section>
        <section className="panel ah-panel am-shortcuts">
          <ProfileCardHeading
            Icon={ShieldCheck}
            title="Account shortcuts"
            description="Quick access to your shop, orders, and account settings."
          />
          <nav aria-label="Seller account shortcuts">
            {shortcuts.map(({ label, href, Icon }) => (
              <Link href={href} key={label}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
                <ChevronRight aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </section>
      </div>
    </div>
  );
}
