"use client";
import Link from "next/link";
import {
  ShieldCheck,
  Users,
  Flag,
  Layers,
  FileText,
  Store,
  ArrowUpRight,
  Activity,
  Sprout,
} from "lucide-react";
import { useResource, dhakaDate, dhakaTime } from "@/lib/market";
import { ReadableValue } from "./admin-history";

export function AdminHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="aj-heading">
      <span className="aj-heading-icon">
        <ShieldCheck />
      </span>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <span className="aj-sprout" aria-hidden="true">
        <Sprout size={64} />
      </span>
    </div>
  );
}
const metrics = [
  {
    label: "Pending KYC",
    path: "/admin/sellers?status=pending&page=1",
    href: "verification",
    icon: ShieldCheck,
  },
  {
    label: "Open reports",
    path: "/admin/reports?status=open&page=1",
    href: "reports",
    icon: Flag,
  },
  {
    label: "Hidden reviews",
    path: "/admin/reviews?status=hidden&page=1",
    href: "reviews",
    icon: Layers,
  },
  {
    label: "Food posts",
    path: "/admin/posts?page=1",
    href: "posts",
    icon: FileText,
  },
  {
    label: "Active Sellers",
    path: "/admin/users?role=seller&status=active&page=1",
    href: "users",
    icon: Store,
  },
  {
    label: "Suspended accounts",
    path: "/admin/users?status=suspended&page=1",
    href: "users",
    icon: Users,
  },
];
function Metric({ item }: { item: (typeof metrics)[number] }) {
  const r = useResource<{ total: number }>(item.path);
  return (
    <Link href={"/admin/" + item.href} className="aj-metric">
      <item.icon />
      <span>{item.label}</span>
      <strong>
        {r.loading
          ? "…"
          : r.error
            ? "Unavailable"
            : (r.data?.total ?? "Unavailable")}
      </strong>
      <small>
        View records <ArrowUpRight size={13} />
      </small>
    </Link>
  );
}
type Audit = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  admin_id: string;
  created_at: string;
  after: unknown;
};
export function AdminOverview() {
  const kyc = useResource<{
    items: {
      user_id: string;
      shop_name: string;
      verification_status: string;
    }[];
    total: number;
  }>("/admin/sellers?status=pending&page=1");
  const reports = useResource<{
    items: {
      id: string;
      reason: string;
      status: string;
      target_type: string;
    }[];
    total: number;
  }>("/admin/reports?status=open&page=1");
  const audit = useResource<{ items: Audit[]; total: number }>(
    "/admin/audit-history?page=1",
  );
  const ops = useResource<{
    outbox_pending: number;
    outbox_failed: number;
    outbox_exhausted: number;
    database_open_connections: number;
    database_wait_count: number;
    worker_processing: string;
  }>("/admin/operations");
  return (
    <div className="aj-overview">
      <AdminHeading
        title="Admin Workspace"
        description="Dashboard Overview · Review verifications, reports and platform operations."
      />
      <div className="aj-quick">
        {[
          ["verification", "Review KYC"],
          ["reports", "Manage reports"],
          ["reviews", "Moderate reviews"],
          ["posts", "Audit posts"],
        ].map(([href, label]) => (
          <Link
            className="button outline small"
            href={"/admin/" + href}
            key={href}
          >
            {label}
            <ArrowUpRight size={14} />
          </Link>
        ))}
      </div>
      <div className="aj-metrics">
        {metrics.map((item) => (
          <Metric key={item.label} item={item} />
        ))}
      </div>
      <div className="aj-overview-columns">
        <section className="panel">
          <h2>
            <Layers /> Recent Moderation
          </h2>
          <Link href="/admin/history">View all history →</Link>
          {audit.loading ? (
            <p role="status">Loading moderation…</p>
          ) : audit.error ? (
            <p role="alert">{audit.error}</p>
          ) : !audit.data?.items.length ? (
            <p>No moderation recorded.</p>
          ) : (
            audit.data.items.slice(0, 5).map((a) => (
              <article className="aj-feed" key={a.id}>
                <span className="badge">{a.action.replaceAll("_", " ")}</span>
                <strong>
                  {a.entity_type} #{a.entity_id}
                </strong>
                <small>
                  Admin {a.admin_id} · {dhakaDate(a.created_at)} ·{" "}
                  {dhakaTime(a.created_at)} (Dhaka)
                </small>
              </article>
            ))
          )}
        </section>
        <section className="panel">
          <h2>
            <ShieldCheck /> Pending KYC Queue
          </h2>
          {kyc.loading ? (
            <p role="status">Loading applications…</p>
          ) : kyc.error ? (
            <p role="alert">{kyc.error}</p>
          ) : !kyc.data?.items.length ? (
            <p>No pending applications.</p>
          ) : (
            kyc.data.items.slice(0, 5).map((a) => (
              <article className="aj-feed" key={a.user_id}>
                <Store />
                <strong>{a.shop_name}</strong>
                <Link
                  className="button outline small"
                  href="/admin/verification"
                >
                  Review
                </Link>
              </article>
            ))
          )}
        </section>
        <section className="panel">
          <h2>
            <Flag /> Reports Requiring Attention
          </h2>
          {reports.loading ? (
            <p role="status">Loading reports…</p>
          ) : reports.error ? (
            <p role="alert">{reports.error}</p>
          ) : !reports.data?.items.length ? (
            <p>No open reports.</p>
          ) : (
            reports.data.items.slice(0, 5).map((a) => (
              <article className="aj-feed" key={a.id}>
                <strong>{a.reason}</strong>
                <small>
                  {a.target_type} · {a.status}
                </small>
                <Link href="/admin/reports">Investigate report #{a.id} →</Link>
              </article>
            ))
          )}
        </section>
      </div>
      <section className="panel aj-operations">
        <h2>
          <Activity /> Platform Operations
        </h2>
        <p>
          Current backend snapshot. Uptime, growth and food-saved estimates are
          not measured.
        </p>
        {ops.loading ? (
          <p role="status">Loading operations…</p>
        ) : ops.error ? (
          <p role="alert">{ops.error}</p>
        ) : ops.data ? (
          <dl>
            {Object.entries(ops.data).map(([key, value]) => (
              <div key={key}>
                <dt>{key.replaceAll("_", " ")}</dt>
                <dd>
                  <ReadableValue
                    value={value === "not_measured" ? "Not measured" : value}
                  />
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>
    </div>
  );
}
