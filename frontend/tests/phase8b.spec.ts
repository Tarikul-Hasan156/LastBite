import { test, expect, type Page } from "@playwright/test";
import { safeReturnPath } from "../src/lib/navigation";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";

function ssrFixture() {
  const id = process.env.LASTBITE_E2E_MYSQL_CONTAINER;
  if (!id || !/^\w{64}$/.test(id) || !/^([a-f0-9])+$/.test(id))
    throw Error("Exact isolated container required");
  const project = execFileSync(
    "docker",
    [
      "inspect",
      "--format",
      '{{index .Config.Labels "com.docker.compose.project"}}',
      id,
    ],
    { encoding: "utf8" },
  ).trim();
  if (
    project !== "lastbite-schema-test" &&
    !(process.env.GITHUB_ACTIONS === "true" && process.env.CI === "true")
  )
    throw Error("Unsafe fixture project");
  const tag = Date.now().toString();
  const title = "SSR public fixture " + tag;
  const sql = `INSERT INTO users(name,email,email_normalized,identity_normalized_at,password_hash,role,email_verified_at) VALUES('Synthetic SSR seller','ssr-${Date.now()}@example.test','ssr-${Date.now()}@example.test',UTC_TIMESTAMP(3),'fixture-only','seller',UTC_TIMESTAMP(3));SET @seller=LAST_INSERT_ID();INSERT INTO seller_profiles(user_id,shop_name,address,city,area,verification_status) VALUES(@seller,'SSR fixture shop','Synthetic pickup','Dhaka','Dhanmondi','approved');INSERT INTO posts(seller_id,title,food_category,post_type,total_quantity,remaining_quantity,max_per_user,pickup_start,pickup_end,storage_type,consume_within_hours,pickup_address,city,area,status) VALUES(@seller,'${title}','bakery','free',2,2,1,UTC_TIMESTAMP(3)+INTERVAL 1 HOUR,UTC_TIMESTAMP(3)+INTERVAL 2 HOUR,'room_temp',4,'Synthetic pickup','Dhaka','Dhanmondi','live');SET @post=LAST_INSERT_ID();INSERT INTO post_images(post_id,storage_key,mime_type,size_bytes,width_px,height_px) VALUES(@post,'posts/ssr-fixture.jpg','image/jpeg',100,100,100);SELECT @post;`;
  const correctedSQL = sql
    .replace(/ssr-\d+@example\.test/g, `ssr-${tag}@example.test`)
    .replace("posts/ssr-fixture.jpg", `posts/ssr-${tag}.jpg`);
  const media = join(
    process.env.PUBLIC_MEDIA_ROOT ||
      resolve(process.cwd(), "../../tmp/market-e2e-media"),
    "posts",
  );
  mkdirSync(media, { recursive: true });
  writeFileSync(
    join(media, `ssr-${tag}.jpg`),
    readFileSync("public/food/bread.jpg"),
  );
  const postID = execFileSync(
    "docker",
    [
      "exec",
      "-i",
      id,
      "sh",
      "-c",
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N lastbite_schema_test',
    ],
    { input: correctedSQL, encoding: "utf8" },
  ).trim();
  if (!/^\d+$/.test(postID)) throw Error("Fixture failed");
  return { id: postID, title };
}

async function mockDetail(page: Page, deadline: string | null = null) {
  const post = {
    id: "9900001",
    seller_id: "900",
    title: "Gallery fixture",
    description: "Synthetic gallery",
    category: "bakery",
    post_type: "free",
    unit_price: null,
    total_quantity: 2,
    remaining_quantity: 2,
    max_per_user: 1,
    pickup_start: "2027-01-01T14:00:00Z",
    pickup_end: "2027-01-01T18:00:00Z",
    cooked_at: null,
    consume_within_hours: 4,
    consume_by: deadline,
    storage_type: "room_temp",
    ingredients: "Flour",
    allergens: [],
    status: "live",
    version: 1,
    pickup_address: "Synthetic pickup",
    city: "Dhaka",
    area: "Dhanmondi",
    material_edited_at: null,
    shop_name: "Synthetic gallery shop",
    rating: null,
    warnings: ["Existing handling warning"],
    images: [
      { id: "1", url: "/food/bread.jpg", thumbnail_url: "/food/bread.jpg" },
      { id: "2", url: "/food/pastry.jpg", thumbnail_url: "/food/pastry.jpg" },
    ],
  };
  await page.route("**/api/v1/posts/9900001", (r) =>
    r.fulfill({ json: { post } }),
  );
  await page.route("**/api/v1/sellers/900/reviews*", (r) =>
    r.fulfill({ json: { items: [], total: 0, average: null } }),
  );
}

test("dynamic cities, areas, offers and strict pickup range compose without a hidden ceiling", async ({
  page,
}) => {
  const queries: URLSearchParams[] = [];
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
  await page.route("**/api/v1/posts?*", (route) => {
    const p = new URL(route.request().url()).searchParams;
    if (p.get("limit") === "20") queries.push(p);
    return route.fulfill({
      json: { items: [], total: 0, page: 1, limit: Number(p.get("limit")) },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No food currently available" }),
  ).toBeVisible();
  await page.getByLabel("Search food or shops").fill("bread");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Offer type", exact: true })
    .selectOption("sell");
  await page
    .getByRole("combobox", { name: "City", exact: true })
    .selectOption("Dhaka");
  await page
    .getByRole("combobox", { name: "Neighborhood", exact: true })
    .selectOption("Dhanmondi");
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await page
    .getByLabel("Pickup from (Dhaka)", { exact: true })
    .fill("2027-01-01T23:00");
  await expect(
    page.getByRole("button", { name: "Apply filters", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Pickup to (Dhaka)", { exact: true })
    .fill("2027-01-02T02:00");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect
    .poll(() => queries.at(-1)?.get("pickup_from"))
    .toBe("2027-01-01T17:00:00.000Z");
  expect(queries.at(-1)?.get("pickup_to")).toBe("2027-01-01T20:00:00.000Z");
  expect(queries.at(-1)?.get("post_type")).toBe("sell");
  expect(queries.at(-1)?.has("max_price")).toBe(false);
  await page
    .getByRole("combobox", { name: "City", exact: true })
    .selectOption("Chattogram");
  await expect(
    page.getByRole("combobox", { name: "Neighborhood", exact: true }),
  ).toHaveValue("");
  await expect(
    page
      .getByRole("combobox", { name: "Neighborhood", exact: true })
      .getByRole("option", { name: "Dhanmondi", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Offer type", exact: true })
    .selectOption("free");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect.poll(() => queries.at(-1)?.get("post_type")).toBe("free");
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect.poll(() => queries.at(-1)?.has("pickup_from")).toBe(false);
  expect(queries.at(-1)?.has("city")).toBe(false);
  expect(queries.at(-1)?.has("post_type")).toBe(false);
});
test("safe protected-route redirects and role-aware return paths", async ({
  page,
}) => {
  for (const path of [
    "/orders",
    "/ticket/123",
    "/seller/posts",
    "/admin/reports",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("next")).toBe(path);
    expect(url.pathname).toBe(
      path.startsWith("/admin") ? "/admin/login" : "/login",
    );
  }
  for (const bad of [
    "https://evil.test",
    "//evil.test",
    "/%2f%2fevil.test",
    "/\\evil.test",
    "/login",
    "/register",
    "/admin/login",
    "/%0aevil",
    "/%ZZ",
  ]) {
    expect(safeReturnPath(bad, "consumer", "http://localhost:3001")).toBe("/");
  }
  expect(safeReturnPath("/admin/login", "admin", "http://localhost:3001")).toBe(
    "/admin",
  );
  expect(
    safeReturnPath(
      "/orders?filter=history",
      "consumer",
      "http://localhost:3001",
    ),
  ).toBe("/orders?filter=history");
  expect(
    safeReturnPath("/admin/reports", "consumer", "http://localhost:3001"),
  ).toBe("/");
});
test("public raw HTML contains inventory/detail data but not private cookies or account fields", async ({
  request,
  page,
}) => {
  const post = ssrFixture();
  for (const path of ["/", "/food/" + post.id]) {
    const r = await request.get(path, {
      headers: { Cookie: "__Host-lastbite_access=PRIVATE_SSR_SENTINEL" },
    });
    expect(r.ok()).toBe(true);
    const html = await r.text();
    expect(html).toContain(post.title);
    expect(html).not.toContain("PRIVATE_SSR_SENTINEL");
    expect(html).not.toMatch(
      /password_hash|email_normalized|pickup_code_ciphertext/,
    );
  }
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/food/" + post.id);
  await expect(
    page.getByRole("heading", { name: post.title, exact: true }),
  ).toBeVisible();
  await expect(page.getByTitle("Verified seller")).toBeVisible();
  await expect(page.getByText(/Image 1 of/)).toBeVisible();
  expect(errors.filter((e) => /hydration|hydrating/i.test(e))).toEqual([]);
});
test("gallery controls, keyboard and touch targets keep the established layout", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 844 });
  const button = page.getByRole("button", { name: "Open navigation" });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await button.focus();
  await expect(button).toBeFocused();
  expect(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
  await page.locator("html").evaluate((el) => {
    el.style.fontSize = "200%";
  });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await mockDetail(page);
  await page.goto("/food/9900001");
  await expect(page.getByText("Image 1 of 2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next image", exact: true }).click();
  await expect(page.getByText("Image 2 of 2", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Previous image", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Image 1 of 2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View image 2", exact: true }).click();
  await expect(page.getByText("Image 2 of 2", { exact: true })).toBeVisible();
});

test("declared deadline changes from approaching to passed without inferring an expiry", async ({
  page,
}) => {
  const now = new Date();
  await page.clock.install({ time: now });
  await mockDetail(page, new Date(now.getTime() + 30 * 60000).toISOString());
  await page.goto("/food/9900001");
  await expect(page.getByText(/deadline is within one hour/)).toBeVisible();
  await page.clock.fastForward(30 * 60000 + 1);
  await expect(page.getByText(/deadline has passed/)).toBeVisible();
  await expect(page.getByText(/deadline is within one hour/)).toHaveCount(0);
  await expect(
    page.getByText("Existing handling warning", { exact: true }),
  ).toBeVisible();
});

test("registration validates UTF-8 byte bounds without rejecting a valid Unicode passphrase", async ({
  page,
}) => {
  let length = 0;
  await page.route("**/api/v1/auth/register/consumer", async (route) => {
    const body = route.request().postDataJSON();
    length = new TextEncoder().encode(body.password).length;
    await route.fulfill({
      status: 202,
      json: {
        message:
          "If these details can be registered, a verification email will arrive shortly.",
      },
    });
  });
  await page.goto("/register");
  await page.getByLabel("Full name", { exact: true }).fill("Unicode fixture");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("unicode-fixture@example.test");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.locator(".form-error[role=alert]")).toContainText(
    "12 to 72 bytes",
  );
  expect(length).toBe(0);
  await page.getByLabel("Password", { exact: true }).fill("界".repeat(25));
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.locator(".form-error[role=alert]")).toContainText(
    "12 to 72 bytes",
  );
  expect(length).toBe(0);
  await page.getByLabel("Password", { exact: true }).fill("界".repeat(4));
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email", exact: true }),
  ).toBeVisible();
  expect(length).toBe(12);
});
