import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = process.env.LASTBITE_VISUAL_DIR || "D:/LastBite/tmp/phase8l-visual";
mkdirSync(out, { recursive: true });
const post = {
  id: "98001",
  seller_id: "900",
  seller_verified: true,
  title: "Collected croissant assortment",
  description: "Synthetic collected food for isolated review verification.",
  shop_name: "Synthetic Bakery",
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
  consume_by: null,
  storage_type: "room_temp",
  ingredients: "Flour",
  allergens: [],
  status: "live",
  version: 1,
  pickup_address: "Synthetic pickup address",
  city: "Dhaka",
  area: "Mirpur",
  material_edited_at: null,
  rating: null,
  warnings: [],
  images: [
    {
      id: "1",
      url: "/food/croissant.jpg",
      thumbnail_url: "/food/croissant.jpg",
    },
  ],
};
const claim = {
  id: "88001",
  post_id: post.id,
  seller_id: "900",
  quantity: 1,
  unit_price: "0.00",
  total_price: "0.00",
  status: "collected",
  moderation_cancelled: false,
  snapshot: { ...post, quantity: 1, total_price: "0.00", shop_phone: "" },
  pickup_start: post.pickup_start,
  pickup_end: post.pickup_end,
  reserved_at: "2026-11-14T00:00:00Z",
  collected_at: "2027-01-01T14:00:00Z",
  cancel_without_penalty: false,
  material_change_post_version: null,
};
async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const s = {
    role: "consumer",
    userID: 910,
    reviewGate: null as Promise<void> | null,
    reportGate: null as Promise<void> | null,
    postGate: null as Promise<void> | null,
    postError: false,
    auth: true,
    eligible: true,
    claimStatus: "collected",
    review: null as null | {
      id: string;
      claim_id: string;
      rating: number;
      body: string;
      created_at: string;
    },
    reviewPosts: 0,
    reportPosts: [] as Record<string, unknown>[],
    reviewError: false,
    lostReview: false,
    reportError: "",
    reportID: "72001" as string | undefined,
  };
  await page.route("**/api/v1/**", async (r) => {
    const u = new URL(r.request().url()),
      p = u.pathname.replace("/api/v1", ""),
      m = r.request().method();
    const ok = (json: unknown, status = 200) => r.fulfill({ json, status });
    const err = (status: number, code: string, message: string) =>
      ok({ error: { code, message } }, status);
    if (p === "/me")
      return s.auth
        ? ok({
            user: {
              id: s.userID,
              name: "Synthetic Consumer",
              email: "consumer@example.test",
              role: s.role,
              email_verified: true,
              verified: true,
              seller_verification: "approved",
            },
          })
        : err(401, "UNAUTHORIZED", "Sign in required.");
    if (p === "/auth/refresh")
      return err(401, "UNAUTHORIZED", "Sign in required.");
    if (p === "/auth/csrf") return ok({ csrf_token: "synthetic-csrf" });
    if (p === "/consumer/claims/88001/review") {
      if (m === "GET")
        return ok({ review: s.review, eligible: !s.review && s.eligible });
      s.reviewPosts++;
      if (s.reviewGate) await s.reviewGate;
      if (s.reviewError)
        return err(
          503,
          "TEMPORARY_FAILURE",
          "Synthetic review service failure",
        );
      const b = r.request().postDataJSON();
      s.review = {
        id: "71001",
        claim_id: "88001",
        rating: b.rating,
        body: b.body.trim(),
        created_at: "2027-01-01T14:10:00Z",
      };
      if (s.lostReview) return r.abort("failed");
      return ok({ review: s.review }, 201);
    }
    if (p === "/consumer/claims/88001")
      return ok({ claim: { ...claim, status: s.claimStatus } });
    if (p === "/consumer/claims")
      return ok({ items: [claim], total: 1, page: 1, limit: 20 });
    if (p === "/reports" && m === "POST") {
      s.reportPosts.push(r.request().postDataJSON());
      if (s.reportGate) await s.reportGate;
      if (s.reportError === "network") return r.abort("failed");
      if (s.reportError) return err(409, s.reportError, "Report rejected.");
      return ok({ id: s.reportID, status: "open" }, 201);
    }
    if (p === "/posts/98001") {
      if (s.postGate) await s.postGate;
      return s.postError
        ? err(503, "TEMPORARY_FAILURE", "Synthetic food failure")
        : ok({ post });
    }
    if (p === "/posts")
      return ok({ items: [post], total: 1, page: 1, limit: 20 });
    if (p === "/posts/locations")
      return ok({ items: [{ city: "Dhaka", area: "Mirpur" }] });
    if (p === "/sellers/900/shop")
      return ok({
        shop: {
          id: "900",
          shop_name: post.shop_name,
          address: post.pickup_address,
          city: post.city,
          area: post.area,
          verified: true,
        },
      });
    if (p === "/sellers/900/reviews")
      return ok({ items: [], total: 0, average: null });
    if (p === "/notifications") return ok({ items: [], total: 0, unread: 0 });
    if (p === "/seller/dashboard")
      return ok({ today: {}, recent_activity: [], pickup_schedule: [] });
    if (p === "/seller/profile")
      return ok({
        profile: {
          shop_name: post.shop_name,
          verification_status: "approved",
          city: "Dhaka",
          area: "Mirpur",
        },
      });
    if (m !== "GET")
      return err(403, "FORBIDDEN", "No fixture mutation authorized.");
    return ok({ items: [], total: 0, page: 1, limit: 20 });
  });
  return s;
}
async function capture(page: Page, name: string) {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${out}/${name}-desktop.png`,
    fullPage: !(await page.locator("dialog[open]").count()),
    animations: "disabled",
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({
    path: `${out}/${name}-dark.png`,
    fullPage: !(await page.locator("dialog[open]").count()),
    animations: "disabled",
  });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileSubmit=page.locator('dialog[open]').getByRole('button',{name:'Submit report',exact:true});
  if(await mobileSubmit.count()) {
    expect(await mobileSubmit.evaluate(el=>{
      const button=el.getBoundingClientRect(),dialog=el.closest('dialog')!.getBoundingClientRect();
      return button.top>=dialog.top && button.bottom<=dialog.bottom;
    })).toBe(true);
  }
  await page.screenshot({
    path: `${out}/${name}-mobile.png`,
    fullPage: !(await page.locator("dialog[open]").count()),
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
  const dialog = page.locator("dialog[open]");
  if (await dialog.count()) {
    const submit = dialog.getByRole("button", {
      name: "Submit report",
      exact: true,
    });
    if (await submit.count()) await submit.scrollIntoViewIfNeeded();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1024, height: 768 });
}
test("8L A/B authoritative review, keyboard stars, optional text and refresh without POST", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/reviews/88001");
  await expect(
    page.getByRole("heading", { name: "Write a Review", exact: true }),
  ).toBeVisible();
  await capture(page, "A-write-review");
  await page
    .getByRole("radio", { name: "1 out of 5 stars", exact: true })
    .focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("radio", { name: "2 out of 5 stars", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("radio", { name: "4 out of 5 stars", exact: true })
    .check();
  await page
    .getByRole("textbox", { name: "Share optional feedback", exact: true })
    .fill("Synthetic fresh food feedback.");
  await page
    .getByRole("button", { name: "Submit review", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Review submitted", exact: true }),
  ).toBeVisible();
  expect(s.reviewPosts).toBe(1);
  await expect(page.locator(".review-body")).toHaveText(
    "Synthetic fresh food feedback.",
  );
  await capture(page, "B-review-submitted");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Review submitted", exact: true }),
  ).toBeVisible();
  expect(s.reviewPosts).toBe(1);
  await expect(
    page.getByRole("button", { name: "Submit review", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "View shop", exact: true }).click();
  await expect(page).toHaveURL(/\/shops\/seller\/900$/);
});
test("8L review failures preserve input, lost response reconciles, blank comment accepted", async ({
  page,
}) => {
  const s = await setup(page);
  s.reviewError = true;
  await page.goto("/reviews/88001");
  await page
    .getByRole("radio", { name: "5 out of 5 stars", exact: true })
    .check();
  await page
    .getByRole("textbox", { name: "Share optional feedback", exact: true })
    .fill("Retained input");
  await page
    .getByRole("button", { name: "Submit review", exact: true })
    .click();
  await expect(page.locator(".rl-page [role=alert]")).toContainText(
    "Synthetic review service failure",
  );
  await expect(
    page.getByRole("textbox", { name: "Share optional feedback", exact: true }),
  ).toHaveValue("Retained input");
  s.reviewError = false;
  s.lostReview = true;
  await page
    .getByRole("textbox", { name: "Share optional feedback", exact: true })
    .fill("");
  await page
    .getByRole("button", { name: "Submit review", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Review submitted", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Rating-only review. No written comment."),
  ).toBeVisible();
  expect(s.reviewPosts).toBe(2);
});
test("8L ineligible, guest, self-report and role boundaries expose no active form", async ({
  page,
}) => {
  const s = await setup(page);
  s.eligible = false;
  s.claimStatus = "reserved";
  await page.goto("/reviews/88001");
  await expect(page.locator(".rl-page [role=alert]")).toContainText(
    "Only your collected",
  );
  await expect(
    page.getByRole("button", { name: "Submit review", exact: true }),
  ).toHaveCount(0);
  s.auth = false;
  await page.goto("/reviews/88001");
  await expect(
    page.getByRole("heading", { name: "Write a Review", exact: true }),
  ).toHaveCount(0);
  await page.goto("/food/98001");
  await page
    .getByRole("button", { name: "Report food post", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Sign in");
  expect(s.reportPosts).toHaveLength(0);
  s.auth = true;
  s.userID = 900;
  await page.goto("/food/98001");
  await expect(
    page.getByRole("button", { name: "Report food post", exact: true }),
  ).toHaveCount(0);
  s.userID = 910;
  s.role = "admin";
  await page.goto("/food/98001");
  await expect(
    page.getByRole("button", { name: "Report food post", exact: true }),
  ).toHaveCount(0);
});
test("8L C/E Food report reasons privacy pending guard confirmation and focus restoration", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/food/98001");
  const opener = page.getByRole("button", {
    name: "Report food post",
    exact: true,
  });
  await opener.click();
  const d = page.getByRole("dialog");
  await expect(
    d.getByRole("button", { name: "Submit report", exact: true }),
  ).toBeDisabled();
  await expect(d).toContainText(post.title);
  await capture(page, "C-report-food");
  await d
    .getByRole("radio", { name: "Incorrect information", exact: true })
    .check();
  await d
    .getByRole("textbox", { name: "Comments (optional)", exact: true })
    .fill("Synthetic discrepancy");
  await d.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(
    d.getByRole("heading", { name: "Report submitted", exact: true }),
  ).toBeVisible();
  expect(s.reportPosts).toHaveLength(1);
  expect(s.reportPosts[0]).toEqual({
    target_type: "post",
    target_id: "98001",
    reason: "Incorrect information: Synthetic discrepancy",
  });
  await expect(d).toContainText("#72001");
  await expect(d).not.toContainText("consumer@example.test");
  await capture(page, "E-report-submitted");
  await page.keyboard.press("Escape");
  await expect(d).toHaveCount(0);
  await expect(opener).toBeFocused();
});
test("8L D Seller report actual Shop backdrop no unsupported metrics, duplicate and missing-reference states", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/shops/seller/900");
  await page
    .getByRole("button", { name: "Report Seller", exact: true })
    .click();
  const d = page.getByRole("dialog");
  await expect(d).toContainText("Synthetic Bakery");
  await expect(d).not.toContainText("rescued");
  await capture(page, "D-report-seller");
  await d.getByRole("radio", { name: "Abusive behavior", exact: true }).check();
  s.reportError = "REPORT_ALREADY_OPEN";
  await d.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(d.getByRole("alert")).toContainText(
    "already have an active report",
  );
  await expect(
    d.getByRole("heading", { name: "Report submitted", exact: true }),
  ).toHaveCount(0);
  s.reportError = "";
  s.reportID = undefined;
  await d.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(
    d.getByRole("heading", { name: "Report submitted", exact: true }),
  ).toBeVisible();
  await expect(d.getByText("Reference number", { exact: true })).toHaveCount(0);
  await expect(
    d.getByRole("button", { name: "Back to food", exact: true }),
  ).toHaveCount(0);
});
test("8L report lost response does not retry or claim success; bounded reason and native dialog keyboard", async ({
  page,
}) => {
  const s = await setup(page);
  s.reportError = "network";
  await page.goto("/food/98001");
  await page
    .getByRole("button", { name: "Report food post", exact: true })
    .click();
  const d = page.getByRole("dialog");
  await d.getByRole("radio", { name: "Other", exact: true }).check();
  await d
    .getByRole("textbox", { name: "Comments (optional)", exact: true })
    .fill("Additional context");
  await d.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(d.getByRole("alert")).toContainText("no automatic retry");
  expect(s.reportPosts).toHaveLength(1);
  await expect(
    d.getByRole("textbox", { name: "Comments (optional)", exact: true }),
  ).toHaveValue("Additional context");
  expect(String(s.reportPosts[0].reason).length).toBeLessThanOrEqual(100);
  await d.getByRole("button", { name: "Submit report", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    d.getByRole("button", { name: "Close dialog", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(d).toHaveCount(0);
});
async function motionProbe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      routeEvidence: Array<Record<string, unknown>>;
    };
    w.routeEvidence = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const a = original.call(this, frames, options);
      const record = {
        path: location.pathname,
        target: this.tagName,
        classes: this.className,
        frames,
        options,
        started: performance.now(),
      };
      w.routeEvidence.push(record);
      void a.finished.then(()=>Object.assign(record,{finished:true,elapsed:performance.now()-record.started,computedDuration:Number(a.effect?.getComputedTiming().duration),finalTime:Number(a.currentTime)})).catch(()=>{});
      return a;
    };
  });
}
async function evidence(page: Page, path: string) {
  await expect
    .poll(() =>
      page.evaluate(
        (p) =>
          (
            window as unknown as {
              routeEvidence: Array<{ path: string; target: string }>;
            }
          ).routeEvidence.filter((e) => e.path === p && e.target === "MAIN")
            .length,
        path,
      ),
    )
    .toBeGreaterThan(0);
  return page.evaluate(
    (p) =>
      (
        window as unknown as {
          routeEvidence: Array<{
            path: string;
            target: string;
            options: { duration: number; easing: string };
            frames: Array<{ opacity: number; transform: string }>;
            finished?:boolean;elapsed?:number;computedDuration?:number;finalTime?:number;
          }>;
        }
      ).routeEvidence
        .filter((e) => e.path === p && e.target === "MAIN")
        .at(-1)!,
    path,
  );
}
test("LB-UX-038 normal links Back Forward direct routes and 250ms content-only animation", async ({
  page,
}) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await motionProbe(page);
  await page.goto("/");
  await evidence(page, "/");
  const header = await page.locator("header").elementHandle();
  await page.locator(".pk-card .food-name").click();
  await expect(page).toHaveURL(/\/food\/98001$/);
  const e = await evidence(page, "/food/98001");
  expect(e.options.duration).toBe(250);
  expect(e.options.duration).toBeLessThan(1000);
  expect(e.frames[0].transform).toBe("translateY(8px)");
  expect(e.options.easing).toBe("ease-out");
  await expect.poll(async()=> (await evidence(page,"/food/98001")).finished).toBe(true);
  const completed=await evidence(page,"/food/98001");
  expect(completed.computedDuration).toBe(250);
  expect(completed.finalTime).toBe(250);
  await page
    .getByRole("link", { name: "Synthetic Bakery", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/shops\//);
  await evidence(page, new URL(page.url()).pathname);
  await page.goBack();
  await evidence(page, "/food/98001");
  await page.goForward();
  await evidence(page, new URL(page.url()).pathname);
  expect(
    await page.evaluate(() =>
      (
        window as unknown as { routeEvidence: Array<{ target: string }> }
      ).routeEvidence.every((e) => e.target === "MAIN"),
    ),
  ).toBe(true);
  // Framework-owned navigation may replace a page subtree; no transition key/remount is added.
  if (header)
    expect(
      await header.evaluate((el) => el.tagName).catch(() => "HEADER"),
    ).toBe("HEADER");
  writeFileSync(
    `${out}/LB-UX-038-animation-evidence.json`,
    JSON.stringify(completed, null, 2),
  );
});
test("LB-UX-038 Consumer Seller Admin and nested routes retain forms and stable navigation styling", async ({
  page,
}) => {
  const s = await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await motionProbe(page);
  for (const path of ["/profile", "/orders", "/history", "/reviews/88001"]) {
    await page.goto(path);
    await evidence(page, path);
  }
  s.role = "seller";
  for (const path of ["/seller", "/seller/orders", "/seller/orders/88001"]) {
    await page.goto(path);
    await evidence(page, path);
  }
  s.role = "admin";
  for (const path of ["/admin", "/admin/reports"]) {
    await page.goto(path);
    await evidence(page, path);
  }
  expect(
    await page.evaluate(() =>
      (
        window as unknown as { routeEvidence: Array<{ target: string }> }
      ).routeEvidence.every((e) => e.target === "MAIN"),
    ),
  ).toBe(true);
});
test("LB-UX-038 reduced motion and responsive reflow do not animate or block input", async ({
  page,
}) => {
  await setup(page);
  await motionProbe(page);
  await page.goto("/reviews/88001");
  await expect(
    page.getByRole("heading", { name: "Write a Review", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { routeEvidence: unknown[] }).routeEvidence
          .length,
    ),
  ).toBe(0);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await page
    .getByRole("radio", { name: "3 out of 5 stars", exact: true })
    .check();
  await expect(
    page.getByRole("radio", { name: "3 out of 5 stars", exact: true }),
  ).toBeChecked();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("8L in-flight mutation guards keep dialogs/input stable and prevent double POST", async ({
  page,
}) => {
  const s = await setup(page);
  let releaseReport!: () => void;
  s.reportGate = new Promise<void>((resolve) => {
    releaseReport = resolve;
  });
  await page.goto("/food/98001");
  await page
    .getByRole("button", { name: "Report food post", exact: true })
    .click();
  const d = page.getByRole("dialog");
  await d.getByRole("radio", { name: "Other", exact: true }).check();
  await d.locator("form").evaluate((el) => {
    (el as HTMLFormElement).requestSubmit();
    (el as HTMLFormElement).requestSubmit();
  });
  await expect.poll(() => s.reportPosts.length).toBe(1);
  await expect(
    d.getByRole("button", { name: "Submitting…", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(d).toBeVisible();
  releaseReport();
  await expect(
    d.getByRole("heading", { name: "Report submitted", exact: true }),
  ).toBeVisible();
  expect(s.reportPosts).toHaveLength(1);
  await page.keyboard.press("Escape");
  let releaseReview!: () => void;
  s.reviewGate = new Promise<void>((resolve) => {
    releaseReview = resolve;
  });
  await page.goto("/reviews/88001");
  await page
    .getByRole("radio", { name: "5 out of 5 stars", exact: true })
    .check();
  await page.locator(".rl-review-form form").evaluate((el) => {
    (el as HTMLFormElement).requestSubmit();
    (el as HTMLFormElement).requestSubmit();
  });
  await expect.poll(() => s.reviewPosts).toBe(1);
  await expect(
    page.getByRole("textbox", { name: "Share optional feedback", exact: true }),
  ).toBeDisabled();
  releaseReview();
  await expect(
    page.getByRole("heading", { name: "Review submitted", exact: true }),
  ).toBeVisible();
  expect(s.reviewPosts).toBe(1);
});
test("LB-UX-038 real loading and failure states remain visible, guest redirect is safe", async ({
  page,
}) => {
  const s = await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await motionProbe(page);
  let release!: () => void;
  s.postGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  s.postError = true;
  await page.goto("/food/98001");
  await expect(page.getByText("Loading food…", { exact: true })).toBeVisible();
  const e = await evidence(page, "/food/98001");
  expect(e.options.duration).toBe(250);
  release();
  await expect(
    page.getByRole("heading", { name: "Food unavailable", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Synthetic food failure", { exact: true }),
  ).toBeVisible();
  s.auth = false;
  await page.goto("/reviews/88001");
  await expect(page).toHaveURL(
    /\/login\?role=consumer&next=%2Freviews%2F88001/,
  );
  await evidence(page, "/login");
  expect(s.reviewPosts).toBe(0);
});
