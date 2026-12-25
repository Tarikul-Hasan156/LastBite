import { test, expect, type Page } from "@playwright/test";
import * as fs from "node:fs";
import { resolve } from "node:path";
const root =
  process.env.LASTBITE_VISUAL_DIR ||
  resolve("test-results/food-details-reference");
fs.mkdirSync(root, { recursive: true });
const fixture = {
  id: "9900035",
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
  consume_by: "2027-01-01T16:06:00Z",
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
    {
      id: "2",
      url: "/food/croissant.jpg",
      thumbnail_url: "/food/croissant.jpg",
    },
  ],
};
async function setup(page: Page, changes: Partial<typeof fixture> = {}) {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      status: 401,
      json: { error: { code: "UNAUTHORIZED", message: "Sign in required" } },
    }),
  );
  await page.route("**/api/v1/posts/9900035", (r) =>
    r.fulfill({ json: { post: { ...fixture, ...changes } } }),
  );
  await page.route("**/api/v1/sellers/900/reviews*", (r) =>
    r.fulfill({ json: { items: [], total: 0, average: null } }),
  );
  await page.goto("/food/9900035");
  await expect(
    page.getByRole("heading", { name: "food-01", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
test("reference layout, gallery, mobile, dark, keyboard and zoom screenshots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await setup(page);
  const gallery = await page.locator(".food-reference-gallery").boundingBox(),
    summary = await page.locator(".food-reference-summary").boundingBox(),
    booking = await page.locator(".food-reference-booking").boundingBox();
  expect(gallery!.x).toBeLessThan(summary!.x);
  expect(summary!.x).toBeLessThan(booking!.x);
  expect(Math.abs(gallery!.y - booking!.y)).toBeLessThan(2);
  await page.screenshot({ path: root + "/desktop.png", fullPage: true });
  await expect(
    page.getByRole("button", { name: "Previous reviews" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Next image", exact: true }).click();
  await expect(page.getByText("Image 2 of 2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View image 1", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Image 1 of 2", { exact: true })).toBeVisible();
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "dark"));
  await page.screenshot({ path: root + "/dark.png", fullPage: true });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: root + "/mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  // Half-width CSS viewport reproduces reflow of a 1024px desktop at 200% zoom.
  await page.setViewportSize({ width: 512, height: 768 });
  await page.screenshot({
    path: root + "/zoom-200-reflow.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("Quantity", { exact: true }).focus();
  await expect(page.getByLabel("Quantity", { exact: true })).toBeFocused();
});
test("cross-date Dhaka range disambiguates apparent backwards clock times", async ({
  page,
}) => {
  await setup(page, {
    pickup_start: "2027-01-01T05:28:00Z",
    pickup_end: "2027-01-02T05:24:00Z",
  });
  const pickup = page.locator(".food-pickup").first();
  await expect(pickup).toContainText("Jan 1, 2027");
  await expect(pickup).toContainText("Jan 2, 2027");
  await expect(pickup).toContainText("11:28 AM");
  await expect(pickup).toContainText("11:24 AM");
});
test("same-day range and invalid interval states remain clear", async ({
  page,
}) => {
  await setup(page);
  const text = await page.locator(".food-pickup").first().innerText();
  expect(text.match(/Jan 1, 2027/g)).toHaveLength(1);
  expect(text).toContain("07:30 PM");
  expect(text).toContain("08:30 PM");
  await setup(page, {
    pickup_start: "2027-01-02T05:28:00Z",
    pickup_end: "2027-01-01T05:24:00Z",
  });
  await expect(page.locator(".food-pickup").first()).toContainText(
    "Pickup time unavailable",
  );
});
