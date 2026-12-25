import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
test.setTimeout(60000);
const output =
  process.env.LASTBITE_VISUAL_DIR || resolve("test-results/phase8e-visual");
mkdirSync(output, { recursive: true });
const post = {
  id: "98001",
  seller_id: "900",
  title: "food-01",
  description: "",
  category: "bakery",
  post_type: "free",
  unit_price: null,
  total_quantity: 5,
  remaining_quantity: 5,
  max_per_user: 1,
  pickup_start: "2027-01-01T13:30:00Z",
  pickup_end: "2027-01-01T14:30:00Z",
  cooked_at: null,
  consume_within_hours: 4,
  consume_by: null,
  storage_type: "hot_held",
  ingredients: "Flour, butter",
  allergens: ["Wheat", "Milk"],
  status: "live",
  version: 1,
  pickup_address: "Rupnagar R/A, Mirpur-2",
  city: "Dhaka",
  area: "Rupnagar",
  material_edited_at: null,
  shop_name: "shop-01",
  rating: null,
  warnings: [],
  images: [
    { id: "1", url: "/food/bread.jpg", thumbnail_url: "/food/bread.jpg" },
  ],
};
function claim(id = "88001", status = "reserved") {
  return {
    id,
    post_id: post.id,
    seller_id: "900",
    quantity: 1,
    unit_price: "0.00",
    total_price: "0.00",
    status,
    moderation_cancelled: false,
    snapshot: { ...post, quantity: 1, total_price: "0.00", shop_phone: "" },
    pickup_start: post.pickup_start,
    pickup_end: post.pickup_end,
    reserved_at: "2026-11-14T00:00:00Z",
    cancel_without_penalty: false,
    material_change_post_version: null,
    pickup_code: "804217",
    qr_value: "lastbite:pickup:v1:88001:synthetic-ui-only",
  };
}
async function auth(page: Page) {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 2,
          name: "Synthetic Consumer",
          role: "consumer",
          email_verified: true,
          verified: true,
        },
      },
    }),
  );
  await page.route("**/api/v1/me/notifications?*", (r) =>
    r.fulfill({ json: { items: [], unread: 0, page: 1 } }),
  );
}
async function capture(page: Page, name: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
  if (name === "ticket") {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.screenshot({ path: resolve(output, "ticket-comparable.png") });
  }
  if (name === "ticket")
    await page.setViewportSize({ width: 1024, height: 893 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: resolve(output, name + "-desktop.png"),
    fullPage: false,
  });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "dark"));
  const inactiveTab = page.locator(".reservation-tabs a:not([aria-current])");
  if (await inactiveTab.count()) {
    await expect
      .poll(() =>
        inactiveTab.evaluate((el) => {
          const linear = (n: number) => {
            const v = n / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          };
          const light = (s: string) => {
            const rgb = s
              .match(/[\d.]+/g)!
              .slice(0, 3)
              .map(Number)
              .map(linear);
            return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
          };
          const text = light(getComputedStyle(el).color),
            surface = light(
              getComputedStyle(el.closest("nav")!).backgroundColor,
            );
          return (
            (Math.max(text, surface) + 0.05) / (Math.min(text, surface) + 0.05)
          );
        }),
      )
      .toBeGreaterThanOrEqual(4.5);
  }
  await page.screenshot({
    path: resolve(output, name + "-dark.png"),
    fullPage: false,
  });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: resolve(output, name + "-mobile.png"),
    fullPage: !(await page.getByRole("dialog").count()),
  });
  await page.setViewportSize({ width: 512, height: 768 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) {
    const bounds = await dialog.boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(512);
    expect(bounds!.height).toBeLessThanOrEqual(756);
  }
  await page.setViewportSize({ width: 1024, height: 768 });
}
test("Phase8E success matches the reference and retains one fresh booking", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await auth(page);
  let creates = 0;
  await page.route("**/api/v1/posts/98001", (r) =>
    r.fulfill({ json: { post } }),
  );
  await page.route("**/api/v1/sellers/900/reviews*", (r) =>
    r.fulfill({ json: { items: [], total: 0, average: null } }),
  );
  await page.route("**/api/v1/posts/98001/claims", (r) => {
    creates++;
    return r.fulfill({
      status: 201,
      json: { claim: claim(), replayed: false },
    });
  });
  await page.goto("/food/98001");
  await page.getByRole("button", { name: "Reserve food", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm reservation", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Reservation confirmed" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("1 portion · Free");
  await expect(
    dialog.getByRole("link", { name: "View pickup ticket", exact: true }),
  ).toHaveAttribute("href", "/ticket/88001");
  await expect(
    dialog.getByRole("link", { name: "Go to My Reservations", exact: true }),
  ).toHaveAttribute("href", "/orders");
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  await expect(dialog.locator("svg[role=img]")).toHaveCount(0);
  await capture(page, "success");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(creates).toBe(1);
});
test("Phase8E active cards keep credentials private until owner opens the shared ticket popup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await auth(page);
  let detailReads = 0;
  await page.route("**/api/v1/consumer/claims?*", (r) =>
    r.fulfill({ json: { items: [claim()], total: 1, page: 1, limit: 20 } }),
  );
  await page.route("**/api/v1/consumer/claims/88001", (r) => {
    detailReads++;
    return r.fulfill({ json: { claim: claim() } });
  });
  await page.goto("/orders");
  await expect(
    page.getByRole("heading", { name: "food-01", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Active Reservations (1)", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  expect(detailReads).toBe(0);
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  await expect(page.locator(".reservation-card-list")).not.toContainText(
    "804217",
  );
  await capture(page, "active");
  const opener = page.getByRole("button", { name: "View ticket", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", {
    name: "Pickup Ticket",
    exact: true,
  });
  await expect(dialog.getByLabel("Pickup code", { exact: true })).toHaveText(
    "804217",
  );
  await expect(dialog.locator(".ticket-code svg")).toHaveCount(1);
  await expect(
    dialog.getByRole("link", { name: "Open full Pickup Ticket" }),
  ).toHaveAttribute("href", "/ticket/88001");
  await dialog.getByText("Original food information", { exact: true }).click();
  await capture(page, "ticket");
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    const refresh = dialog.getByRole("button", {
      name: "Refresh status",
      exact: true,
    });
    await refresh.focus();
    await refresh.scrollIntoViewIfNeeded();
    const box = await refresh.boundingBox(),
      modal = await dialog.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(modal!.y);
    expect(box!.y + box!.height).toBeLessThanOrEqual(modal!.y + modal!.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});
test("Phase8E history uses immutable snapshots and terminal tickets never show usable credentials", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await auth(page);
  const collected = claim("88001", "collected"),
    moderated = {
      ...claim("88002", "cancelled_by_provider"),
      moderation_cancelled: true,
      snapshot: {
        ...claim().snapshot,
        title: "food-02",
        images: [
          { id: "2", url: "/food/rice.jpg", thumbnail_url: "/food/rice.jpg" },
        ],
      },
    };
  await page.route("**/api/v1/consumer/claims?*", (r) =>
    r.fulfill({
      json: { items: [collected, moderated], total: 2, page: 1, limit: 20 },
    }),
  );
  await page.route("**/api/v1/consumer/claims/88002", (r) =>
    r.fulfill({ json: { claim: moderated } }),
  );
  await page.goto("/history");
  await expect(
    page.getByRole("link", { name: "Reservation History", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".reservation-history-card")).toHaveCount(2);
  await expect(page.locator(".reservation-history-card").last()).toContainText(
    "Cancelled by LastBite moderation",
  );
  await capture(page, "history");
  await page
    .locator(".reservation-history-card")
    .last()
    .getByRole("button", { name: "View details", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Pickup Ticket",
    exact: true,
  });
  await expect(dialog).toContainText("Pickup credentials are unavailable");
  await expect(dialog.getByLabel("Pickup code", { exact: true })).toHaveCount(
    0,
  );
  await expect(dialog.locator(".ticket-code svg")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Cancel reservation", exact: true }),
  ).toHaveCount(0);
});
test("Phase8E direct ticket uses current cross-date pickup, original amounts and confirmed cancellation", async ({
  page,
}) => {
  await auth(page);
  let current = {
    ...claim(),
    quantity: 2,
    total_price: "40.20",
    snapshot: {
      ...claim().snapshot,
      post_type: "sell",
      unit_price: "20.10",
      total_price: "40.20",
    },
    pickup_end: "2027-01-02T14:30:00Z",
  };
  let cancels = 0;
  await page.route("**/api/v1/consumer/claims/88001", (r) =>
    r.fulfill({ json: { claim: current } }),
  );
  await page.route("**/api/v1/consumer/claims/88001/cancel", (r) => {
    cancels++;
    current = { ...current, status: "cancelled" };
    return r.fulfill({ json: { claim: current } });
  });
  await page.goto("/ticket/88001");
  await expect(page.locator(".ticket-food")).toContainText("BDT 40.20");
  await expect(page.locator(".ticket-details")).toContainText("Jan 2, 2027");
  await page.getByText("Original food information", { exact: true }).click();
  await expect(page.locator(".reservation-original-info")).toContainText(
    "Wheat, Milk",
  );
  await expect(page.locator(".reservation-original-info")).not.toContainText(
    "Jan 2, 2027",
  );
  page.once("dialog", (d) => d.dismiss());
  await page
    .getByRole("button", { name: "Cancel reservation", exact: true })
    .click();
  expect(cancels).toBe(0);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Cancel reservation", exact: true })
    .click();
  await expect(page.locator(".ticket-top .status")).toHaveText(
    "Cancelled by Consumer",
  );
  expect(cancels).toBe(1);
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Cancel reservation", exact: true }),
  ).toHaveCount(0);
});
test("Phase8E locked and expired credentials fail closed without changing verification state", async ({
  page,
}) => {
  await auth(page);
  let current = {
    ...claim(),
    verification_locked_until: new Date(Date.now() + 600000).toISOString(),
  };
  let writes = 0;
  await page.route("**/api/v1/consumer/claims/88001", (r) => {
    if (r.request().method() !== "GET") writes++;
    return r.fulfill({ json: { claim: current } });
  });
  await page.goto("/ticket/88001");
  await expect(page.locator(".ticket-code")).toContainText(
    "temporarily locked",
  );
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  current = {
    ...current,
    verification_locked_until: "2020-01-01T00:00:00Z",
    pickup_end: "2020-01-01T00:00:00Z",
  };
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(page.locator(".ticket-code")).toContainText("unavailable");
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Cancel reservation", exact: true }),
  ).toHaveCount(0);
  expect(writes).toBe(0);
});
test("Phase8E history pagination and loading, empty, failure states remain actionable", async ({
  page,
}) => {
  await auth(page);
  let mode = "populated";
  let releaseLoading: (() => void) | undefined;
  const loadingGate = new Promise<void>((resolve) => { releaseLoading = resolve; });
  const requests: number[] = [];
  await page.route("**/api/v1/consumer/claims?*", async (r) => {
    const n = Number(new URL(r.request().url()).searchParams.get("page"));
    requests.push(n);
    if (mode === "loading")
      await loadingGate;
    if (mode === "error")
      return r.fulfill({
        status: 503,
        json: {
          error: {
            code: "TEMPORARY_FAILURE",
            message: "Reservations temporarily unavailable",
          },
        },
      });
    return r.fulfill({
      json: {
        items: mode === "empty" ? [] : [claim("88003", "no_show")],
        total: mode === "empty" ? 0 : 21,
        page: n,
        limit: 20,
      },
    });
  });
  await page.goto("/history");
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await expect.poll(() => requests.includes(2)).toBe(true);
  mode = "empty";
  await page
    .getByRole("button", { name: "Refresh reservations", exact: true })
    .click();
  await expect(
    page.getByText("No reservations here", { exact: true }),
  ).toBeVisible();
  mode = "error";
  await page
    .getByRole("button", { name: "Refresh reservations", exact: true })
    .click();
  await expect(
    page.locator(".consumer-reservations [role=alert]"),
  ).toContainText("Reservations temporarily unavailable");
  mode = "loading";
  await page.goto("/orders");
  await expect(
    page.getByText("Loading reservations…", { exact: true }),
  ).toBeVisible();
  releaseLoading?.();
  await expect(page.locator(".reservation-active-card")).toHaveCount(1);
});

test("Phase8E supports three active cards without prefetching credentials and handles denied private tickets", async ({
  page,
}) => {
  await auth(page);
  let detailReads = 0;
  const items = [claim("88001"), claim("88002"), claim("88003")];
  await page.route("**/api/v1/consumer/claims?*", (r) =>
    r.fulfill({ json: { items, total: 3, page: 1, limit: 20 } }),
  );
  await page.route("**/api/v1/consumer/claims/88002", (r) => {
    detailReads++;
    return r.fulfill({
      status: 403,
      json: { error: { code: "FORBIDDEN", message: "Ticket access denied" } },
    });
  });
  await page.goto("/orders");
  await expect(page.locator(".reservation-active-card")).toHaveCount(3);
  await expect(
    page.getByRole("link", { name: "Active Reservations (3)", exact: true }),
  ).toBeVisible();
  expect(detailReads).toBe(0);
  await page
    .locator(".reservation-active-card")
    .nth(1)
    .getByRole("button", { name: "View ticket", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Pickup Ticket",
    exact: true,
  });
  await expect(dialog).toContainText("Ticket unavailable");
  await expect(dialog.getByLabel("Pickup code", { exact: true })).toHaveCount(
    0,
  );
  await expect(dialog.locator(".ticket-code svg")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".reservation-active-card")).toHaveCount(3);
});
test("Phase8E every existing terminal status hides credentials and cancellation", async ({
  page,
}) => {
  await auth(page);
  let current = claim("88001", "collected");
  await page.route("**/api/v1/consumer/claims/88001", (r) =>
    r.fulfill({ json: { claim: current } }),
  );
  await page.route("**/api/v1/consumer/claims/88001/review", (r) =>
    r.fulfill({ json: { eligible: false, review: null } }),
  );
  for (const status of [
    "collected",
    "cancelled",
    "cancelled_by_provider",
    "cancelled_due_to_edit",
    "no_show",
    "expired",
  ]) {
    current = claim("88001", status);
    await page.goto("/ticket/88001");
    await expect(page.locator(".ticket-top .status")).toHaveAttribute(
      "data-status",
      status,
    );
    await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(
      0,
    );
    await expect(page.locator(".ticket-code svg")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Cancel reservation", exact: true }),
    ).toHaveCount(0);
  }
});
