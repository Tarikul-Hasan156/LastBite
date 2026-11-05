"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  LogOut,
  Monitor,
  Moon,
  ShoppingBag,
  Store,
  Sun,
  Trash2,
} from "lucide-react";
import { useDemo } from "@/lib/demo";
import { useAuth, authRequest } from "@/lib/auth";
import { foods } from "@/lib/data";
import { Empty, PageTitle } from "./ui";
import { AccountNotices } from "./moderation";
function safeNext(next: string | null, role: "consumer" | "seller" | "admin") {
  const home =
    role === "admin" ? "/admin" : role === "seller" ? "/seller" : "/";
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    next.includes("\r") ||
    next.includes("\n")
  )
    return home;
  const url = new URL(next, location.origin);
  if (url.origin !== location.origin) return home;
  const section = url.pathname.split("/")[1];
  if (role === "admin" && section !== "admin") return home;
  if (role === "seller" && section !== "seller") return home;
  if (role === "consumer" && (section === "admin" || section === "seller"))
    return home;
  return url.pathname + url.search;
}
const noSubscription = () => () => {};
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "The request could not be completed.";
export function Auth({
  registration = false,
  admin = false,
}: {
  registration?: boolean;
  admin?: boolean;
}) {
  const router = useRouter();
  const auth = useAuth();
  const queryRole = useSyncExternalStore(
    noSubscription,
    () => new URLSearchParams(location.search).get("role"),
    () => null,
  );
  const [chosen, setChosen] = useState<"consumer" | "seller" | null>(null);
  const role = chosen || (queryRole === "seller" ? "seller" : "consumer");
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    shop_name: "",
    address: "",
    document_type: "trade_license",
  });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [identifier, setIdentifier] = useState("");
  const patch = (key: string, value: string) =>
    setForm((s) => ({ ...s, [key]: value }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (registration && role === "seller" && step < 3) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      if (registration) {
        if (role === "seller") {
          if (!file) throw Error("A verification document is required.");
          if (file.size > 5 * 1024 * 1024)
            throw Error("Choose a document up to 5 MB.");
          const data = new FormData();
          Object.entries(form).forEach(([key, value]) =>
            data.append(key, value),
          );
          data.append("document", file);
          await authRequest("/auth/register/seller", data);
        } else
          await authRequest("/auth/register/consumer", {
            name: form.name,
            email: form.email,
            phone: form.phone,
            password: form.password,
          });
        setForm((s) => ({ ...s, password: "" }));
        router.push("/check-email");
      } else {
        const user = await auth.login(identifier, form.password, admin);
        const next = new URLSearchParams(location.search).get("next");
        router.push(safeNext(next, user.role));
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <div className="auth-art">
        <img src="/food/croissant.jpg" alt="Fresh croissants" />
      </div>
      <div className="auth-form">
        <h1>
          {admin
            ? "Admin sign in"
            : registration
              ? "Create an account"
              : "Sign in"}
        </h1>
        {!registration && <p>Verify your email before signing in.</p>}
        {registration && (
          <div className="role-options">
            <button
              type="button"
              className={role === "consumer" ? "selected" : ""}
              onClick={() => {
                setChosen("consumer");
                setStep(1);
              }}
            >
              <ShoppingBag size={20} />
              Consumer
            </button>
            <button
              type="button"
              className={role === "seller" ? "selected" : ""}
              onClick={() => {
                setChosen("seller");
                setStep(1);
              }}
            >
              <Store size={20} />
              Seller
            </button>
          </div>
        )}
        {registration && role === "seller" && (
          <div className="wizard-progress">
            {["Account", "Your shop", "Verification"].map((s, i) => (
              <span key={s} className={step >= i + 1 ? "active" : ""}>
                {i + 1}. {s}
              </span>
            ))}
          </div>
        )}
        <form onSubmit={submit}>
          {step === 1 ? (
            <>
              {registration ? (
                <>
                  <label className="field">
                    Full name
                    <input
                      autoComplete="name"
                      maxLength={120}
                      required
                      value={form.name}
                      onChange={(e) => patch("name", e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Email address
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      maxLength={255}
                      value={form.email}
                      onChange={(e) => patch("email", e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Phone number (optional)
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(e) => patch("phone", e.target.value)}
                      placeholder="+880 1XXXXXXXXX"
                    />
                  </label>
                </>
              ) : (
                <label className="field">
                  Email or phone
                  <input
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                </label>
              )}
              <label className="field">
                Password
                <input
                  type="password"
                  aria-label="Password"
                  autoComplete={
                    registration ? "new-password" : "current-password"
                  }
                  required
                  minLength={registration ? 12 : 1}
                  value={form.password}
                  onChange={(e) => patch("password", e.target.value)}
                  aria-describedby={registration ? "password-help" : undefined}
                />
                {registration && (
                  <small id="password-help">
                    Use at least 12 characters, up to 72 bytes.
                  </small>
                )}
              </label>
            </>
          ) : step === 2 ? (
            <>
              <label className="field">
                Shop name
                <input
                  required
                  maxLength={160}
                  value={form.shop_name}
                  onChange={(e) => patch("shop_name", e.target.value)}
                />
              </label>
              <label className="field">
                Shop address
                <textarea
                  required
                  maxLength={500}
                  value={form.address}
                  onChange={(e) => patch("address", e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <p>
                Your shop needs Admin approval before publishing. Documents are
                private.
              </p>
              <label className="field">
                Document type
                <select
                  value={form.document_type}
                  onChange={(e) => patch("document_type", e.target.value)}
                >
                  <option value="trade_license">Trade license</option>
                  <option value="nid">NID</option>
                </select>
              </label>
              <label className="field">
                Verification document
                <input
                  type="file"
                  aria-label="Verification document"
                  accept="application/pdf,image/jpeg,image/png"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <small>PDF, JPEG or PNG, up to 5 MB.</small>
              </label>
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="editor-actions">
            {step > 1 && (
              <button
                className="button outline"
                type="button"
                onClick={() => setStep(step - 1)}
              >
                Back
              </button>
            )}
            <button className="button full" disabled={busy || auth.loading}>
              {busy
                ? "Please wait…"
                : registration && role === "seller" && step < 3
                  ? "Continue"
                  : registration
                    ? "Create account"
                    : "Sign in"}
              <ArrowRight size={17} />
            </button>
          </div>
        </form>
        {!admin && (
          <p className="auth-switch">
            {registration ? "Already have an account?" : "New to LastBite?"}{" "}
            <Link href={registration ? "/login" : "/register"}>
              {registration ? "Sign in" : "Create an account"}
            </Link>
          </p>
        )}
        <p className="auth-switch">
          <Link href="/check-email">Resend verification email</Link>
        </p>
        <p className="fine-print">
          By continuing, you agree to our{" "}
          <Link href="/terms">terms and privacy policy</Link>.
        </p>
      </div>
    </div>
  );
}
export function VerifyEmail() {
  const token = useSyncExternalStore(
    noSubscription,
    () => new URLSearchParams(location.hash.slice(1)).get("token") || "",
    () => "",
  );
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel collect-panel">
      <h1>Verify your email</h1>
      <p>Select the button to confirm your email address.</p>
      {!token && !status && <p>Open the verification link from your email.</p>}
      {status ? (
        <>
          <p role="status">{status}</p>
          <Link className="button full" href="/login">
            Sign in
          </Link>
        </>
      ) : (
        <button
          className="button full"
          disabled={!token || busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const r = await authRequest<{ message: string }>(
                "/auth/email/verify",
                { token },
              );
              setStatus(r.message);
              history.replaceState(null, "", location.pathname);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Verifying…" : "Verify email"}
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Link className="text-button" href="/check-email">
        Request a new link
      </Link>
    </section>
  );
}
export function CheckEmail() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  return (
    <section className="panel collect-panel">
      <h1>Check your email</h1>
      <p>
        Open the verification link and confirm your email before signing in.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const r = await authRequest<{ message: string }>(
              "/auth/email/resend-verification",
              { email },
            );
            setStatus(r.message);
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          Email address
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button className="button full" disabled={busy}>
          {busy ? "Sending…" : "Resend verification email"}
        </button>
      </form>
      {status && <p role="status">{status}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Link href="/login" className="text-button">
        Back to sign in
      </Link>
    </section>
  );
}
export function SessionGate({
  role,
  path,
  children,
}: {
  role: "consumer" | "seller" | "admin";
  path: string;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="empty" role="status">
        Loading your account…
      </div>
    );
  if (!user)
    return (
      <Empty
        title="Sign in required"
        description="Sign in to access this page."
      >
        <Link
          className="button"
          href={
            role === "admin"
              ? "/admin/login"
              : "/login?role=" + role + "&next=" + encodeURIComponent(path)
          }
        >
          Sign in
        </Link>
      </Empty>
    );
  if (user.role !== role)
    return (
      <Empty
        title="Access restricted"
        description="This page is not available for your account role."
      >
        <Link className="button" href="/">
          Discover food
        </Link>
      </Empty>
    );
  return children;
}
export function Profile() {
  const { state, update, notify } = useDemo();
  const auth = useAuth();
  const [error, setError] = useState("");
  return (
    <>
      <PageTitle
        title="Your profile"
        description="Account and appearance settings."
      />
      {auth.user && <AccountNotices />}
      <div className="settings-grid">
        <section className="panel">
          <div className="profile-id">
            <span className="avatar">
              {state.user?.name.slice(0, 1) || "G"}
            </span>
            <div>
              <h2>{state.user?.name || "Guest"}</h2>
              <p>{state.user?.role || "Browsing as a guest"}</p>
              {auth.user?.seller_verification && (
                <p>Shop verification: {auth.user.seller_verification}</p>
              )}
            </div>
          </div>
          {state.user ? (
            <button
              className="button outline"
              onClick={async () => {
                try {
                  await auth.logout();
                  notify("Signed out.");
                } catch (e) {
                  setError(message(e));
                }
              }}
            >
              <LogOut size={16} />
              Sign out
            </button>
          ) : (
            <Link href="/login" className="button">
              Sign in
            </Link>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="panel">
          <h2>Appearance</h2>
          <div className="theme-options">
            {[
              { id: "system", label: "System", icon: Monitor },
              { id: "light", label: "Light", icon: Sun },
              { id: "dark", label: "Dark", icon: Moon },
            ].map((t) => (
              <button
                className={state.theme === t.id ? "selected" : ""}
                key={t.id}
                onClick={() => update((s) => ({ ...s, theme: t.id }))}
              >
                <t.icon size={20} />
                {t.label}
              </button>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>Saved food</h2>
          <p>{state.saved.length} saved items.</p>
          <Link href="/" className="text-button">
            Discover food
          </Link>
        </section>
        <section className="panel">
          <h2>Reset demo listings</h2>
          <p>
            Clear sample reservations and saved food on this device. Your
            account is not deleted.
          </p>
          <button
            className="text-button danger-text"
            onClick={() => {
              if (confirm("Reset local demo listings?")) {
                localStorage.removeItem("lastbite-post-draft");
                update((s) => ({
                  ...s,
                  foods,
                  claims: [],
                  saved: [],
                  user: null,
                }));
                notify("Demo listings reset.");
              }
            }}
          >
            <Trash2 size={15} />
            Reset demo listings
          </button>
        </section>
      </div>
    </>
  );
}
