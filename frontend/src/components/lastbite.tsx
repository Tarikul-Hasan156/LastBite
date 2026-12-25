"use client";
import Link from "next/link";
import {
  AccountCenter,
  PersonalInformation,
  AccountAccess,
  AccountSecurity,
  AuthenticationDialog,
  PasswordRecovery,
  NotificationCenter,
} from "./account-center";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Heart,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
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
import { ReviewPage } from "./reviews";
import { PublicShop } from "./public-marketplace";
import { DiscoveryLocation } from "./discovery-location";
import FoodDetails from "./food-details";

import { Orders, PickupTicket } from "./reservations";
import { Auth, VerifyEmail, CheckEmail, SessionGate } from "./account";
import Seller from "./seller";
import { SellerShell } from "./seller-workspace";

import Admin from "./admin";
import { HowItWorks, Logo } from "./ui";
import {
  PublicDataProvider,
  type PublicSeed,
  usePublicSeed,
} from "@/lib/public-data";
export default function LastBite({
  path,
  initialData = {},
}: {
  path: string[];
  initialData?: PublicSeed;
}) {
  return (
    <PublicDataProvider data={initialData}>
      <DemoProvider>
        <App path={path} />
      </DemoProvider>
    </PublicDataProvider>
  );
}
function App({ path }: { path: string[] }) {
  const renderYear =
    usePublicSeed<number>("__renderYear") ?? new Date().getFullYear();
  const { state, update, toast } = useDemo();
  const [menu, setMenu] = useState(false);
  const [authDialog, setAuthDialog] = useState(false);
  const page = path[0] || "browse";
  const isAuth =
    page === "login" ||
    page === "register" ||
    (page === "admin" && path[1] === "login");
  const marketplace = ["browse", "explore", "saved", "shops"].includes(page);
  const dashboard = (page === "seller" || page === "admin") && !isAuth;
  const accountReference = [
    "profile",
    "security",
    "notifications",
    "forgot-password",
    "reset-password",
    "check-email",
    "login",
    "register",
  ].includes(page);
  const nav =
    state.user?.role === "admin"
      ? [
          { href: "admin", label: "Dashboard Overview", icon: LayoutDashboard },
          {
            href: "admin/verification",
            label: "KYC & Verification",
            icon: ShieldCheck,
          },
          { href: "admin/users", label: "Sellers & Accounts", icon: Users },
          { href: "admin/reports", label: "Reports & Violations", icon: Flag },
          { href: "admin/reviews", label: "Review Moderation", icon: Flag },
          { href: "admin/posts", label: "Posts & audit", icon: ClipboardList },
          { href: "admin/history", label: "History", icon: Clock },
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
    page === "forgot-password" || page === "reset-password" ? (
      <PasswordRecovery confirm={page === "reset-password"} />
    ) : page === "security" ? (
      <AccountAccess>
        <AccountSecurity />
      </AccountAccess>
    ) : page === "reviews" ? (
      <SessionGate role="consumer" path={"/" + path.join("/")}><ReviewPage claimID={path[1]}/></SessionGate>
    ) : page === "history" ? (
      <SessionGate role="consumer" path="/history">
        <Orders history />
      </SessionGate>
    ) : page === "saved" ? (
      <Browse saved />
    ) : page === "verify-email" ? (
      <VerifyEmail />
    ) : page === "check-email" ? (
      <CheckEmail />
    ) : isAuth ? (
      <Auth registration={page === "register"} admin={page === "admin"} />
    ) : page === "browse" || page === "explore" ? (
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
      <AccountAccess>
        {path[1] === "details" ? <PersonalInformation /> : <AccountCenter />}
      </AccountAccess>
    ) : page === "notifications" ? (
      <AccountAccess>
        <NotificationCenter />
      </AccountAccess>
    ) : page === "seller" ? (
      <SessionGate role="seller" path={"/" + path.join("/")}>
        <Seller path={path} />
      </SessionGate>
    ) : page === "admin" ? (
      <SessionGate role="admin" path={"/" + path.join("/")}>
        <Admin section={path[1]} />
      </SessionGate>
    ) : page === "shops" ? (
      <PublicShop
        postID={path[1] === "seller" ? undefined : path[1]}
        sellerID={path[1] === "seller" ? path[2] : undefined}
      />
    ) : (
      <HowItWorks terms={page === "terms"} />
    );
  return (
    <>
      {authDialog && !isAuth && (
        <AuthenticationDialog close={() => setAuthDialog(false)} />
      )}
      {!(page === "seller" && !isAuth) && (
        <header
          className={
            "header" +
            (page === "admin" && !isAuth ? " aj-header" : "") +
            (marketplace ? " pk-header" : "")
          }
        >
          <div className="header-inner">
            <Logo />
            {marketplace ? (
              <DiscoveryLocation />
            ) : (
              <Link href="/" className="location">
                <MapPin size={17} />
                <span>
                  Pickup locations <small>Find a pickup nearby</small>
                </span>
                <ChevronDown size={14} />
              </Link>
            )}
            <nav className="desktop-nav">
              <Link className={page === "browse" || page === "explore" ? "active" : ""} href="/">
                Discover food
              </Link>
              <Link href="/how-it-works">How it works</Link>
              <Link
                href={
                  state.user?.role === "admin"
                    ? "/admin"
                    : state.user?.role === "seller"
                      ? "/seller"
                      : "/register?role=seller"
                }
              >
                {state.user?.role === "admin"
                  ? "Admin dashboard"
                  : state.user?.role === "seller"
                    ? "My Shop"
                    : "For businesses"}{" "}
                <ArrowUpRight size={13} />
              </Link>
            </nav>
            <div className="header-actions">
              {marketplace && (
                <Link
                  className="icon-btn pk-saved-nav"
                  href="/saved"
                  aria-label="Saved food"
                >
                  <Heart size={20} />
                </Link>
              )}
              {page !== "notifications" && <NotificationCenter compact />}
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
                {state.theme === "dark" ? (
                  <Sun size={19} />
                ) : (
                  <Moon size={19} />
                )}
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
                onClick={(e) => {
                  if (!state.user) {
                    e.preventDefault();
                    setAuthDialog(true);
                  }
                }}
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
      )}
      {menu && page !== "seller" && (
        <nav className="mobile-dropdown">
          <Link onClick={() => setMenu(false)} href="/how-it-works">
            How it works
          </Link>
          <Link
            onClick={() => setMenu(false)}
            href={
              state.user?.role === "seller"
                ? "/seller"
                : "/register?role=seller"
            }
          >
            For businesses
          </Link>
          <Link onClick={() => setMenu(false)} href="/profile">
            My profile
          </Link>
        </nav>
      )}
      {dashboard ? (
        page === "seller" ? (
          <SellerShell>{content}</SellerShell>
        ) : (
          <div className="dashboard-layout aj-workspace">
            <aside className="sidebar">
              <div className="workspace-label">
                {page === "admin" ? "Admin Workspace" : "SELLER WORKSPACE"}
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
        )
      ) : (
        <main
          className={
            "main " +
            (isAuth ? "auth-main " : "") +
            (accountReference ? "ah-main" : "") +
            (marketplace ? " pk-main" : "")
          }
        >
          {content}
        </main>
      )}
      <footer className="footer">
        <div className="footer-main">
          <div>
            <Logo />
          </div>
          <div className="footer-links">
            <Link href="/how-it-works">How it works</Link>
            <Link
              href={
                state.user?.role === "seller"
                  ? "/seller"
                  : "/register?role=seller"
              }
            >
              For businesses
            </Link>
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
          <span>© {renderYear} LastBite.</span>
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
