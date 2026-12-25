"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  Store,
  LayoutDashboard,
  Package,
  ShoppingBag,
  ScanLine,
  ShieldCheck,
  User,
  Star,
  Plus,
  ArrowUpRight,
  Menu,
  X,
  Moon,
  Sun,
  CalendarDays,
  CheckCircle2,
  Clock,
  Users,
  Box,
  Lightbulb,
  Activity,
  ChevronRight,
  RefreshCw,
  History,
} from "lucide-react";
import { useResource, type SellerProfile, type PostPage } from "@/lib/market";
import { useAuth } from "@/lib/auth";
import { useDemo } from "@/lib/demo";
import { useLiveResource, type ReservationsPage } from "@/lib/claims";
import { Logo } from "./ui";
import { NotificationCenter } from "./account-center";
import { PublicReviews } from "./public-reviews";
import { SFPanel, SellerPickupTime, sellerMoment } from "./seller-ui";
const SellerContext = createContext<{
  profile: SellerProfile | null;
  loading: boolean;
  error: string;
  reload: () => void;
}>({ profile: null, loading: true, error: "", reload: () => {} });
export const useSellerWorkspace = () => useContext(SellerContext);
const navigation = [
  { href: "/seller", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/seller/profile", label: "My Shop", Icon: Store },
  { href: "/seller/posts", label: "Listings", Icon: Package },
  { href: "/seller/orders", label: "Orders & Reservations", Icon: ShoppingBag },
  { href: "/seller/collect", label: "Pickup & Handover", Icon: ScanLine },
  { href: "/seller/reviews", label: "Reviews", Icon: Star },
  {
    href: "/seller/profile#business-verification",
    label: "Business Verification",
    Icon: ShieldCheck,
  },
  { href: "/profile", label: "Profile & Account", Icon: User },
];
export function SellerShell({ children }: { children: ReactNode }) {
  const auth = useAuth(),
    { state, update } = useDemo(),
    path = usePathname(),
    [open, setOpen] = useState(false);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);
  const profile = useResource<{ profile: SellerProfile }>(
    auth.user?.role === "seller" && auth.user.email_verified
      ? "/seller/profile"
      : null,
  );
  useEffect(() => {
    const reload = profile.reload;
    const timer = setInterval(reload, 30000);
    window.addEventListener("focus", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [profile.reload]);
  const p = profile.data?.profile;
  return (
    <SellerContext.Provider
      value={{
        profile: p || null,
        loading: profile.loading,
        error: profile.error,
        reload: profile.reload,
      }}
    >
      <div className="sf-shell">
        <header className="sf-topbar">
          <Logo />
          <span className="sf-workspace-chip">
            <Store size={16} aria-hidden="true" />
            Seller Workspace
          </span>
          <div className="sf-topbar-actions">
            <NotificationCenter compact />
            <button
              className="icon-btn"
              aria-label="Toggle color theme"
              onClick={() =>
                update((s) => ({
                  ...s,
                  theme: state.theme === "dark" ? "light" : "dark",
                }))
              }
            >
              {state.theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <Link className="sf-shop-identity" href="/seller/profile">
              <span className="sf-shop-avatar">
                <Store size={23} aria-hidden="true" />
              </span>
              <span>
                <strong>{p?.shop_name || "My Shop"}</strong>
                <small>
                  {p?.verification_status === "approved"
                    ? "Verified Seller"
                    : p?.verification_status === "pending"
                      ? "Verification pending"
                      : p?.verification_status === "rejected"
                        ? "Verification rejected"
                        : "Seller account"}
                </small>
              </span>
            </Link>
            <button
              className="icon-btn sf-menu"
              aria-label={
                open ? "Close Seller navigation" : "Open Seller navigation"
              }
              aria-expanded={open}
              aria-controls="sf-sidebar"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <div className="sf-layout">
          <aside
            id="sf-sidebar"
            className={"sf-sidebar" + (open ? " is-open" : "")}
          >
            <div className="sf-sidebar-identity">
              <Store aria-hidden="true" />
              <strong>{p?.shop_name || "Seller Workspace"}</strong>
              <small>
                {p?.verification_status === "approved"
                  ? "Verified Seller"
                  : "Manage your shop"}
              </small>
            </div>
            <nav aria-label="Seller workspace">
              {navigation.map(({ href, label, Icon }) => (
                <Link
                  href={href}
                  key={label}
                  onClick={() => setOpen(false)}
                  aria-current={
                    (path === href && !href.includes("#")) ||
                    (href === "/seller/orders" &&
                      path.startsWith("/seller/reservations/"))
                      ? "page"
                      : undefined
                  }
                >
                  <Icon size={19} aria-hidden="true" />
                  {label}
                </Link>
              ))}
            </nav>
            <div className="sf-sidebar-footer">
              <Link href="/seller/new" className="button outline">
                <Plus size={17} aria-hidden="true" />
                Create Food Post
              </Link>
              <Link href="/">
                <ArrowUpRight size={16} aria-hidden="true" />
                Browse public food
              </Link>
              <Link href="/security">
                <User size={16} aria-hidden="true" />
                Account security
              </Link>
            </div>
          </aside>
          <main className="sf-main">{children}</main>
        </div>
      </div>
    </SellerContext.Provider>
  );
}
type Today = {
  date: string;
  reserved: number;
  collected: number;
  cancelled: number;
  missed: number;
  packets: number;
};
function Metric({
  label,
  value,
  Icon,
  note,
}: {
  label: string;
  value: number | undefined;
  Icon: typeof Box;
  note: string;
}) {
  return (
    <article className="sf-metric metric-card">
      <span className="sf-metric-icon">
        <Icon aria-hidden="true" />
      </span>
      <div>
        <strong>{value === undefined ? "—" : value}</strong>
        <span>{label}</span>
        <small>{note}</small>
      </div>
    </article>
  );
}
export function SellerDashboard() {
  const { profile, loading, error } = useSellerWorkspace();
  const today = useLiveResource<Today>("/seller/today"),
    live = useLiveResource<PostPage>(
      "/seller/posts?status=live&limit=1&page=1",
    ),
    posts = useResource<PostPage>("/seller/posts?limit=1&page=1"),
    total = useLiveResource<ReservationsPage>(
      "/seller/claims?filter=&limit=1&page=1",
    );
  const schedule = useLiveResource<ReservationsPage>(
    "/seller/claims?filter=today&status=reserved&sort=pickup&limit=5&page=1",
  );
  const updates = useLiveResource<{
    items: { id: string; title: string; created_at: string }[];
  }>("/me/notifications?page=1");
  return (
    <div className="sf-dashboard">
      <header className="sf-page-heading">
        <div>
          <h1>
            Welcome back, <span>{profile?.shop_name || "Seller"}</span>!
          </h1>
          <p>
            Manage your food listings, reservations and pickups in one place.
          </p>
        </div>
        <div className="sf-date">
          <CalendarDays size={18} />
          {today.data?.date || "Dhaka local day"}
        </div>
      </header>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="sf-dashboard-grid">
        <div className="sf-dashboard-primary">
          <SFPanel title="Today’s Overview">
            <h3 className="sf-subheading">Today’s pickup workload</h3>
            <p className="sf-muted">
              Current pickup windows overlapping {today.data?.date || "today"}{" "}
              in Asia/Dhaka. Counts represent reservations; packets count
              reserved portions.
            </p>
            {today.loading && !today.data ? (
              <p role="status">Loading today’s summary…</p>
            ) : today.error ? (
              <p className="form-error" role="alert">
                {today.error}
              </p>
            ) : today.data ? (
              <div
                className="sf-metrics"
                aria-label="Today's reservation counts"
              >
                <Metric
                  label="Live posts"
                  value={live.error ? undefined : live.data?.total}
                  Icon={Package}
                  note="Current live status"
                />
                <Metric
                  label="Reserved"
                  value={today.data.reserved}
                  Icon={Users}
                  note="Scheduled for today"
                />
                <Metric
                  label="Collected"
                  value={today.data.collected}
                  Icon={CheckCircle2}
                  note="Today’s pickup windows"
                />
                <Metric
                  label="Cancelled"
                  value={today.data.cancelled}
                  Icon={History}
                  note="Today’s pickup windows"
                />
                <Metric
                  label="No-show"
                  value={today.data.missed}
                  Icon={Clock}
                  note="Today’s pickup windows"
                />
                <Metric
                  label="Packets awaiting pickup"
                  value={today.data.packets}
                  Icon={Box}
                  note="Whole portions today"
                />
              </div>
            ) : (
              <p role="alert">Today’s summary is unavailable.</p>
            )}
            {live.error && <p role="alert">{live.error}</p>}
            <button
              className="sf-refresh text-button"
              onClick={() => {
                today.reload();
                live.reload();
                schedule.reload();
                total.reload();
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh summary
            </button>
          </SFPanel>
          <SFPanel title="Today’s Pickup Schedule" Icon={CalendarDays}>
            <div className="sf-panel-caption">
              <p>
                Reserved orders with current pickup windows overlapping today.
              </p>
              <Link href="/seller/orders">
                View all orders <ChevronRight size={15} />
              </Link>
            </div>
            {schedule.loading && !schedule.data ? (
              <p role="status">Loading pickup schedule…</p>
            ) : schedule.error ? (
              <p role="alert">{schedule.error}</p>
            ) : schedule.data?.items.length ? (
              <div className="sf-schedule">
                {schedule.data.items.map((c) => (
                  <Link href={"/seller/reservations/" + c.id} key={c.id}>
                    <span className="sf-schedule-time">
                      <SellerPickupTime claim={c} />
                    </span>
                    {c.snapshot.images?.[0] && (
                      <img
                        src={
                          c.snapshot.images[0].thumbnail_url ||
                          c.snapshot.images[0].url
                        }
                        alt=""
                      />
                    )}
                    <span>
                      <strong>{c.snapshot.title}</strong>
                      <small>
                        Reservation: {c.quantity}{" "}
                        {c.quantity === 1 ? "portion" : "portions"}
                      </small>
                    </span>
                    <span className="sf-pending">Reserved</span>
                    <ChevronRight size={15} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="sf-empty">
                No reserved pickups scheduled for today.
              </p>
            )}
          </SFPanel>
          <SFPanel title="Recent Activity" Icon={Activity}>
            <div className="sf-panel-caption">
              <p>Recent updates for your account.</p>
              <Link href="/notifications">
                View all updates
                <ChevronRight size={15} />
              </Link>
            </div>
            {updates.loading && !updates.data ? (
              <p role="status">Loading activity…</p>
            ) : updates.error ? (
              <p role="alert">{updates.error}</p>
            ) : updates.data?.items.length ? (
              <ul className="sf-activity">
                {updates.data.items.slice(0, 3).map((n) => (
                  <li key={n.id}>
                    <CheckCircle2 aria-hidden="true" />
                    <span>
                      <strong>{n.title}</strong>
                      <small>{sellerMoment(n.created_at)}</small>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sf-empty">No account updates yet.</p>
            )}
          </SFPanel>
        </div>
        <div className="sf-dashboard-secondary">
          <SFPanel title="Quick Actions" Icon={Plus}>
            <div className="sf-quick-actions">
              <Link className="button" href="/seller/new">
                <Plus size={19} />
                Create Food Listing
              </Link>
              <Link className="button outline" href="/seller/orders">
                <CalendarDays size={18} />
                View Orders & Reservations
                <ChevronRight size={16} />
              </Link>
              <Link className="button outline" href="/seller/collect">
                <ScanLine size={18} />
                Verify Pickup (OTP / QR)
                <ChevronRight size={16} />
              </Link>
              <Link className="button outline" href="/seller/posts">
                <Package size={18} />
                Manage Listings
                <ChevronRight size={16} />
              </Link>
            </div>
          </SFPanel>
          <SFPanel title="My Shop Overview" Icon={Store}>
            {loading ? (
              <p role="status">Loading shop…</p>
            ) : profile ? (
              <>
                <div className="sf-shop-overview">
                  <span className="sf-shop-avatar">
                    <Store />
                  </span>
                  <div>
                    <h3>{profile.shop_name}</h3>
                    <p>
                      {profile.verification_status === "approved"
                        ? "Verified Seller"
                        : profile.verification_status === "pending"
                          ? "Verification pending"
                          : "Verification rejected"}
                    </p>
                    <small>
                      {[profile.area, profile.city]
                        .filter(Boolean)
                        .join(" · ") || "Location not set"}
                    </small>
                  </div>
                  <Link className="button outline small" href="/seller/profile">
                    Edit Shop
                  </Link>
                </div>
                <dl className="sf-shop-stats">
                  <div>
                    <dt>Total listings</dt>
                    <dd>
                      {posts.error ? "Unavailable" : (posts.data?.total ?? "—")}
                    </dd>
                  </div>
                  <div>
                    <dt>Total reservations</dt>
                    <dd>
                      {total.error ? "Unavailable" : (total.data?.total ?? "—")}
                    </dd>
                  </div>
                </dl>
                {profile.verification_status !== "approved" && (
                  <div className="notice">
                    <div>
                      <strong>
                        {profile.verification_status === "pending"
                          ? "Your verification is in progress"
                          : "Your application was rejected"}
                      </strong>
                      <p>
                        Drafts can be saved. Only approved Sellers can publish.
                      </p>
                    </div>
                  </div>
                )}
                {profile.rejection_reason && (
                  <p className="form-error">{profile.rejection_reason}</p>
                )}
              </>
            ) : (
              <p>Shop profile unavailable.</p>
            )}
          </SFPanel>
          <SFPanel
            title="Tips for a Better Impact"
            Icon={Lightbulb}
            className="sf-tips"
          >
            <ul>
              <li>
                <CheckCircle2 />
                Post surplus food early for more reservations.
              </li>
              <li>
                <CheckCircle2 />
                Keep pickup time and location accurate.
              </li>
              <li>
                <CheckCircle2 />
                Verify pickup before explicitly confirming handover.
              </li>
            </ul>
          </SFPanel>
        </div>
      </div>
    </div>
  );
}
export function SellerReviews() {
  const { profile, loading, error } = useSellerWorkspace();
  return (
    <div className="sf-reviews">
      <h1>Customer reviews</h1>
      {loading ? (
        <p role="status">Loading shop…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : profile?.verification_status === "approved" ? (
        <PublicReviews sellerID={profile.user_id} />
      ) : (
        <p>Your public reviews will be available after Seller approval.</p>
      )}
    </div>
  );
}
