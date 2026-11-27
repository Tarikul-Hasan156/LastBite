import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const out = process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/phase8k-visual";
mkdirSync(out, { recursive: true });
function post(
  id: number,
  title: string,
  city = "Dhaka",
  area = "Mirpur",
  free = false,
) {
  return {
    id: String(id),
    seller_id: "900",
    seller_verified: true,
    title,
    description: "Synthetic surplus food for isolated UI verification.",
    shop_name: "Synthetic Bakery",
    category: "bakery",
    post_type: free ? "free" : "sell",
    unit_price: free ? null : "40.20",
    remaining_quantity: 5,
    total_quantity: 5,
    max_per_user: 2,
    city,
    area,
    pickup_address: "Synthetic pickup address",
    pickup_start: "2027-01-01T10:00:00Z",
    pickup_end: "2027-01-01T15:40:00Z",
    storage_type: "refrigerated",
    consume_within_hours: 4,
    ingredients: "Flour",
    allergens: [],
    status: "live",
    version: 1,
    material_edited_at: null,
    rating: null,
    images: [
      {
        id: String(id),
        url: `/food/${["croissant", "rice", "snack", "roll", "croissant", "pantry"][(id - 1) % 6]}.jpg`,
        thumbnail_url: `/food/${["croissant", "rice", "snack", "roll", "croissant", "pantry"][(id - 1) % 6]}.jpg`,
      },
    ],
    warnings: [],
  };
}
async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = {
    posts: [
      post(1, "Assorted bakery box", "Dhaka", "Mirpur", true),
      post(2, "Chicken meal", "Dhaka", "Rupnagar"),
      post(3, "Cookies", "Dhaka", "Mirpur", true),
      post(4, "Club sandwich", "Chattogram", "Agrabad"),
      post(5, "Fresh pastries", "Chattogram", "Khulshi", true),
      post(6, "Pasta bowl", "Dhaka", "Mirpur"),
    ],
    queries: [] as string[],
    fail: false,
    reviewPage: 1,
    actions: [] as string[],
  };
  await page.route("**/api/v1/**", async (r) => {
    const u = new URL(r.request().url()),
      path = u.pathname.replace("/api/v1", "");
    const ok = (json: unknown) => r.fulfill({ json });
    const error = (status: number, message: string) =>
      r.fulfill({
        status,
        json: {
          error: {
            code: status === 404 ? "NOT_FOUND" : "INVALID_INPUT",
            message,
          },
        },
      });
    if (path === "/me" || path === "/auth/refresh")
      return error(401, "Sign in required.");
    if (path === "/auth/csrf") return ok({ csrf_token: "synthetic-csrf" });
    if (r.request().method() !== "GET") {
      state.actions.push(path);
      return error(403, "No mutation authorized in this fixture.");
    }
    if (path === "/posts/locations")
      return ok({
        items: [
          { city: "Dhaka", area: "Mirpur" },
          { city: "Dhaka", area: "Rupnagar" },
          { city: "Chattogram", area: "Agrabad" },
          { city: "Chattogram", area: "Khulshi" },
        ],
      });
    if (path === "/posts") {
      state.queries.push(u.search);
      if (state.fail)
        return error(503, "Synthetic listing service unavailable.");
      if (u.searchParams.get("storage_type") === "invented")
        return error(400, "Invalid storage filter.");
      let items = state.posts.filter(
        (p) => p.status === "live" && p.remaining_quantity > 0,
      );
      for (const field of [
        "city",
        "area",
        "category",
        "post_type",
        "storage_type",
      ] as const) {
        const v = u.searchParams.get(field);
        if (v) items = items.filter((p) => p[field] === v);
      }
      const q = u.searchParams.get("search")?.toLowerCase();
      if (q)
        items = items.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.shop_name.toLowerCase().includes(q),
        );
      if (u.searchParams.has("consume_within"))
        items = items.filter(
          (p) =>
            p.consume_within_hours <=
            Number(u.searchParams.get("consume_within")),
        );
      if (u.searchParams.has("max_price"))
        items = items.filter(
          (p) =>
            Number(p.unit_price) <= Number(u.searchParams.get("max_price")),
        );
      if (u.searchParams.get("sort") === "price")
        items.sort((a, b) => Number(a.unit_price) - Number(b.unit_price));
      const total = items.length,
        page = Number(u.searchParams.get("page") || 1);
      return ok({
        items: items.slice((page - 1) * 20, page * 20),
        total,
        page,
        limit: 20,
      });
    }
    if (/^\/posts\/\d+$/.test(path)) {
      if (state.fail)
        return error(503, "Synthetic listing service unavailable.");
      const p = state.posts.find((p) => p.id === path.split("/").at(-1));
      return p && p.status !== "hidden"
        ? ok({ post: p })
        : error(404, "Food unavailable.");
    }
    if (path === "/sellers/900/shop")
      return ok({
        shop: {
          id: "900",
          shop_name: "Synthetic Bakery",
          address: "Synthetic business address",
          city: "Dhaka",
          area: "Mirpur",
          verified: true,
        },
      });
    if (path === "/sellers/900/reviews") {
      state.reviewPage = Number(u.searchParams.get("page") || 1);
      return ok({
        items: [
          {
            id: "8",
            rating: 4,
            body: "Synthetic visible public review",
            created_at: "2026-11-19T06:00:00Z",
          },
        ],
        total: 11,
        average: "4.0",
      });
    }
    return ok({ items: [], total: 0, unread: 0 });
  });
  return state;
}
async function capture(page: Page, name: string) {
  await expect(
    page.getByRole("status").filter({ hasText: /Loading|Checking/ }),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const img of await page.locator(".pk-card img").all()) {
    await img.scrollIntoViewIfNeeded();
    await img.evaluate((el) => (el as HTMLImageElement).decode());
  }
  await page.evaluate(() => {
    scrollTo(0, 0);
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
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "light"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(out, name + "-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  for (const size of [
    { width: 320, height: 640 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
    const geometry = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      view: innerWidth,
      offenders: Array.from(document.querySelectorAll("body *"))
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
        .slice(0, 6)
        .map((e) => e.className),
    }));
    expect(
      geometry.width,
      JSON.stringify(geometry.offenders),
    ).toBeLessThanOrEqual(geometry.view);
  }
}
async function ready(page: Page) {
  await expect(page.locator(".pk-card .food-name").first()).toHaveText(
    "Assorted bakery box",
  );
}
test("8K R2 homepage uses real cards explicit search and direct food navigation", async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto("/");
  await ready(page);
  await expect(
    page.getByRole("heading", { name: "Discover food", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".pk-card")).toHaveCount(6);
  await expect(
    page.getByRole("heading", {
      name: /How it works|Our impact|Meals rescued/,
    }),
  ).toHaveCount(0);
  await expect(page.locator(".pk-card-meta strong").nth(1)).toHaveText(
    "৳40.20",
  );
  await capture(page, "R2-homepage");
  const before = state.queries.length;
  await page.getByLabel("Search food or shops").fill("bakery");
  await page.waitForTimeout(150);
  expect(state.queries.length).toBe(before);
  await page.getByLabel("Search food or shops").press("Enter");
  await expect.poll(() => state.queries.at(-1)).toContain("search=bakery");
  await page.getByLabel("Clear search").click();
  await expect(page).not.toHaveURL(/search=/);
  await page
    .getByRole("link", { name: "Assorted bakery box", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/food\/1$/);
});
test("8K R3 composable filters two cities chips refresh and reset", async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto("/");
  await ready(page);
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const panel = page.locator(".pk-filter-panel");
  await panel
    .getByRole("combobox", { name: "City", exact: true })
    .selectOption("Chattogram");
  await panel
    .getByRole("combobox", { name: "Neighborhood", exact: true })
    .selectOption("Agrabad");
  await panel
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("bakery");
  await panel.getByLabel("Storage type").selectOption("refrigerated");
  await panel.getByLabel("Consume within").selectOption("4");
  await panel
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page.locator(".pk-card .food-name")).toHaveText([
    "Club sandwich",
  ]);
  await expect.poll(() => state.queries.at(-1)).toContain("city=Chattogram");
  await capture(page, "R3-filters");
  await page.reload();
  await expect(page.locator(".pk-card .food-name")).toHaveText([
    "Club sandwich",
  ]);
  await page.getByRole("button", { name: "Remove city filter" }).click();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(page.locator(".pk-card")).toHaveCount(6);
  await expect(page).not.toHaveURL(/city=/);
  await page.goBack();
  await expect(page).toHaveURL(/storage_type=refrigerated/);
  await page.goForward();
  await expect(page).not.toHaveURL(/storage_type=/);
});
test("8K public pagination and price/pickup filters are server queries", async ({
  page,
}) => {
  const s = await setup(page);
  s.posts = Array.from({ length: 24 }, (_, i) => post(100 + i, "Food " + i));
  await page.goto("/");
  await expect(page.locator(".pk-card")).toHaveCount(20);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".pk-card")).toHaveCount(4);
  await page.getByLabel("Sort food").selectOption("price");
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const panel = page.locator(".pk-filter-panel");
  await panel.getByLabel("Offer type").selectOption("free");
  await panel.getByRole("button", { name: "Custom", exact: true }).click();
  await panel.getByLabel("Pickup from (Dhaka)").fill("2027-01-01T15:00");
  await panel.getByLabel("Pickup to (Dhaka)").fill("2027-01-01T20:00");
  await panel.getByRole("button", { name: "Apply filters" }).click();
  await expect.poll(() => s.queries.at(-1)).toContain("post_type=free");
  expect(s.queries.at(-1)).toContain(
    "pickup_from=2027-01-01T09%3A00%3A00.000Z",
  );
});
test("8K R4 saved browser persistence safe unavailable cards and unsave", async ({
  page,
}) => {
  const state = await setup(page);
  for (let i = 0; i < 2; i++) {
    state.posts[i].pickup_start = new Date(Date.now() - 900000).toISOString();
    state.posts[i].pickup_end = new Date(
      Date.now() + (45 + i * 35) * 60000,
    ).toISOString();
  }
  await page.addInitScript(() => {
    if (!localStorage.getItem("lastbite-demo-v1"))
      localStorage.setItem(
        "lastbite-demo-v1",
        JSON.stringify({
          saved: ["6", "5", "4", "3", "2", "1"],
          theme: "light",
        }),
      );
  });
  await page.goto("/saved");
  await expect(page.getByText("6 saved items", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No saved food yet", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".pk-card")).toHaveCount(6);
  await capture(page, "R4-saved");
  await page
    .getByRole("button", { name: "Pickup ending soon", exact: true })
    .click();
  await expect(page.locator(".pk-card")).toHaveCount(2);
  await expect(page.locator(".pk-card.pk-ended")).toHaveCount(0);
  await page.getByRole("button", { name: "All saved", exact: true }).click();
  await page.reload();
  await expect(page.getByText("6 saved items", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Unsave Assorted bakery box", exact: true })
    .click();
  await expect(page.getByText("5 saved items", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("5 saved items", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Notify|Quick reserve/ }),
  ).toHaveCount(0);
});
test("8K saved availability changes remain distinct from transport errors", async ({
  page,
}) => {
  const s = await setup(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem("lastbite-demo-v1"))
      localStorage.setItem(
        "lastbite-demo-v1",
        JSON.stringify({ saved: ["1", "2", "3", "99"], theme: "light" }),
      );
  });
  s.posts[1].status = "sold_out";
  s.posts[1].remaining_quantity = 0;
  s.posts[2].status = "closed";
  await page.goto("/saved");
  await expect(page.getByText("Sold out", { exact: true })).toBeVisible();
  await expect(page.getByText("Pickup ended", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Unavailable saved food", exact: true }),
  ).toBeVisible();
  s.fail = true;
  await page.getByLabel("Refresh saved food").click();
  await expect(
    page.getByRole("heading", { name: "Availability could not be checked" }),
  ).toHaveCount(4);
  await expect(
    page.getByRole("heading", { name: "Unavailable saved food" }),
  ).toHaveCount(0);
});
test("8K R5 public Shop legitimate profile listings reviews and legacy URLs", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/shops/seller/900");
  await expect(
    page
      .getByRole("heading", { name: "Synthetic Bakery", exact: true })
      .first(),
  ).toBeVisible();
  await expect(page.locator(".pk-shop .pk-card")).toHaveCount(6);
  await expect(
    page.getByText("4.0 / 5 · 11 reviews", { exact: true }),
  ).toBeVisible();
  await capture(page, "R5-shop");
  await page.getByRole("button", { name: "Next reviews", exact: true }).click();
  await expect.poll(() => s.reviewPage).toBe(2);
  await expect(
    page.getByRole("button", { name: /Follow|Save shop/ }),
  ).toHaveCount(0);
  await expect(page.locator('a[href*="documents"]')).toHaveCount(0);
  await page.goto("/shops/1");
  await expect(page.locator(".pk-shop")).toBeVisible();
});
test("8K R6 empty search is distinct from failure and has working recovery", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/?search=vegan+pastries&city=Dhaka");
  await expect(
    page.getByRole("heading", { name: "No matching food found in this area" }),
  ).toBeVisible();
  await capture(page, "R6-empty");
  await expect(
    page.getByRole("heading", { name: /Recently unavailable/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Browse all food", exact: true })
    .click();
  await expect(page.locator(".pk-card")).toHaveCount(6);
  s.fail = true;
  await page.getByLabel("Search food or shops").fill("bread");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Food listings could not be loaded" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No matching food found in this area" }),
  ).toHaveCount(0);
  s.fail = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No matching food found in this area" }),
  ).toBeVisible();
});
test("8K Explore alias keeps one discovery implementation and verified flags are honest", async ({
  page,
}) => {
  const s = await setup(page);
  s.posts[0].seller_verified = false;
  await page.goto("/explore");
  await ready(page);
  await expect(
    page.locator(".pk-card").first().locator(".verified"),
  ).toHaveCount(0);
  await expect(
    page.locator(".pk-card").nth(1).locator(".verified"),
  ).toHaveCount(1);
  await expect(page.locator(".pk-discovery")).toHaveCount(1);
});
test("8K invalid public query parameters rejected by actual API", async ({
  request,
}) => {
  for (const query of [
    "storage_type=invented",
    "consume_within=65536",
    "consume_within=bad",
    "pickup_from=bad",
  ]) {
    expect((await request.get("/api/v1/posts?" + query)).status()).toBe(400);
  }
});
