import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { FoodPost } from "../src/lib/market";
const out =
  process.env.LASTBITE_VISUAL_DIR || resolve("test-results/phase8g-visual");
mkdirSync(out, { recursive: true });
const base: FoodPost = {
  id: "98001",
  seller_id: "900",
  title: "Chicken Biryani (Surplus)",
  description: "Freshly prepared surplus food. Great taste, avoid food waste.",
  category: "cooked",
  post_type: "sell",
  unit_price: "20.10",
  total_quantity: 5,
  remaining_quantity: 5,
  max_per_user: 1,
  pickup_start: "2026-11-16T09:00:00Z",
  pickup_end: "2026-11-16T11:00:00Z",
  cooked_at: "2026-11-16T07:00:00Z",
  consume_within_hours: 4,
  consume_by: null,
  storage_type: "hot_held",
  ingredients: "Rice, chicken, spices",
  allergens: ["Milk"],
  status: "draft",
  version: 1,
  pickup_address: "Synthetic shop address",
  city: "Dhaka",
  area: "Mirpur-2",
  material_edited_at: null,
  shop_name: "Sample Bakery",
  rating: null,
  images: [
    {
      id: "1",
      post_id: "98001",
      url: "/food/rice.jpg",
      thumbnail_url: "/food/rice.jpg",
      mime_type: "image/jpeg",
      width: 800,
      height: 600,
      sort_order: 0,
    },
  ],
  warnings: [],
};
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-15T06:00:00Z"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = {
    post: structuredClone(base),
    records: null as FoodPost[] | null,
    failUpload: false,
    create: 0,
    saves: 0,
    uploads: 0,
    failSave: "",
    loseSave: false,
    serverFailure: false,
    loseCreate: false,
    failList: false,
    total: 3,
    lastQuery: "",
    payload: {} as Record<string, unknown>,
  };
  await page.route("**/api/v1/**", async (r) => {
    const url = new URL(r.request().url()),
      path = url.pathname.replace("/api/v1", ""),
      method = r.request().method();
    const ok = (json: unknown) => r.fulfill({ json });
    if (path === "/me")
      return ok({
        user: {
          id: 900,
          name: "Synthetic Seller",
          role: "seller",
          email_verified: true,
          verified: true,
          seller_verification: "approved",
        },
      });
    if (path === "/auth/csrf") return ok({ csrf_token: "synthetic-csrf" });
    if (path === "/seller/profile")
      return ok({
        profile: {
          user_id: "900",
          shop_name: "Sample Bakery",
          address: base.pickup_address,
          city: "Dhaka",
          area: "Mirpur-2",
          shop_phone: "",
          verification_status: "approved",
        },
      });
    if (path === "/seller/post-options")
      return ok({
        max_image_bytes: 5 * 1048576,
        max_images: 5,
        image_types: ["image/jpeg", "image/png", "image/webp"],
      });
    if (path === "/seller/posts" && method === "GET") {
      state.lastQuery = url.search;
      if (state.failList)
        return r.fulfill({
          status: 503,
          json: {
            error: { code: "UNAVAILABLE", message: "Posts unavailable" },
          },
        });
      let items = state.records || [
        { ...base, status: "live" },
        {
          ...base,
          id: "98002",
          title: "Assorted Croissants",
          category: "bakery",
          post_type: "free",
          unit_price: null,
        },
        {
          ...base,
          id: "98003",
          title: "Chocolate Chip Cookies",
          status: "hidden",
        },
      ];
      if (url.searchParams.get("status"))
        items = items.filter(
          (i) => i.status === url.searchParams.get("status"),
        );
      if (url.searchParams.get("search"))
        items = items.filter((i) =>
          i.title
            .toLowerCase()
            .includes(url.searchParams.get("search")!.toLowerCase()),
        );
      return ok({
        items,
        total: state.total === 3 ? items.length : state.total,
        page: Number(url.searchParams.get("page")),
        limit: 10,
      });
    }
    if (path === "/seller/posts" && method === "POST") {
      state.create++;
      state.payload = r.request().postDataJSON();
      if (state.loseCreate) return r.abort();
      state.post = {
        ...state.post,
        ...state.payload,
        status: "draft",
        images: [],
        id: "98001",
      } as FoodPost;
      return ok({ post: state.post });
    }
    if (path === "/seller/posts/98001" && method === "PUT") {
      state.saves++;
      state.payload = r.request().postDataJSON();
      if (state.failSave)
        return r.fulfill({
          status: 409,
          json: {
            error: {
              code: state.failSave,
              message:
                state.failSave === "VERSION_CONFLICT"
                  ? "This post has changed. Reload before editing."
                  : "This pickup time cannot be moved earlier because customers have already reserved this food.",
            },
          },
        });
      const order = state.payload.image_order as number[];
      state.post = {
        ...state.post,
        ...state.payload,
        images: order?.length
          ? order.map((id) =>
              state.post.images.find((i) => i.id === String(id))!,
            )
          : state.post.images,
        version: state.post.version + 1,
      } as FoodPost;
      if (state.loseSave) {
        state.loseSave = false;
        if (state.serverFailure)
          return r.fulfill({
            status: 503,
            json: {
              error: {
                code: "MARKET_UNAVAILABLE",
                message: "Unable to return the saved post.",
              },
            },
          });
        return r.abort();
      }
      return ok({ post: state.post });
    }
    if (path === "/seller/posts/98001/images" && method === "POST") {
      state.uploads++;
      if (state.failUpload)
        return r.fulfill({
          status: 400,
          json: {
            error: {
              code: "INVALID_IMAGE",
              message:
                "Use a valid JPEG, PNG or WebP within the configured size and pixel limits",
            },
          },
        });
      state.post.images.push({
        ...base.images[0],
        id: String(state.post.images.length + 1),
      });
      state.post.version++;
      return ok({ post: state.post });
    }
    if (path.startsWith("/seller/posts/98001/images/") && method === "DELETE") {
      state.post.images = state.post.images.filter(
        (i) => i.id !== path.split("/").pop(),
      );
      state.post.version++;
      return ok({ post: state.post });
    }
    if (path === "/seller/posts/98001" && method === "GET")
      return ok({ post: state.post });
    if (path.endsWith("/cancel")) {
      state.post.status = "cancelled";
      return ok({ post: state.post });
    }
    if (path === "/me/notifications") return ok({ items: [], unread: 0 });
    if (path === "/posts/locations") return ok({ items: [] });
    if (path === "/posts")
      return ok({ items: [], total: 0, page: 1, limit: 20 });
    return ok({ items: [], total: 0 });
  });
  return state;
}
async function shot(page: Page, name: string) {
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 6500 });
  await page.setViewportSize({ width: 1228, height: 768 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: resolve(out, name + "-desktop.png"),
    fullPage: true,
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({
    path: resolve(out, name + "-dark.png"),
    fullPage: true,
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(out, name + "-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1228, height: 768 });
}
test("A owned server filters search pagination and preview", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/posts");
  await expect(page.locator(".sg-post-card")).toHaveCount(3);
  await shot(page, "A-my-posts");
  await expect(
    page
      .locator(".sg-post-card")
      .getByText(/\bviews\b|\bsaves\b|\bearnings\b/i),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Hidden", exact: true }).click();
  await expect(page.locator(".sg-post-card")).toHaveCount(1);
  expect(s.lastQuery).toContain("status=hidden");
  await expect(page.getByRole("link", { name: "View live post" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "All", exact: true }).click();
  s.total = 21;
  await page.getByLabel("Sort food posts").selectOption("pickup");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect.poll(() => s.lastQuery).toContain("page=2");
  await page.getByLabel("Search food posts").fill("Croissant");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect.poll(() => s.lastQuery).toContain("page=1");
  expect(s.lastQuery).toContain("search=Croissant");
});
test("B C D E F connected draft editor screenshots and authoritative publication", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/edit/98001");
  await expect(page.getByAltText("Food photo 1")).toBeVisible();
  await shot(page, "B-photos");
  await page
    .getByRole("button", { name: "Continue to Basics", exact: true })
    .click();
  await shot(page, "C-basics");
  await page
    .getByLabel("Food name", { exact: true })
    .fill("Fresh Chicken Biryani");
  await page
    .getByRole("button", { name: "Continue to Food Information", exact: true })
    .click();
  await shot(page, "D-food-information");
  await page
    .getByRole("button", { name: "Continue to Pickup & Review", exact: true })
    .click();
  await shot(page, "E-pickup-review");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .getByRole("button", { name: "Continue to Pickup & Review", exact: true })
    .click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect.poll(() => s.saves).toBe(1);
  expect(s.create).toBe(0);
  expect(s.payload.unit_price).toBe("20.10");
  await page.reload();
  await page.getByRole("button", { name: /^2 Basics$/ }).click();
  await expect(page.getByLabel("Food name", { exact: true })).toHaveValue(
    "Fresh Chicken Biryani",
  );
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page
    .getByRole("button", { name: "Publish post", exact: true })
    .dblclick();
  await expect(
    page.getByRole("heading", { name: "Your post is live", exact: true }),
  ).toBeVisible();
  expect(s.saves).toBe(2);
  await shot(page, "F-published");
  await expect(
    page.getByRole("link", { name: "View live post", exact: true }),
  ).toHaveAttribute("href", "/food/98001");
  s.post.status = "hidden";
  await page.clock.runFor(15001);
  await expect(
    page.getByRole("heading", { name: "Your post status" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View live post", exact: true }),
  ).toHaveCount(0);
});
test("draft creation once uploads cover order and removal persist", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/new");
  const input = page.getByLabel("Food photo", { exact: true });
  await expect(input).toBeEnabled();
  await input.setInputFiles("public/food/bread.jpg");
  await expect(page.getByAltText("Food photo 1")).toBeVisible();
  await input.setInputFiles("public/food/rice.jpg");
  await expect(page.getByAltText("Food photo 2")).toBeVisible();
  expect(s.create).toBe(1);
  await page.getByLabel("Move image 2 earlier").click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect.poll(() => s.saves).toBe(1);
  expect(s.payload.image_order).toEqual([2, 1]);
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Remove image 2", { exact: true }).click();
  await expect(page.getByAltText("Food photo 2")).toHaveCount(0);
  await page.reload();
  await expect(page.getByAltText("Food photo 1")).toBeVisible();
  expect(s.create).toBe(1);
});
test("upload configured limits invalid format and no unnecessary draft", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/new");
  const input = page.getByLabel("Food photo", { exact: true });
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "JPEG, PNG or WebP",
  );
  expect(s.create).toBe(0);
  await input.setInputFiles({
    name: "huge.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(5 * 1048576 + 1),
  });
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "size limit",
  );
  expect(s.uploads).toBe(0);
});
test("publication validation preserves fields free price and cross-date preview", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^2 Basics$/ }).click();
  await page.getByLabel("Share for free", { exact: true }).check();
  await expect(
    page.getByLabel("Unit price (BDT)", { exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Food name", { exact: true }).fill("   ");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(page.getByLabel("Food name", { exact: true })).toBeFocused();
  expect(s.saves).toBe(0);
  await page.getByLabel("Food name", { exact: true }).fill("Free food");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByLabel("Pickup starts (Dhaka)").fill("2026-11-16T23:30");
  await page.getByLabel("Pickup ends (Dhaka)").fill("2026-11-17T00:30");
  await expect(page.locator(".sg-pickup-summary")).toContainText(
    "Nov 17, 2026",
  );
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your post is live" }),
  ).toBeVisible();
  expect(s.payload.unit_price).toBe(null);
  expect(s.payload.pickup_start).toBe("2026-11-16T17:30:00.000Z");
});
test("conflicts and earlier pickup rejection preserve entered values", async ({
  page,
}) => {
  const s = await setup(page);
  s.failSave = "PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN";
  s.post.status = "live";
  page.on("dialog", (d) => d.accept());
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByLabel("Pickup starts (Dhaka)").fill("2026-11-16T14:00");
  await page
    .locator(".editor-actions")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "cannot be moved earlier",
  );
  await expect(page.getByLabel("Pickup starts (Dhaka)")).toHaveValue(
    "2026-11-16T14:00",
  );
  s.failSave = "VERSION_CONFLICT";
  await page
    .locator(".editor-actions")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.locator(".editor [role=alert]")).toContainText("Reload");
  expect(s.payload.version).toBe(1);
});
test("ambiguous publish reconciles existing identity; unknown create cannot duplicate", async ({
  page,
}) => {
  const s = await setup(page);
  s.loseSave = true;
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your post is live" }),
  ).toBeVisible();
  expect(s.saves).toBe(1);
  expect(s.create).toBe(0);
  await page.goto("/seller/new");
  s.loseCreate = true;
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "Check My Posts",
  );
  await expect(
    page.getByRole("button", { name: "Save draft", exact: true }),
  ).toBeDisabled();
  expect(s.create).toBe(1);
});
test("responsive keyboard reflow dark mode and no unrelated UI replacement", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/seller/edit/98001");
  for (const [width, height] of [
    [320, 568],
    [576, 768],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    for (const label of [
      /^1 Photos$/,
      /^2 Basics$/,
      /^3 Food information$/,
      /^4 Pickup/,
    ]) {
      await page.getByRole("button", { name: label }).click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await expect(page.locator(".editor-actions button").last()).toBeVisible();
    }
  }
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "BODY",
  );
  expect(await page.locator("body").innerText()).not.toMatch(
    /[\u0980-\u09e2\u09e6-\u09ef]/,
  );
});

test("all actual statuses, unavailable list and empty state remain honest", async ({
  page,
}) => {
  const s = await setup(page);
  s.records = [
    "live",
    "draft",
    "sold_out",
    "hidden",
    "closed",
    "cancelled",
  ].map((status, i) => ({ ...base, id: String(98100 + i), status }));
  await page.goto("/seller/posts");
  await expect(page.locator(".sg-post-card")).toHaveCount(6);
  for (const [label, status] of [
    ["Sold-out", "sold_out"],
    ["Closed / Expired", "closed"],
    ["Cancelled", "cancelled"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(".sg-post-card")).toHaveCount(1);
    expect(s.lastQuery).toContain("status=" + status);
    await expect(
      page.getByRole("link", { name: "View live post" }),
    ).toHaveCount(0);
  }
  s.failList = true;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Unable to load posts" }),
  ).toBeVisible();
  s.failList = false;
  s.records = [];
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No food posts found" }),
  ).toBeVisible();
});
test("existing exact timestamp precision and inclusive cutoff survive edits", async ({
  page,
}) => {
  const s = await setup(page);
  s.post.status = "live";
  s.post.pickup_start = "2026-11-16T09:00:12.123Z";
  s.post.pickup_end = "2026-11-16T11:00:13.456Z";
  s.post.cooked_at = "2026-11-16T07:00:14.789Z";
  s.post.consume_by = "2026-11-16T13:00:15.234Z";
  page.on("dialog", (d) => d.accept());
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^2 Basics$/ }).click();
  await page.getByLabel("Food name", { exact: true }).fill("Title edit only");
  await page
    .getByRole("button", { name: "Save changes", exact: true })
    .first()
    .click();
  await expect.poll(() => s.saves).toBe(1);
  expect(s.payload.pickup_start).toBe("2026-11-16T09:00:12.123Z");
  expect(s.payload.pickup_end).toBe("2026-11-16T11:00:13.456Z");
  expect(s.payload.cooked_at).toBe("2026-11-16T07:00:14.789Z");
  expect(s.payload.consume_by).toBe("2026-11-16T13:00:15.234Z");
  await page.clock.setFixedTime(new Date("2026-11-16T08:30:12.123Z"));
  await page.clock.runFor(1001);
  await page.getByRole("button", { name: /^1 Photos$/ }).click();
  await expect(page.getByLabel("Food photo", { exact: true })).toBeDisabled();
  await page.getByRole("button", { name: /^3 Food information$/ }).click();
  await expect(page.getByLabel("Ingredients", { exact: true })).toBeDisabled();
});
test("image count server corruption and same-editor duplicate protection", async ({
  page,
}) => {
  const s = await setup(page);
  s.post.images = Array.from({ length: 5 }, (_, i) => ({
    ...base.images[0],
    id: String(i + 1),
  }));
  await page.goto("/seller/edit/98001");
  await expect(page.getByLabel("Food photo", { exact: true })).toBeDisabled();
  s.post.images = [base.images[0]];
  await page.reload();
  s.failUpload = true;
  await page.getByLabel("Food photo", { exact: true }).setInputFiles({
    name: "corrupt.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("invalid-image"),
  });
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "valid JPEG",
  );
  expect(s.post.images.length).toBe(1);
  s.failUpload = false;
  await page
    .getByLabel("Food photo", { exact: true })
    .setInputFiles("public/food/bread.jpg");
  await expect(page.getByAltText("Food photo 2")).toBeVisible();
  await page
    .getByLabel("Food photo", { exact: true })
    .setInputFiles("public/food/bread.jpg");
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "already uploaded",
  );
  expect(s.uploads).toBe(2);
});
test("committed publication followed by HTTP 503 reconciles without replay", async ({
  page,
}) => {
  const s = await setup(page);
  s.loseSave = true;
  s.serverFailure = true;
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your post is live", exact: true }),
  ).toBeVisible();
  expect(s.saves).toBe(1);
  expect(s.create).toBe(0);
});
test("Free permits omitted per-consumer default and oversized Sell price returns to Basics", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^2 Basics$/ }).click();
  await page
    .getByLabel("Unit price (BDT)", { exact: true })
    .fill("999999999.99");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByLabel("Unit price (BDT)", { exact: true }),
  ).toBeFocused();
  expect(s.saves).toBe(0);
  await page.getByLabel("Share for free", { exact: true }).check();
  await page.getByLabel("Maximum per consumer", { exact: true }).fill("");
  await page
    .getByRole("button", { name: "Continue to Food Information", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Food Information", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your post is live", exact: true }),
  ).toBeVisible();
  expect(s.payload.max_per_user).toBe(1);
  expect(s.payload.unit_price).toBe(null);
});
test("missing required photo returns to Photos without creating or publishing", async ({
  page,
}) => {
  const s = await setup(page);
  s.post.images = [];
  await page.goto("/seller/edit/98001");
  await page.getByRole("button", { name: /^4 Pickup/ }).click();
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(page.locator(".editor [role=alert]")).toContainText(
    "Upload at least one food photo",
  );
  await expect(page.getByLabel("Food photo", { exact: true })).toBeFocused();
  expect(s.create).toBe(0);
  expect(s.saves).toBe(0);
});
