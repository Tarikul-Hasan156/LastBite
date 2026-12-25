import { test, expect, type Page } from "@playwright/test";

function food(id: string, title: string, price: string, end: string) {
  return {
    id,
    seller_id: "900",
    title,
    description: "Synthetic discovery fixture",
    category: "bakery",
    post_type: "sell",
    unit_price: price,
    total_quantity: 4,
    remaining_quantity: 4,
    max_per_user: 2,
    pickup_start: "2027-01-01T03:00:00Z",
    pickup_end: end,
    consume_within_hours: 12,
    storage_type: "room_temp",
    ingredients: "Flour",
    allergens: [],
    status: "live",
    version: 1,
    pickup_address: "Synthetic address",
    city: "Dhaka",
    area: "Dhanmondi",
    material_edited_at: null,
    shop_name: "Synthetic shop",
    rating: null,
    warnings: [],
    images: [
      { id: "1", url: "/food/bread.jpg", thumbnail_url: "/food/bread.jpg" },
    ],
  };
}
async function mockInventory(page: Page, total = 2, firstPrice = "750.00") {
  await page.route("**/api/v1/posts/locations", (route) =>
    route.fulfill({
      json: {
        items: [
          { city: "Dhaka", area: "Dhanmondi" },
          { city: "Dhaka", area: "Lalmatia" },
          { city: "Chattogram", area: "Agrabad" },
        ],
      },
    }),
  );
  await page.route("**/api/v1/posts?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("limit") === "3") {
      await route.fulfill({ json: { items: [], total: 0, page: 1, limit: 3 } });
      return;
    }
    let items = [
      food("901", "Earlier evening pickup", firstPrice, "2027-01-01T15:00:00Z"),
      food("902", "Later next-day pickup", "20.00", "2027-01-02T04:00:00Z"),
    ];
    if (params.has("max_price"))
      items = items.filter(
        (f) => Number(f.unit_price) <= Number(params.get("max_price")),
      );
    await route.fulfill({
      json: { items, total, page: Number(params.get("page") || 1), limit: 20 },
    });
  });
}
test("unfiltered discovery includes valid food above the old implicit price ceiling", async ({
  page,
}) => {
  await mockInventory(page);
  await page.goto("/");
  await expect(
    page.locator(".food-card").filter({ hasText: "Earlier evening pickup" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Maximum price", { exact: true }).fill("100");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page.locator(".food-card")).toHaveCount(1);
  if (!(await page.locator(".pk-filter-panel").isVisible()))
    await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page.locator(".food-card")).toHaveCount(2);
});

test("pickup-soon card preserves the actual Dhaka pickup minutes", async ({
  page,
}) => {
  await page.route("**/api/v1/posts?*", (route) => {
    const soon =
      new URL(route.request().url()).searchParams.get("limit") === "3";
    return route.fulfill({
      json: {
        items: !soon
          ? [
              food(
                "903",
                "Minute-precise pickup",
                "20.00",
                "2027-01-01T15:40:00Z",
              ),
            ]
          : [],
        total: !soon ? 1 : 0,
        page: 1,
        limit: soon ? 3 : 20,
      },
    });
  });
  await page.goto("/");
  await expect(
    page
      .locator(".pk-card .food-name")
      .filter({ hasText: "Minute-precise pickup" }),
  ).toBeVisible();
  await expect(page.locator(".pk-card .pickup-line")).toContainText("09:40 PM");
});
test("pickup sorting preserves backend chronological order across days", async ({
  page,
}) => {
  await mockInventory(page, 2, "300.00");
  await page.goto("/");
  // The live SSR inventory may also contain two cards. Wait for the client fixture,
  // not an incidental server count, before interacting with hydrated controls.
  await expect(page.locator(".food-card .food-name")).toHaveText([
    "Earlier evening pickup",
    "Later next-day pickup",
  ]);
  await expect(page.getByLabel("Sort food")).toHaveValue("recommended");
  const sorted = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/v1/posts" &&
      url.searchParams.get("sort") === "pickup" &&
      url.searchParams.get("limit") === "20" &&
      !url.searchParams.has("ending_within_minutes")
    );
  });
  await page.getByLabel("Sort food").selectOption("pickup");
  await sorted;
  await expect(page.getByLabel("Sort food")).toHaveValue("pickup");
  await expect(page.locator(".food-card .food-name")).toHaveText([
    "Earlier evening pickup",
    "Later next-day pickup",
  ]);
});
test("changing modal filters restarts pagination instead of keeping an obsolete page", async ({
  page,
}) => {
  await mockInventory(page, 21);
  await page.goto("/");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Neighborhood", exact: true })
    .selectOption("Dhanmondi");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
});
