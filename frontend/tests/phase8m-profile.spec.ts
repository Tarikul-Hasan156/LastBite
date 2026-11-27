import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out =
  process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/phase8m-profile-visual";
mkdirSync(out, { recursive: true });
type Event = {
  id?: unknown;
  action?: unknown;
  reason?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};
async function setup(page: Page, role = "consumer") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const s = {
    role,
    id: 910,
    auth: true,
    verified: true,
    name: role === "seller" ? "Synthetic Seller" : "Synthetic Consumer",
    email: role === "seller" ? "seller@example.test" : "consumer@example.test",
    events: [
      {
        id: "21",
        action: "user_warning",
        reason: "Synthetic historical warning.",
        created_at: "2026-11-13T16:52:41Z",
      },
      {
        id: "22",
        action: "user_reactivated",
        reason: "Synthetic account reactivation.",
        created_at: "2026-11-13T17:24:31Z",
      },
    ] as Event[],
    error: false,
    malformed: false,
    gate: null as Promise<void> | null,
    logout: 0,
    reset: [] as unknown[],
    queries: [] as string[],
  };
  await page.addInitScript(() => {
    localStorage.setItem(
      "lastbite-demo-v1",
      JSON.stringify({ saved: ["98001", "98002"], theme: "light" }),
    );
  });
  await page.route("**/api/v1/**", async (r) => {
    const u = new URL(r.request().url()),
      p = u.pathname.replace("/api/v1", ""),
      m = r.request().method();
    const ok = (json: unknown, status = 200) => r.fulfill({ json, status });
    const err = (status: number, message: string) =>
      ok(
        {
          error: {
            code: status === 401 ? "UNAUTHORIZED" : "UNAVAILABLE",
            message,
          },
        },
        status,
      );
    if (p === "/me")
      return s.auth
        ? ok({
            user: {
              id: s.id,
              name: s.name,
              email: s.email,
              role: s.role,
              email_verified: s.verified,
              verified: s.verified,
              seller_verification: "approved",
            },
          })
        : err(401, "Sign in required.");
    if (p === "/auth/csrf") return ok({ csrf_token: "synthetic-csrf" });
    if (p === "/auth/refresh") return err(401, "Sign in required.");
    if (p === "/auth/logout") {
      s.logout++;
      s.auth = false;
      return ok({ message: "Signed out." });
    }
    if (p === "/auth/password/reset-request") {
      s.reset.push(r.request().postDataJSON());
      return ok({ message: "If eligible, check your email." }, 202);
    }
    if (p === "/me/moderation-notices") {
      s.queries.push(u.search);
      if (s.gate) await s.gate;
      if (s.error) return err(503, "Account events unavailable.");
      if (s.malformed) return ok({ items: [null], total: 1 });
      const n = Number(u.searchParams.get("page") || 1);
      return ok({
        items: s.events.slice((n - 1) * 20, n * 20),
        total: s.events.length,
        page: n,
        limit: 20,
      });
    }
    if (p === "/me/notifications") return ok({ items: [], unread: 0, page: 1 });
    if (p === "/consumer/claims")
      return ok({
        items: [],
        total: u.searchParams.get("filter") === "active" ? 1 : 12,
        page: 1,
        limit: 1,
      });
    if (p === "/seller/profile")
      return ok({
        profile: {
          id: "900",
          shop_name: "Synthetic Public Shop",
          address: "Synthetic public business address",
          city: "Dhaka",
          area: "Mirpur",
          verification_status: "approved",
        },
      });
    if (p === "/seller/dashboard")
      return ok({ today: {}, pickup_schedule: [], recent_activity: [] });
    if (m !== "GET") return err(403, "No fixture mutation authorized.");
    return ok({ items: [], total: 0, page: 1, limit: 20 });
  });
  return s;
}
async function capture(page: Page, name: string, width: number) {
  await page.setViewportSize({ width, height: 820 });
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("main")
    .screenshot({ path: `${out}/${name}-desktop.png`, animations: "disabled" });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page
    .locator("main")
    .screenshot({ path: `${out}/${name}-dark.png`, animations: "disabled" });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${out}/${name}-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  for (const size of [
    { width: 320, height: 640 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(size.width);
  }
  await page.setViewportSize({ width, height: 820 });
}
test("8M profile A real timeline latest first exact Dhaka time and Consumer navigation", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Your profile", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".am-event")).toHaveCount(2);
  await expect(page.locator(".am-event").first()).toContainText(
    "Account reactivated",
  );
  await expect(page.locator(".am-event-warning")).toContainText(
    "Synthetic historical warning.",
  );
  await expect(page.locator(".am-event").first().locator("time")).toContainText(
    "13/11/2026, 11:24:31 PM",
  );
  await expect(page.locator(".am-history-note")).toContainText(
    "Historical updates",
  );
  await expect(page.locator(".am-profile")).not.toContainText("Notifications");
  await expect(page.locator(".am-identity")).toContainText(
    "Synthetic Consumer",
  );
  await expect(page.locator(".ah-counts").first()).toContainText("12");
  await capture(page, "A-consumer-profile", 1024);
  for (const [label, path] of [
    ["View personal information", "/profile/details"],
    ["Manage account security", "/security"],
    ["View order history", "/history"],
    ["View saved food", "/saved"],
  ]) {
    const link = page.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await page.goto("/profile");
    await expect(page.locator(".am-event")).toHaveCount(2);
  }
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/check-email\?purpose=password-reset$/);
  expect(s.reset).toEqual([{ email: "consumer@example.test" }]);
});
test("8M profile B distinct Seller reactivations identity/shop separation and all five routes", async ({
  page,
}) => {
  const s = await setup(page, "seller");
  s.events = [
    {
      id: "41",
      action: "user_reactivated",
      reason: "First distinct reactivation.",
      created_at: "2026-11-13T17:27:39Z",
    },
    {
      id: "42",
      action: "user_reactivated",
      reason: "Second distinct reactivation.",
      created_at: "2026-11-13T17:56:05Z",
    },
  ];
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Personal account", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".am-event-reactivated")).toHaveCount(2);
  await expect(page.locator(".am-event").first()).toContainText(
    "Second distinct reactivation.",
  );
  await expect(page.locator(".am-seller-identity")).toContainText(
    "seller@example.test",
  );
  await expect(page.locator(".am-seller-identity")).toContainText(
    "Email verified",
  );
  await expect(page.locator(".am-profile")).not.toContainText(
    "Synthetic Public Shop",
  );
  await expect(page.locator('.am-profile a[href*="documents"]')).toHaveCount(0);
  await capture(page, "B-seller-personal-account", 1228);
  const nav = page.getByRole("navigation", {
    name: "Seller account shortcuts",
    exact: true,
  });
  for (const [label, path] of [
    ["My Shop", "/seller/profile"],
    [
      "Shop Details & Business Verification",
      "/seller/profile#business-verification",
    ],
    ["Food Posts", "/seller/posts"],
    ["Orders and Reservations", "/seller/orders"],
    ["Account Security", "/security"],
  ]) {
    await expect(
      nav.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", path);
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect.poll(()=>new URL(page.url()).pathname + new URL(page.url()).hash).toBe(path);
    await page.goto("/profile");
    await expect(page.locator(".am-event")).toHaveCount(2);
  }
});
test("8M compact loading empty error retry and malformed response states", async ({
  page,
}) => {
  const s = await setup(page);
  let release!: () => void;
  s.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/profile");
  await expect(page.locator(".am-timeline [role=status]")).toHaveText(
    "Loading account updates…",
  );
  s.error = true;
  release();
  await expect(page.locator(".am-timeline [role=alert]")).toContainText(
    "Account events unavailable.",
  );
  s.gate = null;
  s.error = false;
  s.events = [];
  await page
    .getByRole("button", { name: "Retry account updates", exact: true })
    .click();
  await expect(page.locator(".am-empty")).toHaveText("No account updates.");
  expect(
    (await page.locator(".am-timeline").boundingBox())!.height,
  ).toBeLessThan(200);
  s.malformed = true;
  await page.reload();
  await expect(page.locator(".am-timeline [role=alert]")).toContainText(
    "temporarily unavailable",
  );
  await expect(page.locator(".am-empty")).toHaveCount(0);
});
test("8M long reasons XSS unknown/malformed fields and suspension are never rendered as success", async ({
  page,
}) => {
  const s = await setup(page);
  const unsafe = '<img src=x onerror="window.profileInjected=true">';
  s.email = "a".repeat(150) + "@example.test";
  s.events = [
    {
      id: "51",
      action: "user_warning",
      reason: unsafe + " long-unbroken-".repeat(80),
      created_at: "2026-11-13T17:24:31Z",
      admin_only_note: "PRIVATE_INTERNAL_NOTE",
      actor_email: "private-admin@example.test",
    },
    {
      id: "52",
      action: "user_suspended",
      reason: "Synthetic rendering case, not added to backend.",
      created_at: "2026-11-12T17:00:00Z",
    },
    {
      action: "future_action",
      reason: { private: "PRIVATE_OBJECT" },
      created_at: "bad",
    },
  ];
  await page.goto("/profile");
  await expect(page.locator(".am-event")).toHaveCount(3);
  await expect(page.locator(".am-event-warning .review-body")).toContainText(
    unsafe,
  );
  await expect(page.locator(".am-event-suspended")).toContainText("Suspended");
  await expect(page.locator(".am-event-neutral")).toContainText(
    "Account update",
  );
  await expect(page.locator(".am-event-neutral")).toContainText(
    "Timestamp unavailable",
  );
  await expect(page.locator(".am-event img")).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      Boolean(
        (window as unknown as { profileInjected?: boolean }).profileInjected,
      ),
    ),
  ).toBe(false);
  await expect(page.locator("main")).not.toContainText("PRIVATE_INTERNAL_NOTE");
  await expect(page.locator("main")).not.toContainText(
    "private-admin@example.test",
  );
  await expect(page.locator("main")).not.toContainText("PRIVATE_OBJECT");
  for (const size of [
    { width: 320, height: 640 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(size.width);
  }
});
test("8M server pagination and account switching preserve owned history without merging records", async ({
  page,
}) => {
  const s = await setup(page);
  s.events = Array.from({ length: 45 }, (_, i) => ({
    id: String(100 - i),
    action: i % 2 ? "user_warning" : "user_reactivated",
    reason: "Owned event " + i,
    created_at: new Date(
      Date.UTC(2026, 10, 13, 18, 0, 0) - i * 60000,
    ).toISOString(),
  }));
  await page.goto("/profile");
  await expect(page.locator(".am-event")).toHaveCount(20);
  const nav = page.getByRole("navigation", { name: "Account update pages" });
  await nav.getByRole("button", { name: "Next", exact: true }).click();
  await expect(nav).toContainText("Page 2");
  await expect(page.locator(".am-event")).toHaveCount(20);
  await expect(page.locator(".am-event").first()).toContainText(
    "Owned event 20",
  );
  await nav.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".am-event")).toHaveCount(5);
  await expect(
    nav.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  expect(s.queries).toContain("?page=3");
  s.id = 920;
  s.name = "Another Synthetic Consumer";
  s.events = [
    {
      id: "999",
      action: "user_warning",
      reason: "Only the second owner event.",
      created_at: "2026-11-13T17:00:00Z",
    },
  ];
  await page.reload();
  await expect(page.locator(".am-event")).toHaveCount(1);
  await expect(page.locator(".am-event")).toContainText(
    "Only the second owner event.",
  );
  await expect(page.locator(".am-timeline")).not.toContainText("Owned event");
  expect(s.queries.every((q) => !q.includes("user_id"))).toBe(true);
});
test("8M actual email verification, role protection, guest redirect and sign-out are preserved", async ({
  page,
}) => {
  const s = await setup(page, "seller");
  s.verified = false;
  await page.goto("/profile");
  await expect(page.locator(".am-email-status")).toHaveText(
    "Email verification required",
  );
  await expect(page.locator(".am-email-status.verified")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(s.logout).toBe(1);
  await expect(page.locator(".am-profile")).toHaveCount(0);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile/);
  await expect(page.locator(".am-profile")).toHaveCount(0);
  s.auth = true;
  s.role = "consumer";
  await page.goto("/profile");
  await expect(page.locator(".am-seller")).toHaveCount(0);
  await expect(page.locator(".am-consumer")).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(s.logout).toBe(2);
});
test("8M keyboard focus reduced motion 200 percent text reflow and no timeline animation", async ({
  page,
}) => {
  await setup(page, "seller");
  await page.goto("/profile");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  const link = page.getByRole("link", { name: "Food Posts", exact: true });
  await link.focus();
  await expect(link).toBeFocused();
  expect(
    await link.evaluate((el) => getComputedStyle(el).outlineStyle),
  ).not.toBe("none");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.id === "lb-route-enter")
          .length,
    ),
  ).toBe(0);
  expect(
    await page
      .locator(".am-timeline")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/seller\/posts$/);
});
test("8M actual unauthenticated account history API remains protected", async ({
  request,
}) => {
  expect(
    (await request.get("/api/v1/me/moderation-notices?page=1")).status(),
  ).toBe(401);
});
test('8M small status badge labels meet contrast in light and dark themes',async({page})=>{
 const s=await setup(page);s.events=['user_warning','user_reactivated','user_suspended','future_event'].map((action,i)=>({id:String(i+1),action,reason:'Synthetic contrast verification.',created_at:'2026-11-13T17:24:31Z'}));await page.goto('/profile');await expect(page.locator('.am-status-badge')).toHaveCount(4);
 function luminance(css:string){const numbers=css.match(/[\d.]+/g)!.map(Number),channels=css.startsWith('color(')?numbers.slice(0,3):numbers.slice(0,3).map(v=>v/255);return channels.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
 for(const theme of ['light','dark']){const colors=await page.evaluate(t=>{document.documentElement.dataset.theme=t;return Array.from(document.querySelectorAll('.am-status-badge')).map(el=>({text:el.textContent,color:getComputedStyle(el).color,background:getComputedStyle(el).backgroundColor}));},theme);for(const c of colors){const a=luminance(c.color),b=luminance(c.background);expect((Math.max(a,b)+.05)/(Math.min(a,b)+.05),theme+': '+c.text).toBeGreaterThanOrEqual(4.5);}}
});
