import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
const out = process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/phase8j-visual";
mkdirSync(out, { recursive: true });
const account = {
  id: "881",
  name: "Synthetic Seller",
  email: "seller@example.test",
  role: "seller",
  status: "active",
  email_verified: true,
  seller_verification: "pending",
  created_at: "2026-11-17T06:00:00Z",
};
const application = {
  user_id: "881",
  name: account.name,
  email: account.email,
  shop_name: "Synthetic Bakery",
  address: "Synthetic address",
  area: "Mirpur",
  city: "Dhaka",
  verification_status: "pending",
  documents: [
    {
      id: "31",
      document_type: "nid",
      mime_type: "image/png",
      download_url: "/api/v1/admin/sellers/881/documents/31",
      size_bytes: 68,
    },
  ],
};
const post = {
  id: "11",
  seller_id: "881",
  title: "Synthetic Food",
  description: "Synthetic surplus food",
  shop_name: application.shop_name,
  status: "live",
  category: "bakery",
  post_type: "sell",
  unit_price: "40.20",
  remaining_quantity: 8,
  total_quantity: 12,
  city: "Dhaka",
  area: "Mirpur",
  pickup_address: "Synthetic address",
  pickup_start: "2026-11-20T08:00:00Z",
  pickup_end: "2026-11-20T10:00:00Z",
  storage_type: "room_temp",
  consume_within_hours: 4,
  ingredients: "Flour",
  allergens: [],
  images: [],
};
async function setup(page: Page, role = "admin") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = {
    queries: [] as string[],
    actions: [] as string[],
    status: "active",
    hidden: false,
    fail: false,
    empty: false,
  };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      p = url.pathname.replace("/api/v1", "");
    state.queries.push(p + url.search);
    const ok = (json: unknown) => route.fulfill({ json });
    if (p === "/me")
      return ok({
        user: {
          id: 99,
          name: "Synthetic Admin",
          role,
          email_verified: true,
          verified: true,
        },
      });
    if (p === "/auth/csrf") return ok({ csrf_token: "synthetic-only" });
    if (p.startsWith("/admin/") && role !== "admin")
      return route.fulfill({
        status: 403,
        json: { error: { code: "FORBIDDEN", message: "Not authorized." } },
      });
    if (state.fail && p.startsWith("/admin/"))
      return route.fulfill({
        status: 503,
        json: {
          error: { code: "UNAVAILABLE", message: "Temporarily unavailable." },
        },
      });
    if (
      state.empty &&
      [
        "/admin/users",
        "/admin/sellers",
        "/admin/reports",
        "/admin/reviews",
        "/admin/posts",
        "/admin/audit-history",
      ].includes(p)
    )
      return ok({ items: [], total: 0 });
    if (p === "/admin/operations")
      return ok({
        outbox_pending: 2,
        outbox_failed: 0,
        outbox_exhausted: 0,
        database_open_connections: 3,
        database_wait_count: 0,
        worker_processing: "not_measured",
      });
    if (p.includes("/documents/"))
      return route.fulfill({
        contentType: "image/png",
        body: readFileSync(resolve("tests/fixtures/synthetic-kyc.png")),
        headers: { "cache-control": "no-store" },
      });
    if (route.request().method() === "POST") {
      state.actions.push(p);
      if (p.endsWith("/suspend")) state.status = "suspended";
      if (p.endsWith("/reactivate")) state.status = "active";
      if (p.endsWith("/hide")) state.hidden = true;
      return ok({ message: "Recorded" });
    }
    if (p === "/admin/sellers") return ok({ items: [application], total: 1 });
    if (p === "/admin/sellers/881") return ok({ application });
    if (p === "/admin/users")
      return ok({ items: [{ ...account, status: state.status }], total: 21 });
    if (p === "/admin/users/881")
      return ok({ user: { ...account, status: state.status } });
    if (p === "/admin/reports")
      return ok({
        items: [
          {
            id: "7",
            target_type: "post",
            post_id: "11",
            reason: "Synthetic concern",
            status: "open",
            created_at: "2026-11-18T06:00:00Z",
          },
        ],
        total: 1,
      });
    if (p === "/admin/reports/7")
      return ok({
        report: {
          id: "7",
          reporter_id: "882",
          post_id: "11",
          target_type: "post",
          reason: "Synthetic concern",
          description: "Synthetic report details",
          status: "open",
          created_at: "2026-11-18T06:00:00Z",
        },
      });
    if (p === "/admin/reviews")
      return ok({
        items: [
          {
            id: "6",
            seller_id: "881",
            claim_id: "3",
            rating: 4,
            body: "Synthetic public review",
            status: state.hidden ? "hidden" : "visible",
            created_at: "2026-11-18T06:00:00Z",
          },
        ],
        total: 1,
      });
    if (p === "/admin/posts") return ok({ items: [post], total: 1 });
    if (p === "/admin/posts/11") return ok({ post });
    if (p.endsWith("/edit-logs"))
      return ok({
        items: [
          {
            field: "remaining_quantity",
            tier: 1,
            actor_kind: "seller",
            actor_id: "881",
            version: 7,
            created_at: "2026-11-18T06:00:00Z",
            old_value: 12,
            new_value: 8,
            is_material: false,
          },
        ],
      });
    if (p.includes("history"))
      return ok({
        items: [
          {
            id: "2",
            admin_id: "99",
            entity_type: "user",
            entity_id: "881",
            action: "user_warning",
            created_at: "2026-11-18T06:00:00Z",
            after: { reason: "Synthetic warning", status: "active" },
            before: { status: "active" },
          },
        ],
        total: 1,
      });
    return ok({ items: [], total: 0, unread: 0 });
  });
  return state;
}
async function capture(page: Page, name: string) {
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(
    page.getByRole("status").filter({ hasText: /Loading|Restoring/ }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return document.fonts.ready;
  });
  await page.screenshot({
    path: resolve(out, name + "-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  await page.screenshot({
    path: resolve(out, name + "-dark.png"),
    fullPage: true,
    animations: "disabled",
  });
  const contrasts = await page.evaluate(() => {
    const channels = (value: string) =>
      (value.match(/[\d.]+/g) || []).map(Number);
    const luminance = (rgb: number[]) =>
      rgb
        .slice(0, 3)
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [
      ".aj-workspace .sidebar > a:not(.active)",
      ".aj-workspace .button.outline:not(:disabled)",
    ].flatMap((selector) => {
      const el = document.querySelector(selector);
      if (!el) return [];
      let ancestor: Element | null = el,
        background: number[] = [];
      while (ancestor) {
        const values = channels(getComputedStyle(ancestor).backgroundColor);
        if (values.length >= 3 && (values.length < 4 || values[3] > 0)) {
          background = values;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      const color = channels(getComputedStyle(el).color);
      const a = luminance(color),
        b = luminance(background.length ? background : [255, 255, 255]);
      return [
        { selector, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) },
      ];
    });
  });
  for (const check of contrasts)
    expect(
      check.ratio,
      `Dark contrast: ${check.selector}`,
    ).toBeGreaterThanOrEqual(4.5);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "light"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(out, name + "-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  const overflow = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    offenders: Array.from(document.querySelectorAll("body *"))
      .filter((el) => el.getBoundingClientRect().right > 320.5)
      .slice(0, 12)
      .map((el) => ({
        tag: el.tagName,
        cls: el.className,
        right: el.getBoundingClientRect().right,
      })),
  }));
  expect(
    overflow.width,
    JSON.stringify(overflow.offenders),
  ).toBeLessThanOrEqual(320);
}
test("8J A authoritative dashboard and working navigation", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Admin Workspace", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".aj-metric")).toHaveCount(6);
  await expect(
    page.getByText("Synthetic Bakery", { exact: true }),
  ).toBeVisible();
  await capture(page, "A-dashboard");
  await page.getByRole("link", { name: "Manage reports", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/reports$/);
});
test("8J B server account filters details warning and suspension confirmation", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts").fill("Synthetic");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect
    .poll(() => s.queries.some((q) => q.includes("search=Synthetic")))
    .toBe(true);
  await page.getByRole("button", { name: "View details" }).click();
  await expect(
    page.getByRole("heading", { name: "User Details" }),
  ).toBeVisible();
  await capture(page, "B-users");
  await page.getByRole("button", { name: "Issue warning" }).click();
  await page.getByLabel("Warning reason").fill("Synthetic reason for review");
  await page.getByRole("button", { name: "Record warning" }).click();
  await expect(
    page.getByText("Warning recorded. The account status is unchanged."),
  ).toBeVisible();
  expect(s.status).toBe("active");
  expect(s.actions).toContain("/admin/users/881/warn");
  await page.getByRole("button", { name: "Suspend account" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(s.actions).not.toContain("/admin/users/881/suspend");
});
test("8J C private KYC preview and required rejection confirmation", async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto("/admin/verification");
  await page.getByRole("button", { name: "Review application" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reject application", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".kyc-review-modal img")).toBeVisible();
  await capture(page, "C-kyc");
  await page.keyboard.press("Escape");
  state.fail = true;
  await page
    .getByRole("button", { name: "Review application", exact: true })
    .click();
  await expect(page.locator('.dashboard-main [role="alert"]')).toHaveText(
    "Temporarily unavailable.",
  );
  await expect(page.locator(".dashboard-main .notice")).toHaveCount(0);
});
test("8J D report investigation retains private target and actions", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/admin/reports");
  await page.getByRole("button", { name: "Review report" }).click();
  await expect(
    page.getByRole("region", { name: "Report details" }),
  ).toBeVisible();
  await expect(page.getByText("Synthetic report details")).toBeVisible();
  await capture(page, "D-reports");
});
test("8J E server review filtering and persisted moderation history", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/admin/reviews");
  await page.getByLabel("Star rating").selectOption("4");
  await expect
    .poll(() => s.queries.some((q) => q.includes("rating=4")))
    .toBe(true);
  await page.getByRole("button", { name: "Inspect review" }).click();
  await expect(
    page.getByRole("region", { name: "Review details" }),
  ).toBeVisible();
  await capture(page, "E-reviews");
  await page
    .getByLabel("Moderation reason", { exact: true })
    .fill("Synthetic moderation reason");
  await page.getByRole("button", { name: "Hide review", exact: true }).click();
  await expect(
    page.getByText("Review hidden. Public ratings have been updated."),
  ).toBeVisible();
  expect(s.actions).toContain("/admin/reviews/6/hide");
  await expect(
    page.getByRole("button", { name: "Restore review" }),
  ).toHaveCount(0);
});
test("8J F searchable persisted versioned audit and accurate current preview", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/admin/posts");
  await page.getByRole("button", { name: "View post history" }).click();
  await expect(page.getByText(/Version 7/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Post Preview" }),
  ).toBeVisible();
  await capture(page, "F-audit");
  await expect(page.getByRole("button", { name: /Unhide/ })).toHaveCount(0);
});
test("8J cross-role Admin access stays denied", async ({ page }) => {
  const s = await setup(page, "consumer");
  await page.goto("/admin/users");
  await expect(page.locator(".aj-user-table")).toHaveCount(0);
  expect(s.actions).toEqual([]);
});
test("8J dashboard errors never masquerade as zero counts", async ({
  page,
}) => {
  const s = await setup(page);
  s.fail = true;
  await page.goto("/admin");
  await expect(page.locator(".aj-metric strong").first()).toHaveText(
    "Unavailable",
  );
  await expect(page.getByRole("alert").first()).toBeVisible();
});

test("8J dashboard authoritative zero counts and empty queues", async ({
  page,
}) => {
  const state = await setup(page);
  state.empty = true;
  await page.goto("/admin");
  await expect(page.locator(".aj-metric strong")).toHaveText([
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
  ]);
  await expect(
    page.getByText("No pending applications.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No open reports.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No moderation recorded.", { exact: true }),
  ).toBeVisible();
});
