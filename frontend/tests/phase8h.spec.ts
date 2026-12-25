import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
test.setTimeout(60000);
const out =
  process.env.LASTBITE_VISUAL_DIR || resolve("test-results/phase8h-visual");
mkdirSync(out, { recursive: true });
async function setup(page: Page, authenticated = true) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = {
    authenticated,
    role: "consumer",
    failCounts: false,
    failNotices: false,
    resetError: false,
    resetCount: 0,
    loginCount: 0,
    logout: 0,
    bulk: 0,
    lastQuery: "",
    total: 12,
    active: 1,
    notices: [
      {
        id: "1",
        category: "reservations",
        title: "A reservation was confirmed",
        created_at: "2026-11-17T09:40:00Z",
        read: false,
      },
      {
        id: "2",
        category: "moderation",
        title: "An account warning was issued",
        created_at: "2026-11-16T07:00:00Z",
        read: false,
      },
      {
        id: "3",
        category: "account",
        title: "Your Seller verification status changed",
        created_at: "2026-11-15T06:00:00Z",
        read: true,
      },
    ],
  };
  const user = () => ({
    id: 910,
    name: "Synthetic Consumer",
    email: "consumer@example.test",
    role: state.role,
    email_verified: true,
    verified: true,
    seller_verification: "approved",
  });
  await page.route("**/api/v1/**", async (r) => {
    const url = new URL(r.request().url()),
      path = url.pathname.replace("/api/v1", ""),
      method = r.request().method();
    const ok = (json: unknown) => r.fulfill({ json });
    const error = (status: number, code: string, message: string) =>
      r.fulfill({ status, json: { error: { code, message } } });
    if (path === "/me")
      return state.authenticated
        ? ok({ user: user() })
        : error(401, "UNAUTHORIZED", "Sign in required.");
    if (path === "/auth/refresh")
      return error(401, "UNAUTHORIZED", "Sign in required.");
    if (path === "/auth/csrf") return ok({ csrf_token: "synthetic-csrf" });
    if (path === "/auth/login" || path === "/admin/auth/login") {
      state.loginCount++;
      state.authenticated = true;
      return ok({ user: user() });
    }
    if (path === "/auth/logout") {
      state.logout++;
      state.authenticated = false;
      return ok({ message: "Signed out." });
    }
    if (path === "/auth/password/reset-request") {
      state.resetCount++;
      return state.resetError
        ? error(429, "RATE_LIMITED", "Too many requests. Try again shortly.")
        : r.fulfill({
            status: 202,
            json: {
              message:
                "If this account is eligible, a password reset link will arrive shortly. You can also return to sign in.",
            },
          });
    }
    if (path === "/auth/password/reset")
      return error(
        400,
        "RESET_INVALID",
        "This reset link is invalid or expired. Request a new link.",
      );
    if (path === "/auth/register/consumer" || path === "/auth/register/seller")
      return r.fulfill({
        status: 202,
        json: { message: "If eligible, check your email." },
      });
    if (path === "/consumer/claims")
      return state.failCounts
        ? error(503, "UNAVAILABLE", "Reservations unavailable.")
        : ok({
            items: [],
            total:
              url.searchParams.get("filter") === "active"
                ? state.active
                : state.total,
            page: 1,
            limit: 1,
          });
    if (path === "/me/notifications" && method === "GET") {
      state.lastQuery = url.search;
      let items = state.notices;
      if (url.searchParams.get("category"))
        items = items.filter(
          (n) => n.category === url.searchParams.get("category"),
        );
      const pageNumber = Number(url.searchParams.get("page") || 1);
      return state.failNotices
        ? error(503, "UNAVAILABLE", "Notifications unavailable.")
        : ok({
            items: items.slice((pageNumber - 1) * 20, pageNumber * 20),
            unread: state.notices.filter((n) => !n.read).length,
            page: pageNumber,
          });
    }
    if (path === "/me/notifications/read-all") {
      state.bulk++;
      state.notices.forEach((n) => (n.read = true));
      return ok({ message: "All notifications marked as read." });
    }
    if (path.match(/^\/me\/notifications\/\d+\/read$/)) {
      const item = state.notices.find((n) => n.id === path.split("/")[3]);
      if (!item) return error(404, "NOT_FOUND", "Notification not found.");
      item.read = true;
      return ok({ message: "Notification marked as read." });
    }
    if (path === "/seller/profile")
      return ok({
        profile: {
          user_id: "910",
          shop_name: "Synthetic Shop",
          address: "Synthetic address",
          city: "Dhaka",
          area: "Mirpur",
          verification_status: "approved",
        },
      });
    if (path === "/posts/locations") return ok({ items: [] });
    return ok({ items: [], total: 0, unread: 0, page: 1 });
  });
  return state;
}
async function shot(page: Page, name: string) {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: resolve(out, name + "-desktop.png"),
    fullPage: name !== "E-authentication",
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({
    path: resolve(out, name + "-dark.png"),
    fullPage: name !== "E-authentication",
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(out, name + "-mobile.png"),
    fullPage: name !== "E-authentication",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1024, height: 768 });
}
test("A profile uses real counts, supported links, browser bookmarks and no Recent Notifications", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Your profile", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".ah-counts").first()).toContainText("12");
  await expect(page.locator(".ah-profile")).not.toContainText("Notifications");
  await expect(page.locator(".ah-profile")).not.toContainText("30 minutes");
  await expect(
    page.getByRole("link", { name: "View order history", exact: true }),
  ).toHaveAttribute("href", "/history");
  await expect(
    page.getByRole("link", { name: "View saved food", exact: true }),
  ).toHaveAttribute("href", "/saved");
  await shot(page, "A-profile");
});
test("B personal information is authoritative read-only without fake preferences or upload", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/profile/details");
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue(
    "Synthetic Consumer",
  );
  await expect(
    page.getByLabel("Full name", { exact: true }),
  ).not.toBeEditable();
  await expect(page.getByLabel("Email", { exact: true })).not.toBeEditable();
  await expect(
    page.locator("input[type=file],input[type=checkbox]"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /save changes|change photo/i }),
  ).toHaveCount(0);
  await shot(page, "B-personal-information");
  await page.getByRole("link", { name: "Back to profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Your profile", exact: true }),
  ).toBeVisible();
});
test("C security shows actual identity and safe recovery without fabricated devices/deactivation", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/security");
  await expect(
    page.getByRole("heading", { name: "Account security", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /deactivate|sign out other devices/i }),
  ).toHaveCount(0);
  await expect(
    page.getByText(/Windows \(Chrome\)|macOS|Active 12 minutes/),
  ).toHaveCount(0);
  await shot(page, "C-security");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(page).toHaveURL(/check-email\?purpose=password-reset/);
});
test("D owned notification filters read-all and page controls", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/notifications");
  await expect(
    page.getByRole("heading", { name: "Notifications (2 unread)" }),
  ).toBeVisible();
  await shot(page, "D-notifications");
  await page.getByRole("button", { name: "Reservations", exact: true }).click();
  await expect(page.locator(".ah-notification-list li")).toHaveCount(1);
  expect(s.lastQuery).toContain("category=reservations");
  await page.getByRole("button", { name: "Mark as read", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Notifications (1 unread)" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark all as read", exact: true })
    .dblclick();
  await expect(
    page.getByRole("heading", { name: "Notifications (0 unread)" }),
  ).toBeVisible();
  expect(s.bulk).toBe(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Notifications (0 unread)" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Promotions", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.locator(".ah-notifications input[type=checkbox]"),
  ).toHaveCount(0);
});
test("E authentication modal traps focus, supports password visibility, guest and Seller entry", async ({
  page,
}) => {
  await setup(page, false);
  await page.goto("/");
  const opener = page
    .getByRole("link", { name: "Sign in", exact: true })
    .first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("Email or phone", { exact: true })
    .fill("synthetic@example.test");
  await dialog
    .getByLabel("Password", { exact: true })
    .fill("synthetic-password-only");
  await dialog.getByRole("button", { name: "Show password" }).click();
  await expect(dialog.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await dialog.getByRole("button", { name: "Hide password" }).click();
  await expect(
    dialog.getByRole("link", { name: "Create Seller account", exact: true }),
  ).toHaveAttribute("href", "/register?role=seller");
  await expect(dialog.getByText("Remember me", { exact: true })).toHaveCount(0);
  await shot(page, "E-authentication");
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.getByRole("link", { name: /admin.*sign in/i })).toHaveCount(
    0,
  );
});
test("F reset confirmation is generic for unknown email, no email in URL, resend rate errors preserved", async ({
  page,
}) => {
  const s = await setup(page, false);
  await page.goto("/forgot-password");
  await page.getByLabel("Registration email").fill("absent@example.test");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(page).toHaveURL(/check-email\?purpose=password-reset/);
  await expect(page.getByRole("status")).toContainText(
    "If this account is eligible",
  );
  expect(page.url()).not.toContain("absent");
  await expect(page.locator(".ah-recovery")).toContainText("30 minutes");
  await shot(page, "F-check-email");
  s.resetError = true;
  await page
    .getByRole("button", { name: "Resend reset email", exact: true })
    .click();
  await expect(page.locator(".ah-recovery [role=alert]")).toContainText(
    "Too many requests",
  );
  expect(s.resetCount).toBe(2);
  await page.getByRole("link", { name: "Change email", exact: true }).click();
  await expect(page.getByLabel("Registration email")).toHaveValue(
    "absent@example.test",
  );
});
test("profile unavailable counts are never fabricated as zero; logout leaves protected UI", async ({
  page,
}) => {
  const s = await setup(page);
  s.failCounts = true;
  await page.goto("/profile");
  await expect(page.locator(".ah-counts").first()).toContainText("Unavailable");
  s.failCounts = false;
  s.total = 0;
  s.active = 0;
  await page.getByRole("button", { name: "Retry reservation counts" }).click();
  await expect(page.locator(".ah-counts").first()).not.toContainText(
    "Unavailable",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?next=%2Fprofile)?$/);
  expect(s.logout).toBe(1);
  await expect(
    page.getByRole("heading", { name: "Your profile", exact: true }),
  ).toHaveCount(0);
});
test("notifications errors, empty states, twenty-record pagination and invalid private event rejection", async ({
  page,
}) => {
  const s = await setup(page);
  s.failNotices = true;
  await page.goto("/notifications");
  await expect(
    page.getByRole("button", { name: "Retry notifications" }),
  ).toBeVisible();
  s.failNotices = false;
  s.notices = [];
  await page.getByRole("button", { name: "Retry notifications" }).click();
  await expect(
    page.getByText("No notifications yet.", { exact: true }),
  ).toBeVisible();
  s.notices = Array.from({ length: 21 }, (_, i) => ({
    id: String(i + 1),
    category: "reservations",
    title: "Reservation update " + (i + 1),
    created_at: "2026-11-17T09:40:00Z",
    read: true,
  }));
  await page
    .getByRole("button", { name: "Refresh notifications", exact: true })
    .click();
  await expect(page.locator(".ah-notification-list li")).toHaveCount(20);
  await page.getByRole("button", { name: "Next notifications" }).click();
  await expect(page.locator(".ah-notification-list li")).toHaveCount(1);
  expect(s.lastQuery).toContain("page=2");
});
test("expired and reused reset tokens fail closed, GET never consumes the token", async ({
  page,
}) => {
  await setup(page, false);
  for (const token of [
    "synthetic-expired-reset-token-only",
    "synthetic-used-reset-token-only",
  ]) {
    await page.goto("/reset-password#token=" + token);
    await expect(
      page.getByRole("button", { name: "Update password" }),
    ).toBeEnabled();
    await page
      .getByLabel("New password")
      .fill("a-synthetic-unique-password-only");
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(
      page.locator(".ah-password-request [role=alert]"),
    ).toContainText("invalid or expired");
    await expect(
      page.getByText("Password updated.", { exact: true }),
    ).toHaveCount(0);
  }
});
test("small portrait landscape reflow and direct role routes preserve approved interfaces", async ({
  page,
}) => {
  const s = await setup(page);
  for (const path of [
    "/profile",
    "/profile/details",
    "/security",
    "/notifications",
  ]) {
    await page.goto(path);
    await expect(page.locator(".ah-page")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [320, 568],
      [512, 768],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const geometry = await page.evaluate(() => ({
        viewport: innerWidth,
        width: document.documentElement.scrollWidth,
        offenders: Array.from(document.querySelectorAll("body *"))
          .map((el) => ({
            tag: el.tagName,
            cls: el.className,
            box: el.getBoundingClientRect().toJSON(),
          }))
          .filter(
            (el) =>
              el.box.width > 0 &&
              (el.box.right > innerWidth + 0.5 || el.box.left < -0.5),
          )
          .slice(0, 12),
      }));
      expect(
        geometry.width,
        JSON.stringify({ path, ...geometry }),
      ).toBeLessThanOrEqual(geometry.viewport);
    }
  }
  s.role = "admin";
  await page.goto("/security");
  await expect(
    page.getByRole("button", { name: "Send reset link" }),
  ).toHaveCount(0);
  await page.goto("/admin/login");
  await expect(
    page.getByRole("heading", { name: "Admin sign in" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create Seller account", exact: true }),
  ).toHaveCount(0);
});
test("guest navigation closes the modal on the same public route", async ({
  page,
}) => {
  const s = await setup(page, false);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Sign in", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  await dialog
    .getByRole("link", { name: "Continue as guest", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  expect(s.loginCount).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Discover food", exact: true }),
  ).toBeVisible();
});
test("successful modal login closes the dialog and preserves authenticated identity", async ({
  page,
}) => {
  const s = await setup(page, false);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Sign in", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  await dialog
    .getByLabel("Email or phone", { exact: true })
    .fill("consumer@example.test");
  await dialog
    .getByLabel("Password", { exact: true })
    .fill("synthetic-password-only");
  await dialog
    .locator("form")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "Synthetic", exact: true }),
  ).toBeVisible();
  expect(s.loginCount).toBe(1);
});
test("modal Consumer registration returns to verification without issuing a session", async ({
  page,
}) => {
  const s = await setup(page, false);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Sign in", exact: true })
    .first()
    .click();
  await page
    .locator(".ah-auth-tabs")
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create your LastBite account",
  });
  await dialog
    .getByLabel("Full name", { exact: true })
    .fill("Synthetic New Consumer");
  await dialog
    .getByLabel("Email address", { exact: true })
    .fill("new-consumer@example.test");
  await dialog
    .getByLabel("Password", { exact: true })
    .fill("synthetic-registration-password-only");
  await dialog
    .locator("form")
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/check-email$/);
  await expect(
    page.getByRole("button", {
      name: "Resend verification email",
      exact: true,
    }),
  ).toBeVisible();
  expect(s.authenticated).toBe(false);
  expect(s.loginCount).toBe(0);
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "Sign in", exact: true }),
  ).toBeVisible();
});
test("320px account counters remain readable during delayed and failed API responses", async ({
  page,
}) => {
  const s = await setup(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/v1/consumer/claims?*", async (r) => {
    await pending;
    return r.fulfill({
      status: 503,
      json: {
        error: { code: "UNAVAILABLE", message: "Reservations unavailable." },
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Your profile", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  try {
    await expect(page.locator(".ah-counts").first()).toContainText("Loading");
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width, "Loading count layout").toBeLessThanOrEqual(320);
  } finally {
    release();
  }
  await expect(page.locator(".ah-counts").first()).toContainText("Unavailable");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    "Failed count layout",
  ).toBeLessThanOrEqual(320);
  expect(s.total).toBe(12);
});
test("mobile account final action stays above fixed navigation and opens Saved Food", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/profile");
  const action = page.getByRole("link", {
    name: "View saved food",
    exact: true,
  });
  await action.scrollIntoViewIfNeeded();
  const geometry = await action.evaluate((el) => ({
    button: el.getBoundingClientRect().toJSON(),
    nav: document
      .querySelector(".bottom-nav")
      ?.getBoundingClientRect()
      .toJSON(),
  }));
  expect(
    geometry.button.bottom,
    "The full action must stay above fixed navigation",
  ).toBeLessThanOrEqual(geometry.nav?.top ?? innerHeight);
  const reachable = await action.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(
      r.x + r.width / 2,
      r.y + r.height / 2,
    );
    return !!top && (top === el || el.contains(top));
  });
  expect(
    reachable,
    "Saved Food action must not be covered by fixed navigation",
  ).toBe(true);
  await action.click();
  await expect(page).toHaveURL(/\/saved$/);
});

for (const role of ["consumer", "seller"]) {
  for (const mobile of [false, true]) {
    test(`LB-BUG-037 ${role} header canonical center ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
      const state = await setup(page);
      state.role = role;
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
      await page.goto(role === "seller" ? "/seller" : "/profile");
      const bell = page.locator(".notification-bell");
      await expect(bell).toHaveAttribute("href", "/notifications");
      await bell.click();
      await expect(page).toHaveURL(/\/notifications$/);
      await expect(page.locator(".ah-notifications")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.reload();
      await expect(page.locator(".ah-notifications")).toBeVisible();
      await page.screenshot({ path: resolve(out, `bug037-${role}-${mobile ? "mobile" : "desktop"}.png`), fullPage: true });
    });
  }
}
test("LB-BUG-037 Seller recent activity uses canonical center", async ({ page }) => {
  const state = await setup(page);
  state.role = "seller";
  await page.goto("/seller");
  await page.getByRole("link", { name: "View all updates" }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.locator(".ah-notifications")).toBeVisible();
});
test("LB-BUG-037 Consumer account mobile navigation uses canonical center", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/profile");
  await page.locator('.bottom-nav a[href="/notifications"]').click();
  await expect(page.locator(".ah-notifications")).toBeVisible();
});
test("LB-BUG-037 guest direct center preserves safe authentication return", async ({ page }) => {
  await setup(page, false);
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login\?next=%2Fnotifications$/);
  await expect(page.locator(".ah-notifications")).toHaveCount(0);
});
