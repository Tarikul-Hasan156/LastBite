"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Flag,
  LayoutDashboard,
  MapPin,
  Menu,
  Moon,
  Package,
  ScanLine,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
  User,
  Users,
  X,
} from "lucide-react";
import { DemoProvider, useDemo } from "@/lib/demo";
import Browse from "./browse";
import FoodDetails from "./food-details";
import { useResource, FoodPost, PostPage, toFood } from "@/lib/market";
import { Notifications, Orders, PickupTicket } from "./reservations";
import { Auth, Profile, VerifyEmail, CheckEmail, SessionGate } from "./account";
import Seller from "./seller";
import { PublicReviews, ReportAction } from "./public-reviews";
import Admin from "./admin";
import { Empty, FoodCard, HowItWorks, Logo, PageTitle } from "./ui";
export default function LastBite({ path }: { path: string[] }) {
  return (
    <DemoProvider>
      <App path={path} />
    </DemoProvider>
  );
}
function App({ path }: { path: string[] }) {
  const { state, update, toast } = useDemo();
  const [menu, setMenu] = useState(false);
  const page = path[0] || "browse";
  const isAuth =
    page === "login" ||
    page === "register" ||
    (page === "admin" && path[1] === "login");
  const dashboard = (page === "seller" || page === "admin") && !isAuth;
  const nav =
    state.user?.role === "admin"
      ? [
          { href: "admin", label: "Overview", icon: LayoutDashboard },
          {
            href: "admin/verification",
            label: "Seller verification",
            icon: ShieldCheck,
          },
          { href: "admin/users", label: "Users", icon: Users },
          { href: "admin/reports", label: "Reports", icon: Flag },
          { href: "admin/reviews", label: "Reviews", icon: Flag },
          { href: "admin/posts", label: "Posts & audit", icon: ClipboardList },
        ]
      : state.user?.role === "seller"
        ? [
            { href: "seller", label: "Today", icon: LayoutDashboard },
            { href: "seller/posts", label: "My posts", icon: Package },
            { href: "seller/profile", label: "Shop profile", icon: Store },
            { href: "seller/orders", label: "Orders", icon: ShoppingBag },
            { href: "seller/collect", label: "Verify pickup", icon: ScanLine },
          ]
        : [
            { href: "", label: "Discover", icon: Search },
            { href: "orders", label: "My orders", icon: ShoppingBag },
            { href: "notifications", label: "Updates", icon: Bell },
            { href: "profile", label: "Profile", icon: User },
          ];
  const content =
    page === "verify-email" ? (
      <VerifyEmail />
    ) : page === "check-email" ? (
      <CheckEmail />
    ) : isAuth ? (
      <Auth registration={page === "register"} admin={page === "admin"} />
    ) : page === "browse" ? (
      <Browse />
    ) : page === "food" ? (
      <FoodDetails id={path[1]} />
    ) : page === "orders" ? (
      <SessionGate role="consumer" path="/orders">
        <Orders />
      </SessionGate>
    ) : page === "ticket" ? (
      <SessionGate role="consumer" path={"/" + path.join("/")}>
        <PickupTicket id={path[1]} />
      </SessionGate>
    ) : page === "profile" ? (
      <Profile />
    ) : page === "notifications" ? (
      <Notifications />
    ) : page === "seller" ? (
      <SessionGate role="seller" path={"/" + path.join("/")}>
        <Seller path={path} />
      </SessionGate>
    ) : page === "admin" ? (
      <SessionGate role="admin" path={"/" + path.join("/")}>
        <Admin section={path[1]} />
      </SessionGate>
    ) : page === "shops" ? (
      <Shop id={path[1]} />
    ) : (
      <HowItWorks terms={page === "terms"} />
    );
  return (
    <>
      <header className="header">
        <div className="header-inner">
          <Logo />
          <Link href="/" className="location">
            <MapPin size={17} />
            <span>
              Dhaka <small>Your neighborhood</small>
            </span>
            <ChevronDown size={14} />
          </Link>
          <nav className="desktop-nav">
            <Link className={page === "browse" ? "active" : ""} href="/">
              Discover food
            </Link>
            <Link href="/how-it-works">How it works</Link>
            <Link href={state.user?.role === "admin" ? "/admin" : "/seller"}>
              {state.user?.role === "admin"
                ? "Admin dashboard"
                : state.user?.role === "seller"
                  ? "Seller dashboard"
                  : "For businesses"}{" "}
              <ArrowUpRight size={13} />
            </Link>
          </nav>
          <div className="header-actions">
            <button
              className="icon-btn theme-toggle"
              aria-label="Toggle color theme"
              onClick={() =>
                update((s) => ({
                  ...s,
                  theme: s.theme === "dark" ? "light" : "dark",
                }))
              }
            >
              {state.theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <Link
              href={
                state.user?.role === "seller"
                  ? "/seller/orders"
                  : state.user?.role === "admin"
                    ? "/admin"
                    : "/orders"
              }
              className="icon-btn order-link"
              aria-label="My orders"
            >
              <ShoppingBag size={20} />
              {state.claims.some((c) => c.status === "reserved") && <i />}
            </Link>
            <Link
              href={state.user ? "/profile" : "/login"}
              className="button small"
            >
              {state.user ? (
                <>
                  <User size={15} />
                  {state.user.name.split(" ")[0]}
                </>
              ) : (
                "Sign in"
              )}
              {!state.user && <ArrowRight size={15} />}
            </Link>
            <button
              className="icon-btn mobile-menu"
              aria-label="Open navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <nav className="mobile-dropdown">
          <Link onClick={() => setMenu(false)} href="/how-it-works">
            How it works
          </Link>
          <Link onClick={() => setMenu(false)} href="/seller">
            For businesses
          </Link>
          <Link onClick={() => setMenu(false)} href="/profile">
            My profile
          </Link>
        </nav>
      )}
      {dashboard ? (
        <div className="dashboard-layout">
          <aside className="sidebar">
            <div className="workspace-label">
              {page === "admin" ? "ADMIN WORKSPACE" : "SELLER WORKSPACE"}
            </div>
            {nav.map((n) => (
              <Link
                className={path.join("/") === n.href ? "active" : ""}
                key={n.href}
                href={"/" + n.href}
              >
                <n.icon size={19} />
                {n.label}
              </Link>
            ))}
            <div className="sidebar-bottom">
              <Link href="/">
                Back to discover <ArrowUpRight size={14} />
              </Link>
            </div>
          </aside>
          <main className="dashboard-main">{content}</main>
        </div>
      ) : (
        <main className={"main " + (isAuth ? "auth-main" : "")}>{content}</main>
      )}
      <footer className="footer">
        <div className="footer-main">
          <div>
            <Logo />
          </div>
          <div className="footer-links">
            <Link href="/how-it-works">How it works</Link>
            <Link href="/seller">For businesses</Link>
            <Link href="/terms">Terms & privacy</Link>
          </div>
          <span className="made-in">
            Made for our neighborhoods.
            <br />
            <strong>
              Dhaka, Bangladesh <span>↗</span>
            </strong>
          </span>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} LastBite.</span>
          <span className="demo-label">
            <span />
            Reserve online · Pay at pickup
          </span>
        </div>
      </footer>
      <nav className="bottom-nav">
        {nav.slice(0, 4).map((n) => (
          <Link
            className={path.join("/") === n.href ? "active" : ""}
            key={n.href}
            href={"/" + n.href}
          >
            <n.icon size={20} />
            <span>{n.label}</span>
          </Link>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={19} />
          {toast}
        </div>
      )}
    </>
  );
}
function Shop({ id }: { id: string }) {
  const detail = useResource<{ post: FoodPost }>(
    "/posts/" + encodeURIComponent(id),
  );
  const list = useResource<PostPage>("/posts?limit=50");
  if (detail.loading || list.loading) return <p role="status">Loading shop…</p>;
  if (detail.error || !detail.data)
    return (
      <Empty
        title="Shop not found"
        description={detail.error || "Discover another shop."}
      />
    );
  const p = detail.data.post;
  return (
    <>
      <PageTitle title={p.shop_name} description={p.area + ", " + p.city} />
      <ReportAction
        targetType="user"
        targetID={p.seller_id}
        ownerID={p.seller_id}
      />
      <PublicReviews sellerID={p.seller_id} />
      <h2 className="space-heading">Available food</h2>
      <div className="food-grid">
        {list.data?.items
          .filter((i) => i.seller_id === p.seller_id)
          .map((i) => (
            <FoodCard key={i.id} food={toFood(i)} />
          ))}
      </div>
    </>
  );
}
