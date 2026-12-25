import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
test.setTimeout(120000);
const origin = process.env.LASTBITE_E2E_URL || "http://localhost:3001";
const password = "test-password-strong";
async function mutation(
  page: Page,
  path: string,
  data: unknown,
  method = "POST",
) {
  const csrf = (await (await page.request.get("/api/v1/auth/csrf")).json())
    .csrf_token;
  return page.request.fetch("/api/v1" + path, {
    method,
    headers: { Origin: origin, "X-CSRF-Token": csrf },
    data,
  });
}
async function verifyEmail(
  page: Page,
  request: APIRequestContext,
  email: string,
) {
  let id = "";
  await expect
    .poll(
      async () => {
        const data = await (
          await request.get(
            "http://127.0.0.1:8025/api/v1/search?query=" +
              encodeURIComponent("to:" + email),
          )
        ).json();
        id =
          data.messages.find((m: { ID: string; To: { Address: string }[] }) =>
            m.To.some((t) => t.Address === email),
          )?.ID || "";
        return Boolean(id);
      },
      { timeout: 20000 },
    )
    .toBe(true);
  const emailData = await (
    await request.get("http://127.0.0.1:8025/api/v1/message/" + id)
  ).json();
  const link = emailData.Text.match(
    /https?:\/\/[^\s]+\/verify-email#token=[A-Za-z0-9_-]+/,
  )?.[0];
  if (!link) throw Error("Verification message missing");
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
  const r = await mutation(page, "/auth/email/verify", { token });
  expect([200, 400].includes(r.status())).toBe(true);
}
async function signIn(page: Page, email: string, admin = false) {
  const r = await mutation(page, admin ? "/admin/auth/login" : "/auth/login", {
    identifier: email,
    password: admin ? "isolated-phase3-admin-only" : password,
  });
  expect(r.ok()).toBe(true);
}
function openTestPickup(postID: string) {
  if (origin !== "http://localhost:3001" || !/^\d+$/.test(postID))
    throw Error("Refusing non-isolated fixture target");
  const container = process.env.LASTBITE_E2E_MYSQL_CONTAINER;
  if (container && !/^[a-f0-9]{12,64}$/.test(container))
    throw Error("Invalid isolated CI container ID");
  const dockerPrefix = container
    ? ["exec", "-i", container]
    : [
        "compose",
        "-f",
        "../backend/compose.test.yml",
        "exec",
        "-T",
        "mysql-test",
      ];
  execFileSync(
    "docker",
    [
      ...dockerPrefix,
      "mysql",
      "-uroot",
      "-plastbite-isolated-test-only",
      "lastbite_schema_test",
      "-e",
      `UPDATE posts SET pickup_start=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,pickup_end=UTC_TIMESTAMP(3)+INTERVAL 2 HOUR,version=version+1 WHERE id=${postID} AND title LIKE 'Phase Four Browser%' AND NOT EXISTS(SELECT 1 FROM claims WHERE post_id=${postID});`,
    ],
    { stdio: "pipe", timeout: 15000 },
  );
}
test("real Consumer reservation, manual and QR pickup, explicit handover, cancellation and ticket layout", async ({
  page,
  browser,
  request,
}) => {
  test.skip(
    origin !== "http://localhost:3001",
    "This scenario requires the isolated test backend, never the native application database.",
  );
  page.setDefaultTimeout(10000);
  const tag = Date.now() + "-" + Math.random().toString(36).slice(2, 7);
  const sellerEmail = "phase4-seller-" + tag + "@example.test";
  const consumerEmail = "phase4-consumer-" + tag + "@example.test";
  const sellerContext = await browser.newContext({ baseURL: origin });
  const seller = await sellerContext.newPage();
  await seller.goto("/register");
  let csrf = (await (await seller.request.get("/api/v1/auth/csrf")).json())
    .csrf_token;
  const registration = await seller.request.post(
    "/api/v1/auth/register/seller",
    {
      headers: { Origin: origin, "X-CSRF-Token": csrf },
      multipart: {
        name: "Phase Four Seller",
        email: sellerEmail,
        password,
        shop_name: "Phase Four Shop",
        address: "Test pickup address",
        document_type: "trade_license",
        document: {
          name: "proof.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.4\nTest-only document\n%%EOF"),
        },
      },
    },
  );
  expect(registration.status()).toBe(202);
  await verifyEmail(seller, request, sellerEmail);
  await signIn(seller, sellerEmail);
  let r = await mutation(
    seller,
    "/seller/profile",
    {
      shop_name: "Phase Four Shop",
      address: "Test pickup address",
      city: "Dhaka",
      area: "Dhanmondi",
      shop_phone: "",
    },
    "PUT",
  );
  expect(r.ok()).toBe(true);
  const own = (
    await (await seller.request.get("/api/v1/seller/profile")).json()
  ).profile.user_id;
  const adminContext = await browser.newContext({ baseURL: origin });
  const admin = await adminContext.newPage();
  await admin.goto("/admin/login");
  await signIn(admin, "phase3-admin@example.test", true);
  r = await mutation(admin, "/admin/sellers/" + own + "/approve", {});
  expect(r.ok()).toBe(true);
  const title = "Phase Four Browser " + tag;
  const input = {
    title,
    description: "Browser integration food",
    category: "bakery",
    post_type: "sell",
    unit_price: "20.10",
    total_quantity: 6,
    max_per_user: 5,
    pickup_start: new Date(Date.now() + 2 * 3600000).toISOString(),
    pickup_end: new Date(Date.now() + 4 * 3600000).toISOString(),
    storage_type: "room_temp",
    consume_within_hours: 12,
    ingredients: "Flour",
    allergens: ["Wheat"],
  };
  r = await mutation(seller, "/seller/posts", input);
  expect(r.status()).toBe(201);
  let post = (await r.json()).post;
  csrf = (await (await seller.request.get("/api/v1/auth/csrf")).json())
    .csrf_token;
  r = await seller.request.post("/api/v1/seller/posts/" + post.id + "/images", {
    headers: { Origin: origin, "X-CSRF-Token": csrf },
    multipart: {
      version: String(post.version),
      image: {
        name: "bread.jpg",
        mimeType: "image/jpeg",
        buffer: readFileSync("public/food/bread.jpg"),
      },
    },
  });
  expect(r.status()).toBe(201);
  post = (await r.json()).post;
  r = await mutation(
    seller,
    "/seller/posts/" + post.id,
    { ...input, status: "live", version: post.version },
    "PUT",
  );
  expect(r.ok()).toBe(true);
  post = (await r.json()).post;
  // Isolated fixture clock positioning BEFORE any reservation; no earlier-edit policy is exercised.
  openTestPickup(post.id);
  await page.goto("/register");
  r = await mutation(page, "/auth/register/consumer", {
    name: "Phase Four Consumer",
    email: consumerEmail,
    password,
  });
  expect(r.status()).toBe(202);
  await verifyEmail(page, request, consumerEmail);
  await signIn(page, consumerEmail);
  async function reserve(qty: number, loseFirstResponse = false) {
    await page.goto("/food/" + post.id);
    await page.getByLabel("Quantity", { exact: true }).fill(String(qty));
    await page
      .getByRole("button", { name: "Reserve food", exact: true })
      .click();
    const claimURL = "**/api/v1/posts/" + post.id + "/claims";
    if (loseFirstResponse)
      await page.route(claimURL, async (route) => {
        await route.fetch();
        await route.abort("failed");
        await page.unroute(claimURL);
      });
    await page
      .getByRole("button", { name: "Confirm reservation", exact: true })
      .click();
    if (loseFirstResponse) {
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
        "Unable to connect",
      );
      await page
        .getByRole("button", { name: "Confirm reservation", exact: true })
        .click();
    }
    if (!loseFirstResponse) {
      await expect(
        page.getByRole("dialog", { name: "Reservation confirmed" }),
      ).toBeVisible();
      await page
        .getByRole("link", { name: "View pickup ticket", exact: true })
        .click();
    }
    await expect(page).toHaveURL(/\/ticket\/\d+$/);
    await expect(page.getByLabel("Pickup code", { exact: true })).toBeVisible();
    const id = page.url().split("/").at(-1)!;
    const data = await (
      await page.request.get("/api/v1/consumer/claims/" + id)
    ).json();
    return data.claim;
  }
  const claim = await reserve(2, true);
  await seller.goto("/seller");
  await expect(
    seller.getByRole("heading", {
      name: "Today’s pickup workload",
      exact: true,
    }),
  ).toBeVisible();
  const todayResponse = await seller.request.get("/api/v1/seller/today");
  expect(todayResponse.ok()).toBe(true);
  const todaySummary = await todayResponse.json();
  await expect(
    seller
      .locator(".panel")
      .filter({
        has: seller.getByRole("heading", {
          name: "Today’s pickup workload",
          exact: true,
        }),
      })
      .first(),
  ).toContainText(`${todaySummary.reserved}`);
  const ownClaims = await (
    await page.request.get("/api/v1/consumer/claims")
  ).json();
  expect(
    ownClaims.items.filter((c: { post_id: string }) => c.post_id === post.id)
      .length === 1,
  ).toBe(true);
  expect(claim.total_price === "40.20").toBe(true);
  await expect(page.locator(".ticket-food")).toContainText("BDT 40.20");
  await seller.goto("/seller/edit/" + post.id);
  for (let step = 0; step < 3; step++)
    await seller
      .getByRole("button", {
        name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
      })
      .click();
  const earlier = new Date(Date.parse(claim.pickup_start) + 6 * 3600000 - 60000)
    .toISOString()
    .slice(0, 16);
  await seller
    .getByLabel("Pickup starts (Dhaka)", { exact: true })
    .fill(earlier);
  seller.once("dialog", (dialog) => dialog.accept());
  await seller
    .getByRole("button", { name: "Save changes", exact: true })
    .last()
    .click();
  await expect(seller.locator(".form-error[role=alert]")).toHaveText(
    "This pickup time cannot be moved earlier because customers have already reserved this food.",
  );
  const unchanged = (
    await (await page.request.get("/api/v1/consumer/claims/" + claim.id)).json()
  ).claim;
  expect(
    unchanged.status === "reserved" &&
      unchanged.pickup_start === claim.pickup_start &&
      unchanged.pickup_end === claim.pickup_end,
  ).toBe(true);
  // Saving untouched datetime-local fields must retain the stored seconds/milliseconds.
  await seller.goto("/seller/edit/" + post.id);
  seller.once("dialog", (dialog) => dialog.accept());
  const saved = seller.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/seller/posts/" + post.id) &&
      response.request().method() === "PUT",
  );
  await seller
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  const saveResponse = await saved;
  expect(saveResponse.ok()).toBe(true);
  const sent = saveResponse.request().postDataJSON();
  expect(
    sent.pickup_start === claim.pickup_start &&
      sent.pickup_end === claim.pickup_end,
  ).toBe(true);
  await seller.goto("/seller/orders");
  await seller
    .locator(".manage-post")
    .filter({ hasText: title })
    .getByRole("link", { name: "View Details", exact: true })
    .click();
  await seller
    .getByRole("link", {
      name: "Verify Pickup (Scan QR / Enter Code)",
      exact: true,
    })
    .click();
  await seller
    .getByLabel("Six-digit pickup code", { exact: true })
    .fill(claim.pickup_code);
  await seller
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await seller
    .getByRole("button", { name: "Continue to handover", exact: true })
    .click();
  await expect(
    seller.getByRole("button", { name: "Confirm handover", exact: true }),
  ).toBeVisible();
  let stored = (
    await (await page.request.get("/api/v1/consumer/claims/" + claim.id)).json()
  ).claim;
  expect(stored.status === "reserved").toBe(true);
  await seller
    .getByRole("button", { name: "Confirm handover", exact: true })
    .click();
  await seller
    .getByRole("button", { name: "Yes, confirm handover", exact: true })
    .click();
  await expect(
    seller.getByRole("heading", {
      name: "Food Handed Over Successfully!",
      exact: true,
    }),
  ).toBeVisible();
  await seller
    .getByRole("link", { name: "Back to Seller Orders", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(page.locator(".ticket-top .status")).toHaveText("Collected");
  expect(
    (
      await (
        await page.request.get("/api/v1/consumer/claims/" + claim.id)
      ).json()
    ).claim.pickup_code === undefined,
  ).toBe(true);
  // Phase 5 private collected-order reviews: accessible stars and safe text rendering.
  await page.getByRole("link", { name: "Write a review", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Write a Review",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("radio", { name: "1 out of 5 stars", exact: true })
    .focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("radio", { name: "2 out of 5 stars", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("radio", { name: "5 out of 5 stars", exact: true })
    .check();
  const reviewText = '<img src=x onerror="window.reviewInjected=true">';
  await page
    .getByLabel("Share optional feedback", { exact: true })
    .fill(reviewText);
  await page
    .getByRole("button", { name: "Submit review", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your review", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".review-body").filter({ hasText: reviewText }),
  ).toBeVisible();
  await expect(page.locator(".review-body img")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Submit review", exact: true }),
  ).toHaveCount(0);
  const ownReview = await (
    await page.request.get("/api/v1/consumer/claims/" + claim.id + "/review")
  ).json();
  expect(ownReview.eligible === false && ownReview.review.rating === 5).toBe(
    true,
  );
  const duplicateReview = await mutation(
    page,
    "/consumer/claims/" + claim.id + "/review",
    { rating: 1, body: "replacement" },
  );
  expect(duplicateReview.status()).toBe(409);
  const consumerID = (await (await page.request.get("/api/v1/me")).json()).user
    .id;
  await admin.goto("/admin/users");
  await admin
    .getByLabel("Account role", { exact: true })
    .selectOption("consumer");
  await admin
    .getByLabel("Search accounts", { exact: true })
    .fill(consumerEmail);
  await admin.getByRole("button", { name: "Search", exact: true }).click();
  const accountRow = admin
    .locator(".aj-user-row")
    .filter({ hasText: consumerEmail });
  await accountRow
    .getByRole("button", { name: "View details", exact: true })
    .click();
  await admin
    .getByRole("button", { name: "Issue warning", exact: true })
    .click();
  await admin
    .getByLabel("Warning reason", { exact: true })
    .fill("Please follow pickup instructions.");
  await admin
    .getByRole("button", { name: "Record warning", exact: true })
    .click();
  await expect(
    admin.getByText("Warning recorded. The account status is unchanged.", {
      exact: true,
    }),
  ).toBeVisible();
  const history = await (
    await admin.request.get("/api/v1/admin/users/" + consumerID + "/history")
  ).json();
  expect(
    history.items.some((a: { action: string }) => a.action === "user_warning"),
  ).toBe(true);
  expect((await page.request.get("/api/v1/me")).ok()).toBe(true);
  const cancelled = await reserve(1);
  page.on("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Cancel reservation", exact: true })
    .click();
  await expect(page.locator(".ticket-top .status")).toHaveText(
    "Cancelled by Consumer",
  );
  stored = (
    await (
      await page.request.get("/api/v1/consumer/claims/" + cancelled.id)
    ).json()
  ).claim;
  expect(stored.status === "cancelled").toBe(true);
  const qrClaim = await reserve(1);
  await seller.goto("/seller/collect");
  await seller
    .locator(".manage-post")
    .filter({ hasText: title })
    .getByRole("link", { name: "Verify pickup", exact: true })
    .click();
  await seller.getByRole("button", { name: "Scan QR", exact: true }).click();
  // Headless feature/permission simulations; these are not physical-camera tests.
  await seller.evaluate(() => {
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
  await seller
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(seller.locator(".sf-main [role=alert]")).toHaveText(
    "Unable to access the camera. Enter the manual pickup code instead.",
  );
  await seller.getByRole("button", { name: "Enter OTP", exact: true }).click();
  await expect(
    seller.getByLabel("QR camera preview", { exact: true }),
  ).toHaveCount(0);
  await seller.getByRole("button", { name: "Scan QR", exact: true }).click();
  await seller.evaluate(() =>
    Object.defineProperty(globalThis, "BarcodeDetector", {
      configurable: true,
      value: undefined,
    }),
  );
  await seller
    .getByRole("button", { name: "Scan QR with camera", exact: true })
    .click();
  await expect(seller.locator(".sf-main [role=alert]")).toHaveText(
    "Camera QR scanning is unavailable. Enter the manual pickup code instead.",
  );
  await expect(
    seller.getByLabel("QR camera preview", { exact: true }),
  ).toHaveCount(0);
  await seller
    .getByLabel("QR credential", { exact: true })
    .fill(qrClaim.qr_value);
  await seller
    .getByRole("button", { name: "Verify pickup", exact: true })
    .click();
  await seller
    .getByRole("button", { name: "Continue to handover", exact: true })
    .click();
  await expect(
    seller.getByRole("button", { name: "Confirm handover", exact: true }),
  ).toBeVisible();
  await seller
    .getByRole("button", { name: "Confirm handover", exact: true })
    .click();
  await seller
    .getByRole("button", { name: "Yes, confirm handover", exact: true })
    .click();
  await expect(
    seller.getByRole("heading", {
      name: "Food Handed Over Successfully!",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(page.locator(".ticket-top .status")).toHaveText("Collected");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const before = await page.locator("html").getAttribute("data-theme");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme",
    before || "",
  );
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
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Account status", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Please follow pickup instructions.", { exact: true }),
  ).toBeVisible();
  await page.goto("/food/" + post.id);
  const publicReviews = page.getByRole("region", { name: "Seller reviews" });
  await expect(
    publicReviews.getByText("5.0 / 5 · 1 reviews", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Report Seller", exact: true })
    .click();
  await page.getByRole("radio", { name: "Other", exact: true }).check();
  await page
    .getByLabel("Comments (optional)", { exact: true })
    .fill("Seller concern " + tag);
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(
    page.getByText(
      "Your report has been received and will be reviewed by the LastBite team.",
      { exact: true },
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Report food post", exact: true })
    .click();
  const reportReason = "Browser concern " + tag;
  await page.getByRole("radio", { name: "Other", exact: true }).check();
  await page
    .getByLabel("Comments (optional)", { exact: true })
    .fill(reportReason);
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(
    page.getByText(
      "Your report has been received and will be reviewed by the LastBite team.",
      { exact: true },
    ),
  ).toBeVisible();
  const duplicateReport = await mutation(page, "/reports", {
    target_type: "post",
    target_id: post.id,
    reason: reportReason,
  });
  expect(duplicateReport.status()).toBe(409);
  const reports = await (
    await admin.request.get("/api/v1/admin/reports?status=open&limit=50")
  ).json();
  const fixtureReport = reports.items.find(
    (v: { reason: string }) => v.reason === "Other: " + reportReason,
  );
  expect(Boolean(fixtureReport)).toBe(true);
  await admin.goto("/admin/reviews");
  const reviewRow = admin.locator("article").filter({
    has: admin.getByText(`Seller #${post.seller_id} · Claim #${claim.id}`, {
      exact: true,
    }),
  });
  await reviewRow
    .getByRole("button", { name: "Inspect review", exact: true })
    .click();
  await admin
    .getByLabel("Moderation reason", { exact: true })
    .fill("Reviewed inappropriate test feedback");
  await admin.getByRole("button", { name: "Hide review", exact: true }).click();
  await expect(
    admin.getByText("Review hidden. Public ratings have been updated.", {
      exact: true,
    }),
  ).toBeVisible();
  const ratings = await (
    await page.request.get("/api/v1/sellers/" + post.seller_id + "/reviews")
  ).json();
  expect(ratings.total).toBe(0);
  expect(ratings.average).toBe(null);
  const publicPost = await (
    await page.request.get("/api/v1/posts/" + post.id)
  ).json();
  expect(publicPost.post.rating).toBe(null);
  expect(publicPost.post.review_count).toBe(0);
  const moderationClaim = await reserve(1);
  await admin.goto("/admin/reports");
  await admin
    .locator(".manage-post")
    .filter({ hasText: fixtureReport.reason })
    .getByRole("button", { name: "Review report", exact: true })
    .click();
  await expect(
    admin
      .getByRole("region", { name: "Report details" })
      .getByRole("heading", { name: "Other: " + reportReason, exact: true }),
  ).toBeVisible();
  await admin.getByRole("button", { name: "Hide post", exact: true }).click();
  await admin
    .getByLabel("Moderation reason", { exact: true })
    .fill("Safety review with an active reservation.");
  await admin
    .getByRole("button", { name: "Confirm hide", exact: true })
    .click();
  await expect
    .poll(async () => {
      const r = await admin.request.get("/api/v1/admin/posts/" + post.id);
      return (await r.json()).post.status;
    })
    .toBe("hidden");
  await page.goto("/ticket/" + moderationClaim.id);
  await expect(page.locator(".ticket-top .status")).toHaveText(
    "Cancelled by LastBite moderation",
  );
  await expect(page.getByLabel("Pickup code", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/v1/posts/" + post.id)).status()).toBe(
    404,
  );
  await admin
    .getByRole("button", { name: "Start review", exact: true })
    .click();
  await admin
    .getByLabel("Resolution outcome", { exact: true })
    .selectOption("resolved");
  await admin
    .getByLabel("Resolution notes", { exact: true })
    .fill("Test investigation completed.");
  await admin
    .getByRole("button", { name: "Record resolution", exact: true })
    .click();
  await expect
    .poll(async () => {
      const r = await admin.request.get(
        "/api/v1/admin/reports/" + fixtureReport.id,
      );
      return (await r.json()).report.status;
    })
    .toBe("resolved");
  await admin.goto("/admin/users");
  await admin
    .getByLabel("Account role", { exact: true })
    .selectOption("consumer");
  await admin
    .getByLabel("Search accounts", { exact: true })
    .fill(consumerEmail);
  await admin.getByRole("button", { name: "Search", exact: true }).click();
  const managed = admin
    .locator(".aj-user-row")
    .filter({ hasText: consumerEmail });
  await managed
    .getByRole("button", { name: "View details", exact: true })
    .click();
  await admin
    .locator(".aj-detail")
    .getByRole("button", { name: "Suspend account", exact: true })
    .click();
  await admin
    .getByLabel("Suspension reason", { exact: true })
    .fill("Manual test review after completed reservations.");
  await admin
    .getByRole("button", { name: "Confirm suspension", exact: true })
    .click();
  await expect
    .poll(async () => (await page.request.get("/api/v1/me")).status())
    .toBe(401);
  await admin
    .locator(".aj-detail")
    .getByRole("button", { name: "Reactivate account", exact: true })
    .click();
  await admin
    .getByLabel("Reactivation reason", { exact: true })
    .fill("Manual test review completed.");
  await admin
    .getByRole("button", { name: "Confirm reactivation", exact: true })
    .click();
  await expect
    .poll(async () => {
      const r = await admin.request.get("/api/v1/admin/users/" + consumerID);
      return (await r.json()).user.status;
    })
    .toBe("active");
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
  await signIn(page, consumerEmail);
  expect((await page.request.get("/api/v1/me")).ok()).toBe(true);
  await sellerContext.close();
  await adminContext.close();
});
