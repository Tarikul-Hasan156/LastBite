import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { FoodPost } from "../src/lib/market";
import type { SellerClaim } from "../src/components/seller-ui";
test.setTimeout(60000);
const fixed = "2026-11-15T06:10:00Z",
  out =
    process.env.LASTBITE_VISUAL_DIR || resolve("test-results/phase8f-visual");
mkdirSync(out, { recursive: true });
const food: FoodPost = {
  id: "97001",
  seller_id: "900",
  title: "Fresh Butter Croissant (Surplus)",
  description: "Freshly baked surplus food from this shop.",
  category: "bakery",
  post_type: "sell",
  unit_price: "20.10",
  total_quantity: 8,
  remaining_quantity: 5,
  max_per_user: 3,
  pickup_start: "2026-11-15T06:00:00Z",
  pickup_end: "2026-11-15T08:00:00Z",
  cooked_at: null,
  consume_within_hours: 4,
  consume_by: null,
  storage_type: "room_temp",
  ingredients: "Flour, butter",
  allergens: ["Wheat", "Milk"],
  status: "live",
  version: 3,
  pickup_address: "Rupnagar R/A, Mirpur-2",
  city: "Dhaka",
  area: "Rupnagar",
  material_edited_at: null,
  shop_name: "Sample Bakery",
  rating: "4.8",
  images: [
    {
      id: "1",
      post_id: "97001",
      url: "/food/croissant.jpg",
      thumbnail_url: "/food/croissant.jpg",
      mime_type: "image/jpeg",
      width: 800,
      height: 600,
      sort_order: 0,
    },
  ],
  warnings: [],
};
function sample(id = "81001", status = "reserved"): SellerClaim {
  return {
    id,
    post_id: food.id,
    seller_id: "900",
    quantity: 2,
    unit_price: "20.10",
    total_price: "40.20",
    status,
    moderation_cancelled: false,
    snapshot: { ...food, quantity: 2, total_price: "40.20", shop_phone: "" },
    pickup_start: food.pickup_start,
    pickup_end: food.pickup_end,
    reserved_at: "2026-11-15T04:47:00Z",
    cancel_without_penalty: false,
    material_change_post_version: null,
    attempts: 0,
    verification_locked_until: null,
    collected_at: null,
    cancelled_at: null,
    no_show_at: null,
  };
}
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date(fixed));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = {
    claim: sample(),
    records: [
      sample(),
      {
        ...sample("81002"),
        quantity: 1,
        total_price: "20.00",
        snapshot: {
          ...sample().snapshot,
          title: "Vegetable Khichuri (Surplus)",
          images: [
            {
              ...food.images[0],
              url: "/food/rice.jpg",
              thumbnail_url: "/food/rice.jpg",
            },
          ],
        },
      },
      {
        ...sample("81003", "collected"),
        collected_at: "2026-11-15T06:05:00Z",
        snapshot: {
          ...sample().snapshot,
          title: "Chocolate Cake Slices (Surplus)",
        },
      },
      {
        ...sample("81004", "cancelled"),
        cancelled_at: "2026-11-15T05:30:00Z",
        snapshot: {
          ...sample().snapshot,
          title: "Soft Bread Rolls",
          post_type: "free" as const,
        },
        total_price: "0.00",
      },
    ],
    today: {
      date: "2026-11-15",
      reserved: 2,
      collected: 1,
      cancelled: 1,
      missed: 0,
      packets: 3,
    },
    profileStatus: "approved",
    verifyCalls: 0,
    collectCalls: 0,
    detailCalls: 0,
    liveTotal: 5,
    postTotal: 8,
    failSummary: false,
    failDetail: false,
    failList: false,
    failVerify: false,
    loseCollect: false,
    failReconcile: false,
    totalOverride: 0,
    lastList: "",
    lastVerify: undefined as unknown,
    lastCollect: undefined as unknown,
    verifyWait: null as Promise<void> | null,
  };
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 900,
          name: "Synthetic Seller",
          role: "seller",
          verified: true,
          email_verified: true,
          seller_verification: state.profileStatus,
        },
      },
    }),
  );
  await page.route("**/api/v1/me/notifications?*", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            id: "1",
            title: "A reservation was confirmed",
            created_at: "2026-11-15T05:20:00Z",
            read: false,
          },
          {
            id: "2",
            title: "A reservation status changed",
            created_at: "2026-11-15T04:50:00Z",
            read: true,
          },
        ],
        unread: 1,
        page: 1,
      },
    }),
  );
  await page.route("**/api/v1/seller/profile", (r) =>
    r.fulfill({
      json: {
        profile: {
          user_id: "900",
          shop_name: "Sample Bakery",
          address: "Rupnagar R/A",
          city: "Dhaka",
          area: "Rupnagar",
          verification_status: state.profileStatus,
          shop_phone: "",
        },
      },
    }),
  );
  await page.route("**/api/v1/seller/today", (r) =>
    state.failSummary
      ? r.fulfill({
          status: 503,
          json: {
            error: {
              code: "UNAVAILABLE",
              message: "Today summary unavailable",
            },
          },
        })
      : r.fulfill({ json: state.today }),
  );
  await page.route("**/api/v1/seller/posts?*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    return r.fulfill({
      json: {
        items: state.postTotal ? [food] : [],
        total: q.get("status") === "live" ? state.liveTotal : state.postTotal,
        page: 1,
        limit: 1,
      },
    });
  });
  await page.route("**/api/v1/seller/claims?*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    let records = state.records;
    if (q.get("filter") === "active")
      records = records.filter((c) => c.status === "reserved");
    if (q.get("filter") === "history")
      records = records.filter((c) => c.status !== "reserved");
    if (q.get("status"))
      records = records.filter((c) => c.status === q.get("status"));
    if (q.get("search"))
      records = records.filter(
        (c) =>
          c.snapshot.title
            .toLowerCase()
            .includes(q.get("search")!.toLowerCase()) ||
          c.id === q.get("search"),
      );
    const limit = Number(q.get("limit") || 20),
      n = Number(q.get("page") || 1);
    if (limit === 20) state.lastList = r.request().url();
    if (state.failList)
      return r.fulfill({
        status: 503,
        json: {
          error: { code: "UNAVAILABLE", message: "Reservations unavailable" },
        },
      });
    return r.fulfill({
      json: {
        items: records.slice((n - 1) * limit, n * limit),
        total:
          limit === 20 && state.totalOverride
            ? state.totalOverride
            : records.length,
        page: n,
        limit,
      },
    });
  });
  await page.route("**/api/v1/seller/claims/*", (r) => {
    state.detailCalls++;
    if (
      state.failDetail ||
      state.failReconcile ||
      !r.request().url().endsWith("/81001")
    )
      return r.fulfill({
        status: 404,
        json: { error: { code: "NOT_FOUND", message: "Resource not found." } },
      });
    return r.fulfill({ json: { claim: state.claim } });
  });
  await page.route("**/api/v1/seller/claims/81001/verify", async (r) => {
    state.verifyCalls++;
    state.lastVerify = r.request().postDataJSON();
    if (state.verifyWait) await state.verifyWait;
    if (state.failVerify) return r.abort("failed");
    if (
      state.claim.verification_locked_until &&
      Date.parse(state.claim.verification_locked_until) > Date.parse(fixed)
    )
      return r.fulfill({
        status: 429,
        json: {
          error: {
            code: "PICKUP_LOCKED",
            message:
              "Verification is temporarily locked after five incorrect attempts.",
          },
        },
      });
    const data = r.request().postDataJSON();
    if (
      data.otp !== "731086" &&
      data.qr !== "lastbite:pickup:v1:81001:synthetic-ui-only"
    ) {
      state.claim = {
        ...state.claim,
        attempts: (state.claim.attempts || 0) + 1,
      };
      if (state.claim.attempts === 5)
        state.claim = {
          ...state.claim,
          verification_locked_until: new Date(
            Date.parse(fixed) + 900000,
          ).toISOString(),
        };
      return r.fulfill({
        status: state.claim.attempts === 5 ? 429 : 400,
        json: {
          error: {
            code:
              state.claim.attempts === 5
                ? "PICKUP_LOCKED"
                : "INVALID_PICKUP_CREDENTIAL",
            message:
              state.claim.attempts === 5
                ? "Verification is temporarily locked after five incorrect attempts."
                : "The pickup credential is incorrect.",
          },
        },
      });
    }
    state.claim = {
      ...state.claim,
      attempts: 0,
      verification_locked_until: null,
    };
    return r.fulfill({
      json: {
        claim: state.claim,
        confirmation_token: "p".repeat(43),
        confirmation_expires_at: new Date(
          Date.parse(fixed) + 300000,
        ).toISOString(),
      },
    });
  });
  await page.route("**/api/v1/seller/claims/81001/collect", (r) => {
    state.collectCalls++;
    state.lastCollect = r.request().postDataJSON();
    state.claim = { ...state.claim, status: "collected", collected_at: fixed };
    if (state.loseCollect) return r.abort("failed");
    return r.fulfill({ json: { claim: state.claim } });
  });
  return state;
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: resolve(out, name + "-desktop.png"),
    fullPage: !(await page.getByRole("dialog").count()),
  });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "dark"));
  await page.screenshot({
    path: resolve(out, name + "-dark.png"),
    fullPage: !(await page.getByRole("dialog").count()),
  });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-theme", "light"));
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: resolve(out, name + "-mobile.png"),
    fullPage: !(await page.getByRole("dialog").count()),
  });
  await page.setViewportSize({ width: 1152, height: 768 });
}
async function enterValid(page: Page) {
  await page
    .getByLabel("Six-digit pickup code", { exact: true })
    .fill("731086");
  await page
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pickup Verified", exact: true }),
  ).toBeVisible();
}
test("Phase8F A dashboard uses real zero/nonzero Today metrics, owned schedule and supported actions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 768 });
  const s = await setup(page);
  await page.goto("/seller");
  const metrics = page.getByLabel("Today's reservation counts");
  await expect(
    metrics.locator(".metric-card").filter({ hasText: "Reserved" }),
  ).toContainText("2");
  await expect(
    metrics.locator(".metric-card").filter({ hasText: "No-show" }),
  ).toContainText("0");
  await expect(page.locator(".sf-date")).toContainText("2026-11-15");
  await expect(page.locator(".sf-schedule>a")).toHaveCount(2);
  await expect(
    page.getByRole("link", { name: "Create Food Listing", exact: true }),
  ).toHaveAttribute("href", "/seller/new");
  await expect(page.locator(".sf-main")).not.toContainText("Earnings");
  await shot(page, "A-dashboard");
  s.today = {
    ...s.today,
    reserved: 0,
    collected: 0,
    cancelled: 0,
    missed: 0,
    packets: 0,
  };
  s.liveTotal = 0;
  s.records = [];
  await page
    .getByRole("button", { name: "Refresh summary", exact: true })
    .click();
  await expect(
    metrics.locator(".metric-card").filter({ hasText: "Reserved" }),
  ).toContainText("0");
  await expect(
    page.getByText("No reserved pickups scheduled for today.", { exact: true }),
  ).toBeVisible();
  s.failSummary = true;
  await page
    .getByRole("button", { name: "Refresh summary", exact: true })
    .click();
  await expect(page.locator(".sf-main [role=alert]")).toContainText(
    "Today summary unavailable",
  );
});
test("Phase8F B orders retain explicit server search, filters, paging, clear and scoped totals", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 768 });
  const s = await setup(page);
  await page.goto("/seller/orders");
  await expect(page.locator(".sf-orders-table tbody tr")).toHaveCount(4);
  await expect(page.locator(".sf-orders-table")).toContainText("BDT 40.20");
  await expect(
    page.getByRole("button", { name: "Export", exact: true }),
  ).toHaveCount(0);
  await shot(page, "B-orders");
  s.totalOverride = 41;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page
    .getByLabel("Search reservations", { exact: true })
    .fill("croissant");
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await page
    .getByLabel("Reservation status", { exact: true })
    .selectOption("reserved");
  await page.getByLabel("Pickup from", { exact: true }).fill("2026-11-15");
  await page.getByLabel("Pickup through", { exact: true }).fill("2026-11-16");
  await page
    .getByLabel("Sort reservations", { exact: true })
    .selectOption("pickup");
  await page.getByLabel("Pickup window", { exact: true }).selectOption("today");
  await page
    .getByRole("button", { name: "Search reservations", exact: true })
    .click();
  await expect
    .poll(() => new URL(s.lastList).searchParams.get("search"))
    .toBe("croissant");
  const q = new URL(s.lastList).searchParams;
  expect(q.get("status")).toBe("reserved");
  expect(q.get("filter")).toBe("today");
  expect(q.get("page")).toBe("1");
  expect(q.get("sort")).toBe("pickup");
  expect(q.get("pickup_from")).toBe("2026-11-15T00:00:00+06:00");
  expect(q.get("pickup_to")).toBe("2026-11-16T18:00:00.000Z");
  await page
    .getByRole("button", { name: "Clear Filters", exact: true })
    .click();
  await expect
    .poll(() => new URL(s.lastList).searchParams.has("search"))
    .toBe(false);
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Active", exact: true }).click();
  await page.getByLabel("Pickup window", { exact: true }).selectOption("today");
  await page
    .getByRole("button", { name: "Search reservations", exact: true })
    .click();
  await expect
    .poll(() => new URL(s.lastList).searchParams.get("filter"))
    .toBe("today");
  expect(new URL(s.lastList).searchParams.get("status")).toBe("reserved");
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByLabel("Pickup window", { exact: true })).toHaveValue(
    "all",
  );
  await expect(
    page
      .getByLabel("Pickup window", { exact: true })
      .locator('option[value="today"]'),
  ).toHaveJSProperty("disabled", true);
  await expect
    .poll(() => new URL(s.lastList).searchParams.get("filter"))
    .toBe("history");
});
test("Phase8F C details show snapshots, current cross-date pickup and only real lifecycle timestamps", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 768 });
  const s = await setup(page);
  s.claim = { ...s.claim, pickup_end: "2026-11-16T05:24:00Z" };
  await page.goto("/seller/reservations/81001");
  await expect(
    page.getByRole("heading", { name: "Reservation Details", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sf-details-grid")).toContainText("BDT 40.20");
  await expect(page.locator(".sf-details-grid")).toContainText("Nov 16, 2026");
  await expect(page.locator(".sf-timeline li")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Cancel Reservation", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Manage food post", exact: true }),
  ).toHaveAttribute("href", "/seller/edit/97001");
  await shot(page, "C-details");
  s.failDetail = true;
  await page.goto("/seller/reservations/99999");
  await expect(
    page.getByRole("heading", { name: "Reservation unavailable", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: food.title, exact: true }),
  ).toHaveCount(0);
  expect(s.collectCalls).toBe(0);
});
test("Phase8F D and E valid OTP verifies without collecting; handover requires explicit second confirmation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 768 });
  const s = await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  await expect(
    page.getByLabel("Six-digit pickup code", { exact: true }),
  ).toBeVisible();
  await shot(page, "D-verification");
  let release = () => {};
  s.verifyWait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page
    .getByLabel("Six-digit pickup code", { exact: true })
    .fill("731086");
  await shot(page, "D-entering");
  await page
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Verifying pickup…", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: resolve(out, "D-verifying.png") });
  release();
  await expect(
    page.getByRole("heading", { name: "Pickup Verified", exact: true }),
  ).toBeVisible();
  expect(s.claim.status).toBe("reserved");
  expect(s.collectCalls).toBe(0);
  expect(s.lastVerify).toEqual({ otp: "731086" });
  await shot(page, "D-verified");
  await page
    .getByRole("button", { name: "Continue to handover", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Confirm handover", exact: true }),
  ).toBeEnabled();
  await shot(page, "E-handover");
  await page
    .getByRole("button", { name: "Confirm handover", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Confirm Food Handover?",
    exact: true,
  });
  await expect(dialog).toContainText("all 2 portions");
  await shot(page, "E-confirmation");
  expect(s.collectCalls).toBe(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Confirm handover", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Confirm handover", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Yes, confirm handover", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Food Handed Over Successfully!",
      exact: true,
    }),
  ).toBeVisible();
  expect(s.collectCalls).toBe(1);
  expect(s.lastCollect).toEqual({ confirmation: "p".repeat(43) });
  expect(s.claim.quantity).toBe(2);
  await expect(page.locator(".sf-handover-success")).toContainText("Collected");
  await shot(page, "E-success");
  await expect(
    page.getByRole("button", { name: "Yes, confirm handover", exact: true }),
  ).toHaveCount(0);
});
test("Phase8F invalid attempts are backend-authoritative and shared across OTP and QR methods", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 768 });
  const s = await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  for (let i = 0; i < 5; i++) {
    if (i)
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
    await page
      .getByLabel("Six-digit pickup code", { exact: true })
      .fill("000000");
    await page
      .getByRole("button", { name: "Verify pickup", exact: true })
      .click();
    if (i < 4) {
      await expect(
        page.getByRole("heading", { name: "Invalid pickup code", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".sf-invalid")).toContainText(
        `Attempts: ${i + 1} of 5`,
      );
      if (i === 0) await shot(page, "D-invalid");
    }
  }
  await expect(
    page.getByRole("heading", {
      name: "Verification temporarily locked",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".sf-locked")).toContainText("15:00");
  const until = s.claim.verification_locked_until;
  await shot(page, "D-locked");
  await page.getByRole("button", { name: "Scan QR", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Verification temporarily locked",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verify pickup", exact: true }),
  ).toHaveCount(0);
  expect(s.verifyCalls).toBe(5);
  expect(s.collectCalls).toBe(0);
  expect(s.claim.verification_locked_until).toBe(until);
});
test("Phase8F camera denied/unavailable states preserve manual fallback and QR verification is separate from handover", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  await page.getByRole("button", { name: "Scan QR", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(globalThis, "BarcodeDetector", {
      configurable: true,
      value: class {
        async detect() {
          return [];
        }
      },
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        throw new DOMException("Permission denied", "NotAllowedError");
      },
    });
  });
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(page.locator(".sf-main [role=alert]")).toContainText(
    "Unable to access the camera",
  );
  await expect(
    page.getByLabel("QR camera preview", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Enter OTP", exact: true }).click();
  await expect(
    page.getByLabel("Six-digit pickup code", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Scan QR", exact: true }).click();
  await page.evaluate(() =>
    Object.defineProperty(globalThis, "BarcodeDetector", {
      configurable: true,
      value: undefined,
    }),
  );
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(page.locator(".sf-main [role=alert]")).toContainText(
    "Camera QR scanning is unavailable",
  );
  await page
    .getByLabel("QR credential", { exact: true })
    .fill("lastbite:pickup:v1:81001:synthetic-ui-only");
  await page
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pickup Verified", exact: true }),
  ).toBeVisible();
  expect(s.lastVerify).toEqual({
    qr: "lastbite:pickup:v1:81001:synthetic-ui-only",
  });
  expect(s.collectCalls).toBe(0);
});
test("Phase8F scanner stops synthetic camera tracks on close and on navigation", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  await page.evaluate(() => {
    const w = window as unknown as {
      stoppedTracks: number;
      createdTracks: number;
    };
    w.stoppedTracks = 0;
    w.createdTracks = 0;
    Object.defineProperty(globalThis, "BarcodeDetector", {
      configurable: true,
      value: class {
        async detect() {
          return [];
        }
      },
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        canvas.getContext("2d")!.fillRect(0, 0, 320, 240);
        const stream = canvas.captureStream(1);
        for (const track of stream.getTracks()) {
          w.createdTracks++;
          const original = track.stop.bind(track);
          track.stop = () => {
            w.stoppedTracks++;
            original();
          };
        }
        return stream;
      },
    });
  });
  await page.getByRole("button", { name: "Scan QR", exact: true }).click();
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(page.getByText(/Scanning live\./)).toBeVisible();
  await shot(page, "D-scanner");
  await page.getByRole("button", { name: "Stop camera", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              stoppedTracks: number;
              createdTracks: number;
            }
          ).stoppedTracks,
      ),
    )
    .toBe(
      await page.evaluate(
        () => (window as unknown as { createdTracks: number }).createdTracks,
      ),
    );
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(page.getByText(/Scanning live\./)).toBeVisible();
  await page
    .getByRole("link", { name: "Back to reservation", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              stoppedTracks: number;
              createdTracks: number;
            }
          ).stoppedTracks,
      ),
    )
    .toBe(
      await page.evaluate(
        () => (window as unknown as { createdTracks: number }).createdTracks,
      ),
    );
});
test("Phase8F proof expiry and terminal windows cannot trigger collection", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  await enterValid(page);
  await page.clock.setFixedTime(new Date(Date.parse(fixed) + 301000));
  await expect(
    page.getByRole("button", { name: "Continue to handover", exact: true }),
  ).toBeDisabled();
  expect(s.collectCalls).toBe(0);
  s.claim = { ...s.claim, status: "collected", collected_at: fixed };
  await page.goto("/seller/reservations/81001/verify");
  await expect(
    page.getByText("This reservation cannot be verified or collected again.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verify pickup", exact: true }),
  ).toHaveCount(0);
  s.claim = { ...sample(), pickup_end: "2026-11-14T08:00:00Z" };
  await page.goto("/seller/reservations/81001/verify");
  await expect(page.getByText(/The pickup window has ended/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verify pickup", exact: true }),
  ).toHaveCount(0);
});
test("Phase8F ambiguous handover reconciles a confirmed Collected record without replaying POST", async ({
  page,
}) => {
  const s = await setup(page);
  s.loseCollect = true;
  await page.goto("/seller/reservations/81001/verify");
  await enterValid(page);
  await page
    .getByRole("button", { name: "Continue to handover", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm handover", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Yes, confirm handover", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Food Handed Over Successfully!",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator("[role=status]")).toContainText(
    "Collection is confirmed",
  );
  expect(s.collectCalls).toBe(1);
  await expect(
    page.getByRole("button", { name: "Confirm handover", exact: true }),
  ).toHaveCount(0);
});
test("Phase8F verification offline errors never show success or collection", async ({
  page,
}) => {
  const s = await setup(page);
  s.failVerify = true;
  await page.goto("/seller/reservations/81001/verify");
  await page
    .getByLabel("Six-digit pickup code", { exact: true })
    .fill("731086");
  await page
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await expect(page.locator(".sf-main [role=alert]")).toContainText(
    "Unable to connect",
  );
  await expect(
    page.getByRole("heading", { name: "Pickup Verified", exact: true }),
  ).toHaveCount(0);
  expect(s.collectCalls).toBe(0);
  expect(s.claim.status).toBe("reserved");
});
test("Phase8F mobile navigation and portrait/landscape/reflow have no horizontal overflow", async ({
  page,
}) => {
  await setup(page);
  for (const size of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 576, height: 768 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/seller/reservations/81001/verify");
    await expect(
      page.getByRole("heading", { name: "Pickup Verification", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(page.locator(".bottom-nav")).not.toBeVisible();
    const menu = page.getByRole("button", {
      name: "Open Seller navigation",
      exact: true,
    });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.locator("#sf-sidebar")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#sf-sidebar")).not.toBeVisible();
    await page.getByLabel("Six-digit pickup code", { exact: true }).focus();
    await expect(
      page.getByLabel("Six-digit pickup code", { exact: true }),
    ).toBeFocused();
  }
});

test("Phase8F scanner ignores a late decoded result after close and a fresh scan never auto-verifies", async ({
  page,
}) => {
  const s = await setup(page);
  await page.goto("/seller/reservations/81001/verify");
  await page.evaluate(() => {
    const w = window as unknown as {
      delayScan: boolean;
      releaseQr?: () => void;
      created: number;
      stopped: number;
    };
    w.delayScan = true;
    w.created = 0;
    w.stopped = 0;
    Object.defineProperty(globalThis, "BarcodeDetector", {
      configurable: true,
      value: class {
        async detect() {
          if (w.delayScan)
            return await new Promise<{ rawValue: string }[]>((resolve) => {
              w.releaseQr = () =>
                resolve([
                  { rawValue: "lastbite:pickup:v1:81001:synthetic-ui-only" },
                ]);
            });
          return [{ rawValue: "lastbite:pickup:v1:81001:synthetic-ui-only" }];
        }
      },
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        canvas.getContext("2d")!.fillRect(0, 0, 320, 240);
        const stream = canvas.captureStream(1);
        for (const track of stream.getTracks()) {
          w.created++;
          const stop = track.stop.bind(track);
          track.stop = () => {
            w.stopped++;
            stop();
          };
        }
        return stream;
      },
    });
  });
  await page.getByRole("button", { name: "Scan QR", exact: true }).click();
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      typeof (window as unknown as { releaseQr?: () => void }).releaseQr ===
      "function",
  );
  await page.getByRole("button", { name: "Stop camera", exact: true }).click();
  await page.evaluate(() =>
    (window as unknown as { releaseQr: () => void }).releaseQr(),
  );
  await expect(page.getByLabel("QR credential", { exact: true })).toHaveValue(
    "",
  );
  await page.evaluate(() => {
    (window as unknown as { delayScan: boolean }).delayScan = false;
  });
  await page
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(page.getByLabel("QR credential", { exact: true })).toHaveValue(
    "lastbite:pickup:v1:81001:synthetic-ui-only",
  );
  await expect(
    page.getByLabel("QR camera preview", { exact: true }),
  ).toHaveCount(0);
  expect(s.verifyCalls).toBe(0);
  expect(s.collectCalls).toBe(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const w = window as unknown as { created: number; stopped: number };
        return w.created - w.stopped;
      }),
    )
    .toBe(0);
  await page
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pickup Verified", exact: true }),
  ).toBeVisible();
  expect(s.verifyCalls).toBe(1);
  expect(s.collectCalls).toBe(0);
});
