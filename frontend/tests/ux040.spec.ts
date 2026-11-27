import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/ux040-visual";
mkdirSync(out, { recursive: true });
const title =
  "Synthetic bakery assortment with a deliberately long title for owner acceptance and narrow mobile displays";
async function setup(page: Page, role = "consumer") {
  const post = {
    reference: "FOOD-000011",
    id: "11",
    seller_id: "1",
    seller_verified: true,
    title,
    description: "Synthetic test food",
    category: "bakery",
    post_type: "sell",
    unit_price: "75.50" as string | null,
    total_quantity: 8,
    remaining_quantity: 8,
    max_per_user: 2,
    pickup_start: "2026-11-26T11:00:00Z",
    pickup_end: "2026-11-26T14:00:00Z",
    cooked_at: null,
    consume_within_hours: 4,
    consume_by: null,
    storage_type: "room_temp",
    ingredients: "Wheat flour, butter",
    allergens: ["Wheat", "Milk"],
    status: "live",
    version: 3,
    pickup_address: "Synthetic test address",
    city: "Dhaka",
    area: "Mirpur",
    material_edited_at: null,
    shop_name: "Synthetic Shop",
    rating: null,
    review_count: 0,
    images: [
      {
        id: "1",
        post_id: "11",
        url: "/food/bread.jpg",
        thumbnail_url: "/food/bread.jpg",
        mime_type: "image/jpeg",
        width: 900,
        height: 600,
        sort_order: 0,
      },
    ],
    warnings: [],
  };
  const claim = {
    reference: "RES-000123",
    id: "123",
    post_id: "11",
    seller_id: "1",
    quantity: 2,
    unit_price: "75.50",
    total_price: "151.00",
    status: "reserved",
    moderation_cancelled: false,
    snapshot: { ...post, quantity: 2, total_price: "151.00", shop_phone: "" },
    pickup_start: post.pickup_start,
    pickup_end: post.pickup_end,
    reserved_at: "2026-11-22T02:00:00Z",
    pickup_code: "123456",
    qr_value: "lastbite:pickup:v1:synthetic",
    cancel_without_penalty: false,
    material_change_post_version: null,
  };
  const profile = {
    reference: "SHOP-000001",
    user_id: "1",
    shop_name: "Synthetic Shop",
    address: "Synthetic test address",
    city: "Dhaka",
    area: "Mirpur",
    shop_phone: "",
    verification_status: "approved",
  };
  const entry = {
    id: "claim:50",
    reference: "RES-000123",
    category: "reservations",
    occurred_at: "2026-11-22T02:00:00Z",
    event_type: "reserved",
    actor_id: "2",
    actor_role: "consumer",
    target_type: "claim",
    target_id: "123",
    status: "reserved",
    summary: "Reservation #123: reserved",
    details: {
      quantity: 2,
      unit_price: "75.50",
      total_price: "151.00",
      consumer_id: "2",
      seller_id: "1",
    },
  };
  const s = {
    role,
    post,
    claim,
    profile,
    entry,
    creates: 0,
    reports: 0,
    error: false,
    gate: null as Promise<void> | null,
    keys: [] as string[],
    searches: [] as string[],
    auth: true,
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem(
      "lastbite-demo-v1",
      JSON.stringify({ theme: "light" }),
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          (window as unknown as { copied: string }).copied = value;
        },
      },
    });
  });
  await page.route("**/api/v1/**", async (r) => {
    const u = new URL(r.request().url()),
      p = u.pathname.replace("/api/v1", ""),
      m = r.request().method();
    const ok = (json: unknown, status = 200) => r.fulfill({ json, status });
    if (p === "/me")
      return ok({
        user: {
          id: s.role === "seller" ? 1 : s.role === "admin" ? 30 : 2,
          reference:
            s.role === "seller"
              ? "USR-000001"
              : s.role === "admin"
                ? "USR-000030"
                : "USR-000002",
          name:
            s.role === "seller" ? "Seller Personal Name" : "Synthetic Consumer",
          email: "synthetic@example.test",
          role: s.role,
          email_verified: true,
          verified: true,
          seller_verification: "approved",
        },
      });
    if (p === "/auth/csrf") return ok({ csrf_token: "synthetic-only" });
    if (p === "/auth/refresh")
      return ok(
        { error: { code: "UNAUTHENTICATED", message: "Sign in required." } },
        401,
      );
    if (p === "/posts/11/claims" && m === "POST") {
      s.creates++;
      s.keys.push(r.request().headers()["idempotency-key"]);
      if (s.gate) await s.gate;
      if (s.error)
        return ok(
          {
            error: {
              code: "INSUFFICIENT_STOCK",
              message: "Synthetic stock changed.",
            },
          },
          409,
        );
      return ok({ claim: s.claim, replayed: false }, 201);
    }
    if (p === "/reports" && m === "POST") {
      s.reports++;
      return ok({ id: "21", reference: "RPT-000021", status: "open" }, 201);
    }
    if (p === "/posts/11") return ok({ post: s.post });
    if (p.startsWith("/posts/11/reviews") || p.startsWith("/sellers/1/reviews"))
      return ok({ items: [], total: 0, average: null });
    if (p === "/posts")
      return ok({ items: [s.post], total: 1, page: 1, limit: 20 });
    if (p === "/posts/locations")
      return ok({ items: [{ city: "Dhaka", area: "Mirpur" }] });
    if (p === "/me/notifications") return ok({ items: [], unread: 0, page: 1 });
    if (p === "/me/moderation-notices") return ok({ items: [], total: 0 });
    if (p === "/consumer/claims")
      return ok({ items: [s.claim], total: 1, page: 1, limit: 20 });
    if (p === "/consumer/claims/123") return ok({ claim: s.claim });
    if (p.startsWith("/consumer/claims/123/review"))
      return ok({ review: null, can_review: false });
    if (p === "/seller/profile") return ok({ profile: s.profile });
    if (p === "/seller/posts")
      return ok({ items: [s.post], total: 1, page: 1, limit: 10 });
    if (p === "/seller/posts/11") return ok({ post: s.post });
    if (p === "/seller/post-options")
      return ok({
        max_image_bytes: 5242880,
        max_images: 5,
        image_types: ["image/jpeg"],
      });
    if (p === "/seller/claims")
      return ok({ items: [s.claim], total: 1, page: 1, limit: 20 });
    if (p === "/seller/claims/123") return ok({ claim: s.claim });
    if (p === "/sellers/1/shop")
      return ok({
        shop: {
          id: "1",
          reference: "SHOP-000001",
          shop_name: s.profile.shop_name,
          address: s.profile.address,
          city: s.profile.city,
          area: s.profile.area,
          verified: true,
        },
      });
    if (p === "/admin/history") {
      s.searches.push(u.searchParams.get("search") || "");
      return ok({
        items: [s.entry],
        total: 1,
        page: 1,
        limit: 20,
        categories: { reservations: 1 },
      });
    }
    if (p === "/admin/history-entry")
      return ok({ record: s.entry, timeline: [s.entry], total: 1 });
    return ok({ items: [], total: 0 });
  });
  return s;
}
async function openConfirmation(page: Page, quantity = 2) {
  await page.goto("/food/11");
  await page.getByLabel("Quantity", { exact: true }).fill(String(quantity));
  await page.getByRole("button", { name: "Reserve food", exact: true }).click();
  return page.getByRole("dialog", { name: "Confirm reservation", exact: true });
}
test("UX040 Paid modal exact amount, grammar, safety and cancel preserve stock", async ({
  page,
}) => {
  const s = await setup(page);
  s.post.title = "Synthetic Croissant Selection";
  const dialog = await openConfirmation(page);
  await expect(dialog.locator(".rc-total")).toContainText("BDT 151.00");
  await expect(dialog).toContainText("2 portions");
  await expect(dialog.locator(".rc-mode")).toHaveText("Paid");
  await expect(dialog).toContainText("26 Nov 2026");
  await expect(dialog).toContainText("05:00 PM – 08:00 PM");
  await dialog.screenshot({ path: `${out}/modal-paid-dialog.png` });
  await dialog.locator("summary").click();
  await expect(dialog).toContainText("Wheat, Milk");
  await page.screenshot({
    path: `${out}/modal-paid-desktop.png`,
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(s.creates).toBe(0);
  expect(s.post.remaining_quantity).toBe(8);
  await expect(
    page.getByRole("button", { name: "Reserve food", exact: true }),
  ).toBeFocused();
});
test("UX040 Free modal zero payable, one portion, mobile dark and focus", async ({
  page,
}) => {
  const s = await setup(page);
  s.post.post_type = "free";
  s.post.unit_price = null;
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await openConfirmation(page, 1);
  await expect(dialog.locator(".rc-total")).toHaveText(/Total payableBDT 0.00/);
  await expect(dialog).toContainText("1 portion");
  await expect(dialog).not.toContainText("1 portions");
  await expect(dialog.locator(".rc-mode")).toHaveText("Free");
  await expect(dialog).not.toContainText("Pay the reserved amount");
  await page.screenshot({
    path: `${out}/modal-free-mobile.png`,
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("button", { name: /Toggle color theme|Switch to dark/ })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Reserve food", exact: true }).click();
  await page.screenshot({ path: `${out}/modal-free-dark.png`, fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await dialog
    .getByRole("button", { name: "Confirm reservation", exact: true })
    .focus();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
});
test("UX040 Pending guard, safe error and explicit retry create at most one intended reservation", async ({
  page,
}) => {
  const s = await setup(page);
  let release!: () => void;
  s.gate = new Promise<void>((resolve) => (release = resolve));
  s.error = true;
  const dialog = await openConfirmation(page);
  await dialog
    .getByRole("button", { name: "Confirm reservation", exact: true })
    .evaluate((el: HTMLButtonElement) => {
      el.click();
      el.click();
    });
  await expect.poll(() => s.creates).toBe(1);
  await expect(
    dialog.getByRole("button", { name: "Reserving…" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: `${out}/modal-loading.png`, fullPage: true });
  release();
  await expect(dialog.getByRole("alert")).toContainText(
    "Synthetic stock changed",
  );
  await page.screenshot({ path: `${out}/modal-error.png`, fullPage: true });
  s.gate = null;
  s.error = false;
  await dialog
    .getByRole("button", { name: "Confirm reservation", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Reservation confirmed", exact: true }),
  ).toContainText("RES-000123");
  expect(s.creates).toBe(2);
  expect(s.keys[0]).not.toBe(s.keys[1]);
});
test("UX040 Account and Shop references are distinct; copy exact value and accessible fallback", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/profile");
  await page
    .getByRole("button", { name: "Copy Account ID: USR-000002", exact: true })
    .click();
  expect(
    await page.evaluate(() => (window as unknown as { copied: string }).copied),
  ).toBe("USR-000002");
  await expect(
    page.getByRole("status").filter({ hasText: "Account ID copied." }),
  ).toBeVisible();
  s.role = "seller";
  await page.goto("/profile");
  await expect(
    page
      .locator(".am-seller-identity")
      .getByText("Seller Personal Name", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy Account ID: USR-000001" }),
  ).toBeVisible();
  await expect(page.getByText("SHOP-000001", { exact: true })).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await page
    .getByRole("button", { name: "Copy Account ID: USR-000001" })
    .click();
  await expect(page.getByLabel("Select Account ID")).toHaveValue("USR-000001");
  await page.goto("/seller/profile");
  await expect(
    page.getByRole("button", { name: "Copy Shop reference: SHOP-000001" }),
  ).toBeVisible();
});
test("UX040 Same reservation reference in Consumer, Seller and Admin views", async ({
  page,
}) => {
  const s = await setup(page);
  for (const path of ["/orders", "/history", "/ticket/123"]) {
    await page.goto(path);
    await expect(
      page
        .getByRole("button", { name: "Copy Reservation reference: RES-000123" })
        .first(),
    ).toBeVisible();
  }
  s.role = "seller";
  for (const path of ["/seller/orders", "/seller/reservations/123"]) {
    await page.goto(path);
    await expect(
      page
        .getByRole("button", { name: "Copy Reservation reference: RES-000123" })
        .first(),
    ).toBeVisible();
  }
  s.role = "admin";
  await page.goto("/admin/history");
  await page
    .getByRole("textbox", { name: "Search history records" })
    .fill("RES-000123");
  await page
    .getByRole("button", { name: "Search history", exact: true })
    .click();
  await expect.poll(() => s.searches.at(-1)).toBe("RES-000123");
  await expect(
    page.getByRole("button", { name: "Copy Reference: RES-000123" }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "View details", exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "History details" }),
  ).toContainText("RES-000123");
});
test("UX040 Real Food and submitted Report references remain separate from title/identity", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/food/11");
  await expect(
    page.getByRole("button", { name: "Copy Food reference: FOOD-000011" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Report food post" }).click();
  const d = page.getByRole("dialog", { name: "Report food" });
  await d.getByText("Incorrect information", { exact: true }).click();
  await d.getByRole("button", { name: "Submit report", exact: true }).click();
  const confirmation = page.getByRole("dialog", {
    name: "Report confirmation",
  });
  await expect(confirmation).toContainText("RPT-000021");
  await expect(
    confirmation.getByRole("button", {
      name: "Copy Report reference: RPT-000021",
    }),
  ).toBeVisible();
});
test("UX040 baseline comparisons for approved surrounding pages", async ({
  page,
}) => {
  const s = await setup(page);
  for (const [name, path, role] of [
    ["profile-consumer", "/profile", "consumer"],
    ["orders-consumer", "/orders", "consumer"],
    ["history-consumer", "/history", "consumer"],
    ["ticket", "/ticket/123", "consumer"],
    ["food-details", "/food/11", "consumer"],
    ["profile-seller", "/profile", "seller"],
    ["shop-seller", "/seller/profile", "seller"],
    ["post-seller", "/seller/edit/11", "seller"],
    ["orders-seller", "/seller/orders", "seller"],
    ["detail-seller", "/seller/reservations/123", "seller"],
    ["history-admin", "/admin/history", "admin"],
  ]) {
    s.role = role;
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  }
});
