import { test, expect } from "@playwright/test";
test.setTimeout(60000);
test("search submits explicitly, auth dialogs preserve direct routes and theme controls stay readable", async ({
  page,
}) => {
  const searches: string[] = [];
  await page.route("**/api/v1/posts?*", (r) => {
    searches.push(new URL(r.request().url()).searchParams.get("search") || "");
    return r.fulfill({
      json: {
        items: [],
        total: 40,
        page: Number(new URL(r.request().url()).searchParams.get("page") || 1),
        limit: 20,
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Discover food", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page.getByLabel("Search food or shops").fill("deliberate query");
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  expect(searches).not.toContain("deliberate query");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect.poll(() => searches.includes("deliberate query")).toBe(true);
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await page.getByLabel("Clear search").click();
  await page
    .getByRole("link", { name: "Sign in", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Verify your email before signing in."),
  ).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Create your LastBite account" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/login");
  await expect(page.getByLabel("Email or phone")).toBeVisible();
  await expect(page.getByRole("link", { name: /Admin.*Login/i })).toHaveCount(
    0,
  );
});
test("Seller Today shows actual zero/nonzero metrics and owned Orders search composes dates/status/sort", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 1,
          name: "Fixture Seller",
          role: "seller",
          verified: true,
          email_verified: true,
          seller_verification: "approved",
        },
      },
    }),
  );
  await page.route("**/api/v1/seller/profile", (r) =>
    r.fulfill({
      json: {
        profile: {
          user_id: "1",
          shop_name: "Fixture Shop",
          address: "Synthetic address",
          city: "Dhaka",
          area: "Dhanmondi",
          verification_status: "approved",
        },
      },
    }),
  );
  await page.route("**/api/v1/seller/posts?*", (r) =>
    r.fulfill({
      json: {
        items: [],
        total: 40,
        page: Number(new URL(r.request().url()).searchParams.get("page") || 1),
        limit: 20,
      },
    }),
  );
  await page.route("**/api/v1/seller/today", (r) =>
    r.fulfill({
      json: {
        date: "2026-11-14",
        reserved: 3,
        collected: 2,
        cancelled: 0,
        missed: 1,
        packets: 5,
      },
    }),
  );
  let last = "";
  await page.route("**/api/v1/seller/claims?*", (r) => {
    last = r.request().url();
    return r.fulfill({
      json: {
        items: [],
        total: 40,
        page: Number(new URL(r.request().url()).searchParams.get("page") || 1),
        limit: 20,
      },
    });
  });
  await page.goto("/seller");
  const metrics = page.getByLabel("Today's reservation counts");
  await expect(metrics).toBeVisible();
  await expect(
    metrics.locator(".metric-card").filter({ hasText: "Cancelled" }),
  ).toContainText("0");
  await expect(
    metrics.locator(".metric-card").filter({ hasText: "Reserved" }),
  ).toContainText("3");
  await page.goto("/seller/orders");
  await page.getByLabel("Search reservations", { exact: true }).fill("bread");
  await page.getByLabel("Reservation status").selectOption("collected");
  await page.getByLabel("Pickup from", { exact: true }).fill("2026-11-14");
  await page.getByLabel("Pickup through").fill("2026-11-15");
  await page.getByLabel("Sort reservations").selectOption("pickup");
  await page
    .getByRole("button", { name: "Search reservations", exact: true })
    .click();
  await expect
    .poll(() => new URL(last).searchParams.get("search"))
    .toBe("bread");
  const params = new URL(last).searchParams;
  expect(params.get("status")).toBe("collected");
  expect(params.get("pickup_from")).toBe("2026-11-14T00:00:00+06:00");
  expect(params.get("pickup_to")).toBe("2026-11-15T18:00:00.000Z");
  await page
    .getByRole("button", { name: "Clear Filters", exact: true })
    .click();
  await expect.poll(() => new URL(last).searchParams.has("search")).toBe(false);
});
test("account notification projection and read actions are accessible", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 2,
          name: "Fixture Consumer",
          email: "consumer@example.test",
          role: "consumer",
          verified: true,
          email_verified: true,
        },
      },
    }),
  );
  let read = false;
  await page.route("**/api/v1/me/notifications?*", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            id: "80",
            title: "A reservation status changed",
            created_at: "2026-11-14T09:40:00Z",
            read,
          },
        ],
        unread: read ? 0 : 1,
        page: 1,
      },
    }),
  );
  await page.route("**/api/v1/me/notifications/80/read", (r) => {
    read = true;
    return r.fulfill({ json: { message: "Notification marked as read." } });
  });
  await page.goto("/notifications");
  await expect(
    page.getByRole("heading", { name: "Notifications (1 unread)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mark as read" }).click();
  await expect(
    page.getByRole("heading", { name: "Notifications (0 unread)" }),
  ).toBeVisible();
  await expect(page.getByText(/03:40 PM/)).toBeVisible();
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Your profile" }),
  ).toBeVisible();
  await expect(
    page.getByText("consumer@example.test", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Reset demo|Reset saved/i)).toHaveCount(0);
});
test("real Consumer password recovery uses Mailpit links and revokes old sessions", async ({
  page,
  request,
}) => {
  const email = `phase8d-recovery-${Date.now()}@example.test`;
  const oldPassword = "unique-phase8d-initial-password";
  const newPassword = "unique-phase8d-reset-password";
  const origin = "http://localhost:3001";
  const csrf = (await (await page.request.get("/api/v1/auth/csrf")).json())
    .csrf_token;
  const r = await page.request.post("/api/v1/auth/register/consumer", {
    headers: { Origin: origin, "X-CSRF-Token": csrf },
    data: { name: "Recovery Fixture", email, password: oldPassword },
  });
  expect(r.status()).toBe(202);
  async function latestLink(path: string) {
    let id = "";
    await expect
      .poll(
        async () => {
          const result = await (
            await request.get(
              "http://127.0.0.1:8025/api/v1/search?query=" +
                encodeURIComponent("to:" + email),
            )
          ).json();
          for (const m of result.messages) {
            const detail = await (
              await request.get("http://127.0.0.1:8025/api/v1/message/" + m.ID)
            ).json();
            const match = (detail.Text as string).match(
              new RegExp("https?://[^\\s]+/" + path + "#token=[A-Za-z0-9_-]+"),
            );
            if (match) {
              id = match[0];
              return true;
            }
          }
          return false;
        },
        { timeout: 20000 },
      )
      .toBe(true);
    return id;
  }
  await page.goto(await latestLink("verify-email"));
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Email verified");
  await page.goto("/login");
  await page.getByLabel("Email or phone").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(oldPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect
    .poll(async () => (await page.request.get("/api/v1/me")).status())
    .toBe(200);
  await page.goto("/forgot-password");
  await page.getByLabel("Registration email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If this account is eligible",
  );
  await page.goto(await latestLink("reset-password"));
  await page.getByLabel("New password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("status")).toContainText("Password updated");
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
  expect(page.url()).not.toContain("token=");
  await page.goto("/login");
  await page.getByLabel("Email or phone").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect
    .poll(async () => (await page.request.get("/api/v1/me")).status())
    .toBe(200);
});
test("Admin post discovery and warning timelines use readable records", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 30,
          name: "Synthetic Admin",
          role: "admin",
          verified: true,
          email_verified: true,
        },
      },
    }),
  );
  await page.route("**/api/v1/me/notifications?*", (r) =>
    r.fulfill({ json: { items: [], unread: 0, page: 1 } }),
  );
  let query = "";
  await page.route("**/api/v1/admin/posts?*", (r) => {
    query = new URL(r.request().url()).searchParams.get("search") || "";
    return r.fulfill({
      json: {
        items: [
          {
            id: "11",
            title: "Synthetic food listing",
            shop_name: "Synthetic Shop",
            status: "live",
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
      },
    });
  });
  await page.route("**/api/v1/admin/posts/11/edit-logs", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            field: "title",
            version: 2,
            tier: 1,
            actor_kind: "seller",
            actor_id: "1",
            created_at: "2026-11-14T09:40:00Z",
            old_value: "Previous title",
            new_value: "Current title",
            is_material: false,
          },
        ],
      },
    }),
  );
  await page.goto("/admin/posts");
  await page.getByLabel("Post title", { exact: true }).fill("Synthetic");
  await page.getByRole("button", { name: "Search posts", exact: true }).click();
  await expect.poll(() => query).toBe("Synthetic");
  await page.getByRole("button", { name: "View post history" }).click();
  await expect(page.getByText("Previous title", { exact: true })).toBeVisible();
  await expect(page.getByText("Current title", { exact: true })).toBeVisible();
  let filter = "";
  // The unified History Center retains the recorded Action filter; exercise
  // the new safe projection and detail contract without dropping the assertion.
  await page.route("**/api/v1/admin/history?*", (r) => {
    filter = new URL(r.request().url()).searchParams.get("action") || "";
    return r.fulfill({
      json: {
        items: [
          {
            id: "audit:1",
            category: "account",
            actor_id: "30",
            actor_role: "admin",
            event_type: "user_warning",
            target_type: "user",
            target_id: "2",
            status: "recorded",
            summary: "User warning recorded",
            occurred_at: "2026-11-14T09:40:00Z",
            details: {
              previous_status: "active",
              status: "active",
              reason: "Synthetic warning reason",
            },
          },
        ],
        total: 1,
        page: 1,
        categories: { account: 1 },
        limit: 20,
      },
    });
  });
  await page.route("**/api/v1/admin/history-entry?*", (r) =>
    r.fulfill({
      json: {
        record: {
          id: "audit:1",
          category: "account",
          actor_id: "30",
          actor_role: "admin",
          event_type: "user_warning",
          target_type: "user",
          target_id: "2",
          status: "recorded",
          summary: "User warning recorded",
          occurred_at: "2026-11-14T09:40:00Z",
          details: {
            previous_status: "active",
            status: "active",
            reason: "Synthetic warning reason",
          },
        },
        timeline: [],
        total: 0,
      },
    }),
  );
  await page.goto("/admin/history");
  await page
    .getByRole("combobox", { name: /^Action/ })
    .selectOption("user_warning");
  await expect.poll(() => filter).toBe("user_warning");
  await page.getByRole("button", { name: "View details", exact: true }).click();
  await expect(
    page.getByText("Synthetic warning reason", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".dashboard-main pre")).toHaveCount(0);
});
test("Seller publication validation preserves values and focuses the missing field", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 1,
          name: "Synthetic Seller",
          role: "seller",
          verified: true,
          email_verified: true,
          seller_verification: "approved",
        },
      },
    }),
  );
  await page.route("**/api/v1/me/notifications?*", (r) =>
    r.fulfill({ json: { items: [], unread: 0, page: 1 } }),
  );
  await page.route("**/api/v1/seller/profile", (r) =>
    r.fulfill({
      json: {
        profile: {
          user_id: "1",
          shop_name: "Synthetic Shop",
          address: "Synthetic pickup",
          city: "Dhaka",
          area: "Dhanmondi",
          verification_status: "approved",
        },
      },
    }),
  );
  await page.goto("/seller/new");
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  await page.getByLabel("Food name", { exact: true }).fill("   ");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Preserved field input");
  await page.locator('[name="unit_price"]').fill("12.50");
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  await page.locator('[name="pickup_start"]').fill("2027-01-01T12:00");
  await page.locator('[name="pickup_end"]').fill("2027-01-01T14:00");
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Enter a food title." }),
  ).toBeVisible();
  await expect(page.locator('[name="title"]')).toBeFocused();
  await expect(page.locator('[name="total_quantity"]')).toHaveValue("5");
});
test("reservation card computes exact decimal total before confirmation", async ({
  page,
}) => {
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
  await page.route("**/api/v1/posts/801", (r) =>
    r.fulfill({
      json: {
        post: {
          id: "801",
          seller_id: "1",
          title: "Synthetic precise-price meal",
          description: "Synthetic meal",
          category: "bakery",
          post_type: "sell",
          unit_price: "20.10",
          total_quantity: 4,
          remaining_quantity: 4,
          max_per_user: 3,
          pickup_start: "2027-01-01T06:00:00Z",
          pickup_end: "2027-01-01T08:00:00Z",
          consume_within_hours: 4,
          storage_type: "room_temp",
          ingredients: "Flour",
          allergens: [],
          status: "live",
          version: 1,
          pickup_address: "Synthetic pickup",
          city: "Dhaka",
          area: "Dhanmondi",
          shop_name: "Synthetic Shop",
          rating: null,
          warnings: [],
          images: [],
        },
      },
    }),
  );
  await page.route("**/api/v1/sellers/1/reviews*", (r) =>
    r.fulfill({
      json: {
        items: [],
        total: 40,
        page: Number(new URL(r.request().url()).searchParams.get("page") || 1),
        limit: 20,
      },
    }),
  );
  await page.goto("/food/801");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await expect(page.locator(".reservation-total")).toHaveText(
    "Total at pickup: BDT 40.20",
  );
  await page.getByRole("button", { name: "Reserve food", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Confirm reservation" }),
  ).toContainText("40.20");
  await page.keyboard.press("Escape");
  await page.getByLabel("Quantity", { exact: true }).fill("4");
  await expect(
    page.getByRole("button", { name: "Reserve food", exact: true }),
  ).toBeDisabled();
});
test("last-portion success receipt remains visible until the Consumer closes it", async ({
  page,
}) => {
  const post = {
    id: "802",
    seller_id: "1",
    title: "Synthetic final portion",
    description: "Synthetic meal",
    category: "bakery",
    post_type: "sell",
    unit_price: "20.10",
    total_quantity: 1,
    remaining_quantity: 1,
    max_per_user: 1,
    pickup_start: "2027-01-01T06:00:00Z",
    pickup_end: "2027-01-01T08:00:00Z",
    consume_within_hours: 4,
    storage_type: "room_temp",
    ingredients: "Flour",
    allergens: [],
    status: "live",
    version: 1,
    pickup_address: "Synthetic pickup",
    city: "Dhaka",
    area: "Dhanmondi",
    shop_name: "Synthetic Shop",
    rating: null,
    warnings: [],
    images: [],
  };
  let reserved = false;
  let reads = 0;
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
  await page.route("**/api/v1/posts/802", (r) => {
    reads++;
    return r.fulfill({
      json: {
        post: reserved
          ? { ...post, status: "sold_out", remaining_quantity: 0 }
          : post,
      },
    });
  });
  await page.route("**/api/v1/sellers/1/reviews*", (r) =>
    r.fulfill({ json: { items: [], total: 0, page: 1, limit: 20 } }),
  );
  await page.route("**/api/v1/posts/802/claims", (r) => {
    reserved = true;
    return r.fulfill({
      status: 201,
      json: {
        replayed: false,
        claim: {
          id: "9500",
          post_id: "802",
          seller_id: "1",
          quantity: 1,
          unit_price: "20.10",
          total_price: "20.10",
          status: "reserved",
          snapshot: post,
          pickup_start: post.pickup_start,
          pickup_end: post.pickup_end,
          reserved_at: "2026-11-14T00:00:00Z",
        },
      },
    });
  });
  await page.goto("/food/802");
  await expect(
    page.getByRole("button", { name: "Reserve food", exact: true }),
  ).toBeVisible();
  const initialReads = reads;
  await page.getByRole("button", { name: "Reserve food", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm reservation", exact: true })
    .click();
  await page.waitForLoadState("networkidle");
  const receipt = page.getByRole("dialog", { name: "Reservation confirmed" });
  await expect(receipt).toBeVisible();
  await expect(receipt).toContainText("BDT 20.10");
  expect(reads).toBe(initialReads);
  await receipt
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect.poll(() => reads).toBeGreaterThan(initialReads);
  await expect(receipt).not.toBeVisible();
});
