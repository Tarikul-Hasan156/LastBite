import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/lb039-visual";
mkdirSync(out, { recursive: true });
const cats = [
  "reservations",
  "notifications",
  "account",
  "posts",
  "reports",
  "reviews",
  "kyc",
  "audit",
];
const entries = Array.from({ length: 45 }, (_, i) => ({
  id: `audit:${900 - i}`,
  category: cats[i % 8],
  occurred_at: new Date(Date.UTC(2026, 10, 20, 12 - i)).toISOString(),
  event_type: "recorded",
  actor_id: "30",
  actor_role: "admin",
  target_type: "user",
  target_id: "910",
  status:
    i % 5 === 0
      ? "collected"
      : i % 5 === 1
        ? "cancelled_by_provider"
        : "recorded",
  summary: `Synthetic recorded event ${i + 1}`,
  details: {
    reason: "Actual synthetic persisted reason",
    sent_at: "2026-11-20T12:00:00.000000Z",
    previous_status: "reserved",
    status: "collected",
  },
}));
async function setup(page: Page, role = "admin") {
  const s = {
    role,
    auth: true,
    error: false,
    empty: false,
    gate: null as Promise<void> | null,
    queries: [] as string[],
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() =>
    localStorage.setItem(
      "lastbite-demo-v1",
      JSON.stringify({ theme: "light" }),
    ),
  );
  await page.route("**/api/v1/**", async (route) => {
    const u = new URL(route.request().url());
    const path = u.pathname.replace("/api/v1", "");
    if (path === "/me")
      return route.fulfill({
        json: s.auth
          ? {
              user: {
                id: 910,
                name: "Synthetic Admin",
                email: "history-admin@example.test",
                role: s.role,
                email_verified: true,
                verified: true,
              },
            }
          : { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
        status: s.auth ? 200 : 401,
      });
    if (path === "/auth/refresh")
      return route.fulfill({
        status: 401,
        json: { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      });
    if (path === "/admin/history") {
      s.queries.push(u.search);
      if (s.gate) await s.gate;
      if (s.error)
        return route.fulfill({
          status: 503,
          json: {
            error: {
              code: "UNAVAILABLE",
              message: "History temporarily unavailable.",
            },
          },
        });
      let rows = s.empty ? [] : entries;
      const category = u.searchParams.get("category"),
        q = u.searchParams.get("search");
      if (q) rows = rows.filter((v) => v.summary.includes(q));
      const counts: Record<string, number> = {};
      for (const v of rows) counts[v.category] = (counts[v.category] || 0) + 1;
      if (category) rows = rows.filter((v) => v.category === category);
      const n = Number(u.searchParams.get("page") || 1);
      return route.fulfill({
        json: {
          items: rows.slice((n - 1) * 20, n * 20),
          total: rows.length,
          page: n,
          limit: 20,
          categories: counts,
        },
      });
    }
    if (path === "/admin/history-entry") {
      const record = entries.find((v) => v.id === u.searchParams.get("id"));
      return route.fulfill({ json: { record, timeline: [record], total: 1 } });
    }
    if (path === "/me/notifications")
      return route.fulfill({ json: { items: [], unread: 0, page: 1 } });
    return route.fulfill({ json: { items: [], total: 0 } });
  });
  return s;
}
test("History reference layout, real projected details, filters and combined pagination", async ({
  page,
}) => {
  const s = await setup(page);
  await page.setViewportSize({ width: 1365, height: 850 });
  await page.goto("/admin/history");
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "History", exact: true }),
  ).toHaveAttribute("href", "/admin/history");
  await expect(page.getByText("Showing 1–20 of 45 records")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Showing 21–40 of 45 records")).toBeVisible();
  await page.getByLabel("History date range").selectOption("all");
  await expect.poll(() => s.queries.at(-1)).toContain("range=all");
  await expect(page.getByText("Showing 1–20 of 45 records")).toBeVisible();
  await page
    .getByRole("button", { name: "View details", exact: true })
    .first()
    .click();
  const panel = page.getByRole("complementary", { name: "History details" });
  await expect(
    panel.getByText("Actual synthetic persisted reason"),
  ).toBeVisible();
  await expect(panel.locator("ol li")).toHaveCount(1);
  await expect(panel.locator("time").first()).toContainText("06:00 PM");
  await expect(panel.locator(".hc-values")).toContainText("06:00 PM");
  expect(
    await page
      .locator("td .hc-status-cancelled_by_provider")
      .first()
      .evaluate(
        (el) =>
          el.getBoundingClientRect().right <=
          el.parentElement!.getBoundingClientRect().right,
      ),
  ).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-desktop.png`,
    fullPage: true,
  });
  await panel.getByRole("button", { name: "Close history details" }).click();
  await expect(
    page.getByRole("button", { name: "View details", exact: true }).first(),
  ).toBeFocused();
  await page.getByLabel("History category").selectOption("account");
  await expect.poll(() => s.queries.at(-1)).toContain("category=account");
  await expect(page.locator("tbody tr")).toHaveCount(6);
  await page.getByLabel("Actor role").selectOption("seller");
  await expect.poll(() => s.queries.at(-1)).toContain("role=seller");
  await page.getByLabel("History status").selectOption("recorded");
  await expect.poll(() => s.queries.at(-1)).toContain("status=recorded");
  await page
    .getByRole("textbox", { name: "Search history records" })
    .fill("not-present");
  await page
    .getByRole("button", { name: "Search history", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No matching history" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Export", exact: true }),
  ).toHaveCount(0);
});
test("History loading, error/retry and empty states stay distinct", async ({
  page,
}) => {
  const s = await setup(page);
  let release!: () => void;
  s.gate = new Promise<void>((resolve) => (release = resolve));
  await page.goto("/admin/history");
  await expect(
    page.getByText("Loading history…", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-loading.png`,
    fullPage: true,
  });
  s.error = true;
  release();
  await expect(page.locator(".hc-state[role=alert]")).toContainText(
    "History temporarily unavailable",
  );
  s.gate = null;
  s.error = false;
  s.empty = true;
  await page.getByRole("button", { name: "Retry history" }).click();
  await expect(
    page.getByRole("heading", { name: "No matching history" }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-empty.png`,
    fullPage: true,
  });
});
test("History mobile/tablet/dark, keyboard, reduced motion and 200% text", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/admin/history");
  await expect(page.locator("tbody tr")).toHaveCount(20);
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page
      .getByRole("button", { name: "View details", exact: true })
      .first()
      .click();
    await expect(
      page
        .getByRole("complementary", { name: "History details" })
        .getByText("Actual synthetic persisted reason"),
    ).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: `${out}/admin-history-${width === 390 ? "mobile" : "tablet"}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Close history details" }).click();
  }
  await page.setViewportSize({ width: 1365, height: 850 });
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-dark.png`,
    fullPage: true,
  });
  await page.getByLabel("History date range").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("History status")).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
for (const role of ["consumer", "seller", "guest"])
  test(`${role} cannot render Admin History`, async ({ page }) => {
    const s = await setup(page, role);
    if (role === "guest") s.auth = false;
    await page.goto("/admin/history");
    await expect(
      page.getByRole("heading", { name: "History", exact: true }),
    ).toHaveCount(0);
    await expect.poll(() => s.queries.length).toBe(0);
  });
test("real unauthenticated history endpoints deny private data", async ({
  request,
}) => {
  for (const path of [
    "/admin/history?range=all",
    "/admin/history-entry?id=audit:1",
  ]) {
    const r = await request.get("/api/v1" + path);
    expect(r.status()).toBe(401);
    const body = await r.json();
    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(body).not.toHaveProperty("items");
    expect(body).not.toHaveProperty("record");
    expect(body.error.details).toEqual({});
  }
});

test("isolated real Admin History API, refresh and recorded detail", async ({
  page,
}) => {
  const origin = "http://localhost:3001";
  await page.goto("/admin/login");
  const attestation = await page.request.get("/api/v1/auth/csrf");
  expect(attestation.headers()["x-lastbite-test-isolation"]).toBe("v1");
  const csrf = (await attestation.json()).csrf_token;
  const login = await page.request.post("/api/v1/admin/auth/login", {
    headers: { Origin: origin, "X-CSRF-Token": csrf },
    data: {
      identifier: "phase3-admin@example.test",
      password: "isolated-phase3-admin-only",
    },
  });
  expect(login.status()).toBe(200);
  await page.goto("/admin/history");
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await page.getByLabel("History date range").selectOption("all");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  const response = await page.request.get("/api/v1/admin/history?range=all");
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result.total).toBeGreaterThan(0);
  expect(result.items.length).toBeLessThanOrEqual(20);
  await page
    .getByRole("button", { name: "View details", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Recorded timeline", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-real-api.png`,
    fullPage: true,
  });
  const actionResponse = await page.request.get(
    "/api/v1/admin/history?range=all&action=user_warning",
  );
  expect(actionResponse.status()).toBe(200);
  const actionRows = await actionResponse.json();
  expect(actionRows.total).toBeGreaterThan(0);
  expect(
    actionRows.items.every(
      (v: { event_type: string }) => v.event_type === "user_warning",
    ),
  ).toBe(true);
  const sentResponse = await page.request.get(
    "/api/v1/admin/history?range=all&category=notifications&status=sent",
  );
  expect(sentResponse.status()).toBe(200);
  const sentRows = await sentResponse.json();
  expect(sentRows.total).toBeGreaterThan(0);
  for (const row of sentRows.items) {
    expect(row.details.sent_at).toMatch(/Z$/);
    expect(Number.isFinite(Date.parse(row.details.sent_at))).toBe(true);
  }
  await page.getByLabel("History category").selectOption("notifications");
  await page.getByLabel("History status").selectOption("sent");
  await page
    .getByRole("button", { name: "View details", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Recorded timeline", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".hc-values")).not.toContainText(
    sentRows.items[0].details.sent_at,
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/admin-history-real-api-notification.png`,
    fullPage: true,
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});
