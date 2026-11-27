import { test, expect } from "@playwright/test";
test("public browse uses the API, supports filtering, saved food and mobile layout", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Discover food", exact: true }),
  ).toBeVisible();
  const response = await page.request.get("/api/v1/posts?limit=20");
  expect(response.ok()).toBe(true);
  const data = await response.json();
  await expect(page.locator(".food-card")).toHaveCount(data.items.length);
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Offer type", exact: true })
    .selectOption("free");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  const free = await (
    await page.request.get("/api/v1/posts?limit=20&post_type=free")
  ).json();
  await expect(page.locator(".food-card")).toHaveCount(free.items.length);
  await page
    .getByRole("button", { name: "Clear all filters", exact: true })
    .click();
  await expect(page.locator(".food-card")).toHaveCount(data.items.length);
  if (data.items.length) {
    const title = data.items[0].title;
    await page.getByLabel("Search food or shops").fill(title);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.locator(".food-card")).not.toHaveCount(0);
    await page
      .getByRole("button", { name: "Save " + title, exact: true })
      .click();
    await page.getByLabel("Clear search").click();
    await page.goto("/saved");
    await expect(page.locator(".food-card")).toHaveCount(1);
  } else {
    await expect(
      page.getByRole("heading", { name: "No food currently available" }),
    ).toBeVisible();
  }
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
  expect(await page.locator("body").innerText()).not.toMatch(
    /[\u0980-\u09e2\u09e6-\u09ef]/,
  );
});

test("public pickup information reflects the implemented reservation flow", async ({
  page,
}) => {
  await page.goto("/terms");
  await expect(
    page.getByRole("heading", { name: "About LastBite", exact: true }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText(
    "Reserve food online and collect it from the shop during the pickup window.",
  );
  await expect(page.locator("main")).not.toContainText(
    "Reservations and pickup collection are planned for a later phase",
  );
  await expect(page.locator("main")).toContainText(
    "Pay at pickup; no online payment is collected.",
  );
});
