import { test, expect } from "@playwright/test";
test("home hydrates cleanly with saved theme and preferences", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/api/v1/posts*", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, limit: 20 } }),
  );
  await page.addInitScript(() =>
    localStorage.setItem(
      "lastbite-demo-v1",
      JSON.stringify({
        theme: "dark",
        saved: ["old-post"],
        foods: [{ id: "old-post" }],
      }),
    ),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Discover food", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No food currently available" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "No food currently available" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(
    errors.filter((e) =>
      /hydration|hydrating|script tag|server rendered HTML/i.test(e),
    ),
  ).toEqual([]);
});
