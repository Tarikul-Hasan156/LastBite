import { test, expect, type Page } from "@playwright/test";
function validPDF() {
  const parts = ["%PDF-1.4\n"];
  const offsets = [0];
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>",
    "<< /Length 0 >>\nstream\n\nendstream",
  ];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(parts.join("")));
    parts.push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }
  const start = Buffer.byteLength(parts.join(""));
  parts.push(
    `xref\n0 5\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((x) => String(x).padStart(10, "0") + " 00000 n \n")
      .join("")}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`,
  );
  return Buffer.from(parts.join(""));
}
const app = {
  user_id: "881",
  name: "Synthetic KYC Seller",
  email: "kyc-fixture@example.test",
  shop_name: "Synthetic KYC Shop",
  address: "Synthetic address",
  city: "Dhaka",
  area: "Dhanmondi",
  verification_status: "pending",
  documents: [
    {
      id: "31",
      document_type: "nid",
      mime_type: "image/png",
      size_bytes: 68,
      download_url: "/api/v1/admin/sellers/881/documents/31",
    },
    {
      id: "32",
      document_type: "trade_license",
      mime_type: "application/pdf",
      size_bytes: 40,
      download_url: "/api/v1/admin/sellers/881/documents/32",
    },
  ],
};
async function setup(page: Page) {
  await page.route("**/api/v1/admin/users/881/history?*", (r) =>
    r.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.route("**/api/v1/me", (r) =>
    r.fulfill({
      json: {
        user: {
          id: 99,
          name: "Synthetic Admin",
          role: "admin",
          email_verified: true,
          verified: true,
        },
      },
    }),
  );
  await page.route("**/api/v1/admin/sellers?*", (r) =>
    r.fulfill({ json: { items: [app], total: 1 } }),
  );
  await page.route("**/api/v1/admin/sellers/881", (r) =>
    r.fulfill({ json: { application: app } }),
  );
  await page.route("**/api/v1/admin/sellers/881/documents/*", (r) => {
    const pdf = new URL(r.request().url()).pathname.endsWith("32");
    return r.fulfill({
      contentType: pdf ? "application/pdf" : "image/png",
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `${new URL(r.request().url()).searchParams.has("preview") ? "inline" : "attachment"}; filename="verification-document-${pdf ? "32.pdf" : "31.png"}"`,
      },
      body: pdf
        ? validPDF()
        : Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6z1kAAAAASUVORK5CYII=",
            "base64",
          ),
    });
  });
  await page.goto("/admin/verification");
  await page
    .getByRole("button", { name: "Review application", exact: true })
    .click();
}
test("private KYC image preview, explicit download, full-size and decision confirmation", async ({
  page,
}) => {
  let downloads = 0;
  page.on("download", () => downloads++);
  await setup(page);
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await expect(
    modal.getByRole("heading", { name: "Seller information" }),
  ).toBeVisible();
  await expect(modal.getByLabel("Rejection reason")).toBeVisible();
  await expect(
    modal.getByRole("img", { name: "Private Seller verification document" }),
  ).toBeVisible();
  expect(downloads).toBe(0);
  await modal
    .getByRole("button", { name: "View full size", exact: true })
    .click();
  await expect(
    modal.getByRole("button", { name: "Exit full size" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await modal.getByRole("link", { name: "Download", exact: true }).click();
  expect((await download).suggestedFilename()).toBe(
    "verification-document-31.png",
  );
  await expect(
    modal.getByRole("button", { name: "Reject application" }),
  ).toBeDisabled();
  await modal.getByLabel("Rejection reason").fill("Synthetic reason");
  await modal.getByRole("button", { name: "Reject application" }).click();
  await expect(
    modal.getByRole("button", { name: "Confirm rejection" }),
  ).toBeVisible();
  await modal.getByRole("button", { name: "Cancel decision" }).click();
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review application", exact: true }),
  ).toBeFocused();
});
test("PDF selection uses a restricted inline viewer without automatic download", async ({
  page,
}) => {
  let downloads = 0;
  page.on("download", () => downloads++);
  await setup(page);
  await page.getByRole("button", { name: /Review trade license/ }).click();
  await expect(
    page.getByRole("img", { name: "Private PDF document preview, page 1" }),
  ).toBeVisible();
  await expect(page.getByText("Page 1 of 1", { exact: true })).toBeVisible();
  expect(downloads).toBe(0);
  await expect(page.locator("iframe, object, embed")).toHaveCount(0);
});
test("unavailable and invalid KYC show errors and narrow/high-zoom modal stays contained", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await setup(page);
  await page.locator("html").evaluate((e) => {
    e.style.fontSize = "200%";
  });
  const modal = page.getByRole("dialog");
  const box = await modal.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(375);
  expect(box!.height).toBeLessThanOrEqual(700);
  await modal.getByLabel("Rejection reason").focus();
  await expect(modal.getByLabel("Rejection reason")).toBeFocused();
  await page.route("**/api/v1/admin/sellers/881/documents/32?preview=1", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<script>throw Error('unsafe')</script>",
    }),
  );
  await page.getByRole("button", { name: /Review trade license/ }).click();
  await expect(modal.getByRole("alert")).toContainText(
    "Unsupported document format",
  );
  await expect(modal.locator("iframe")).toHaveCount(0);
  await page.route("**/api/v1/admin/sellers/881/documents/31?preview=1", (r) =>
    r.fulfill({ status: 404, json: { error: { code: "NOT_FOUND" } } }),
  );
  await page.getByRole("button", { name: /Review nid/ }).click();
  await expect(modal.getByRole("alert")).toContainText("Unable to load");
});
test("private preview loading, corrupt PDF and object URL cleanup", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = URL.revokeObjectURL;
    Object.defineProperty(globalThis, "kycRevokedCount", {
      value: 0,
      writable: true,
    });
    URL.revokeObjectURL = function (url) {
      Reflect.set(
        globalThis,
        "kycRevokedCount",
        Reflect.get(globalThis, "kycRevokedCount") + 1,
      );
      return original.call(URL, url);
    };
  });
  await setup(page);
  await expect(
    page.getByRole("img", { name: "Private Seller verification document" }),
  ).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/v1/admin/sellers/881/documents/32?preview=1",
    async (r) => {
      await gate;
      await r.fulfill({
        contentType: "application/pdf",
        body: Buffer.from("%PDF-1.4\ncorrupt"),
      });
    },
  );
  await page.getByRole("button", { name: /Review trade license/ }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Loading private document" }),
  ).toBeVisible();
  release();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "This PDF could not be displayed",
  );
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(() => Reflect.get(globalThis, "kycRevokedCount")))
    .toBeGreaterThanOrEqual(2);
});
