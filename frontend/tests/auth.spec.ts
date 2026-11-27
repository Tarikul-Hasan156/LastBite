import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
test.setTimeout(60000);
const password = "test-password-strong";
function address(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}
async function mailLink(request: APIRequestContext, email: string) {
  let id = "";
  await expect
    .poll(
      async () => {
        const r = await request.get(
          "http://127.0.0.1:8025/api/v1/search?query=" +
            encodeURIComponent("to:" + email),
        );
        const data = (await r.json()) as {
          messages: { ID: string; To: { Address: string }[] }[];
        };
        id =
          data.messages.find((m) => m.To.some((to) => to.Address === email))
            ?.ID || "";
        return Boolean(id);
      },
      {
        timeout: 20000,
        message: "Verification email should arrive in the development inbox",
      },
    )
    .toBe(true);
  const r = await request.get("http://127.0.0.1:8025/api/v1/message/" + id);
  const data = (await r.json()) as { Text: string };
  const link = data.Text.match(
    /https?:\/\/[^\s]+\/verify-email#token=[A-Za-z0-9_-]+/,
  )?.[0];
  if (!link) throw Error("Verification link missing");
  return link;
}
async function consumer(page: Page, email: string, phone = "") {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Auth Browser");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  if (phone) await page.getByLabel("Phone number (optional)").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email", exact: true }),
  ).toBeVisible();
}
async function verify(page: Page, request: APIRequestContext, email: string) {
  const link = await mailLink(request, email);
  await page.goto(link).catch(() => {
    throw Error("Could not open verification page");
  });
  await expect(
    page.getByRole("button", { name: "Verify email", exact: true }),
  ).toBeEnabled();
  const before = await page.request.get("/api/v1/me");
  expect(before.status()).toBe(401);
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Email verified");
  return link;
}
async function login(page: Page, identifier: string) {
  await page.goto("/login");
  await page.getByLabel("Email or phone").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect
    .poll(async () => (await page.request.get("/api/v1/me")).status())
    .toBe(200);
  const session = (await (await page.request.get("/api/v1/me")).json()).user;
  expect(session.email_verified).toBe(true);
  if (session.role === "seller") {
    const profileResponse = await page.request.get("/api/v1/seller/profile");
    expect(profileResponse.ok()).toBe(true);
    const ownProfile = (await profileResponse.json()).profile;
    await expect(
      page.getByRole("banner").locator('a[href="/seller/profile"]'),
    ).toContainText(ownProfile.shop_name);
  } else {
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Auth", exact: true }),
    ).toBeVisible();
  }
}
test("consumer email verification, phone login, secure session, refresh and logout", async ({
  page,
  request,
}) => {
  const email = address("consumer");
  const phone = "017" + String(Date.now() % 100000000).padStart(8, "0");
  await consumer(page, email, phone);
  await page.goto("/login");
  await page.getByLabel("Email or phone").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".form-error")).toContainText("verify your email");
  const link = await verify(page, request, email);
  await login(page, phone);
  await page.reload();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Auth", exact: true }),
  ).toBeVisible();
  const cookies = await page.context().cookies();
  for (const name of ["__Host-lastbite_access", "__Host-lastbite_refresh"]) {
    const c = cookies.find((c) => c.name === name);
    expect(Boolean(c?.secure && c?.httpOnly && c?.sameSite === "Strict")).toBe(
      true,
    );
  }
  const previousRefresh = cookies.find(
    (c) => c.name === "__Host-lastbite_refresh",
  )?.value;
  await page.context().clearCookies({ name: "__Host-lastbite_access" });
  await page.reload();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Auth", exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const current = (await page.context().cookies()).find(
        (c) => c.name === "__Host-lastbite_refresh",
      )?.value;
      return Boolean(current && previousRefresh && current !== previousRefresh);
    })
    .toBe(true);
  expect(
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("lastbite-demo-v1") || "{}");
      return Boolean(s.user);
    }),
  ).toBe(false);
  await page.goto("/profile");
  await page
    .getByRole("button", { name: "Toggle color theme", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await page.goto(link).catch(() => {
    throw Error("Could not reopen verification page");
  });
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.locator(".form-error")).toContainText("already used");
});
test("unverified and role-spoofed users cannot access dashboards", async ({
  page,
  request,
}) => {
  const email = address("roles");
  await consumer(page, email);
  await page.goto("/seller");
  await expect(page).toHaveURL(/\/login\?role=seller&next=%2Fseller/);
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await verify(page, request, email);
  await login(page, email);
  await page.evaluate(() =>
    localStorage.setItem(
      "lastbite-demo-v1",
      JSON.stringify({ user: { role: "admin", verified: true, name: "Fake" } }),
    ),
  );
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  expect((await page.request.get("/api/v1/admin/overview")).status()).toBe(403);
  await page.goto("/seller");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  expect((await page.request.get("/api/v1/seller/profile")).status()).toBe(403);
});
test("seller registration keeps documents private and publishing pending", async ({
  page,
  request,
}) => {
  const email = address("seller");
  await page.goto("/register?role=seller");
  await page.getByLabel("Full name").fill("Auth Seller");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Shop name").fill("Browser Test Shop");
  await page.getByLabel("Shop address").fill("Sample address, Dhaka");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByLabel("Verification document", { exact: true })
    .setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nSample test document\n%%EOF"),
    });
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await verify(page, request, email);
  await login(page, email);
  await expect(
    page.getByText("Your verification is in progress", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Simulate approval" }),
  ).toHaveCount(0);
  const csrf = await page.request.get("/api/v1/auth/csrf");
  const token = (await csrf.json()).csrf_token as string;
  const result = await page.request.post("/api/v1/seller/posts", {
    headers: { Origin: new URL(page.url()).origin, "X-CSRF-Token": token },
    data: { status: "live" },
  });
  expect(result.status()).toBe(403);
  const draft = await page.request.post("/api/v1/seller/posts", {
    headers: { Origin: new URL(page.url()).origin, "X-CSRF-Token": token },
    data: { status: "draft", title: "Private SSR fixture title" },
  });
  expect(draft.status()).toBe(201);
  const draftID = (await draft.json()).post.id;
  const privateHTML = await (
    await request.get(new URL(page.url()).origin + "/food/" + draftID)
  ).text();
  expect(privateHTML).not.toContain("Private SSR fixture title");
  expect(
    (await page.request.get("/api/v1/admin/sellers/1/documents/1")).status(),
  ).toBe(403);
});
test("verification resend and English-only authentication screens", async ({
  page,
}) => {
  for (const path of [
    "/login",
    "/register",
    "/admin/login",
    "/check-email",
    "/verify-email",
  ]) {
    await page.goto(path);
    expect(await page.locator("html").getAttribute("lang")).toBe("en");
    expect(await page.locator("body").innerText()).not.toMatch(
      /[\u0980-\u09e2\u09e6-\u09ef]/,
    );
    await expect(
      page.getByRole("button", { name: /বাংলা|English/ }),
    ).toHaveCount(0);
  }
  await page.goto("/check-email");
  await page.getByLabel("Email address").fill(address("unknown"));
  await page.getByRole("button", { name: "Resend verification email" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If this account needs verification",
  );
});

test("Seller approval, real image upload, publish, browse and cancel", async ({
  page,
  request,
  browser,
}) => {
  const email = address("phase3-seller");
  const origin = process.env.LASTBITE_E2E_URL || "http://localhost:3001";
  await page.goto("/register");
  const csrf = (await (await page.request.get("/api/v1/auth/csrf")).json())
    .csrf_token;
  const registration = await page.request.post("/api/v1/auth/register/seller", {
    headers: { Origin: origin, "X-CSRF-Token": csrf },
    multipart: {
      name: "Auth Seller",
      email,
      password,
      shop_name: "Phase Three Shop",
      address: "Test shop address",
      document_type: "trade_license",
      document: {
        name: "sample.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\nTest document\n%%EOF"),
      },
    },
  });
  expect(registration.status()).toBe(202);
  await verify(page, request, email);
  await login(page, email);
  await page.goto("/seller/profile");
  await page.getByLabel("City", { exact: true }).fill("Dhaka");
  await page.getByLabel("Area", { exact: true }).fill("Dhanmondi");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("Shop profile saved.");
  const adminContext = await browser.newContext({ baseURL: origin });
  const admin = await adminContext.newPage();
  await admin.goto("/admin/login");
  const adminCsrf = (
    await (await admin.request.get("/api/v1/auth/csrf")).json()
  ).csrf_token;
  const existing = await admin.request.post("/api/v1/admin/auth/login", {
    headers: { Origin: origin, "X-CSRF-Token": adminCsrf },
    data: {
      identifier: "phase3-admin@example.test",
      password: "isolated-phase3-admin-only",
    },
  });
  if (existing.ok()) {
    const session = (await existing.json()).user;
    expect(session.role).toBe("admin");
    expect(session.email_verified).toBe(true);
    // A verified persistent fixture must not depend on a retained initial email.
    const logoutCsrf = (
      await (await admin.request.get("/api/v1/auth/csrf")).json()
    ).csrf_token;
    const logout = await admin.request.post("/api/v1/auth/logout", {
      headers: { Origin: origin, "X-CSRF-Token": logoutCsrf },
      data: {},
    });
    expect(logout.ok()).toBe(true);
  } else {
    expect(existing.status()).toBe(401);
    const link = await mailLink(request, "phase3-admin@example.test");
    const raw = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
    const verificationCsrf = (
      await (await admin.request.get("/api/v1/auth/csrf")).json()
    ).csrf_token;
    const verification = await admin.request.post("/api/v1/auth/email/verify", {
      headers: { Origin: origin, "X-CSRF-Token": verificationCsrf },
      data: { token: raw },
    });
    expect(verification.status()).toBe(200);
  }
  await admin
    .getByLabel("Email or phone", { exact: true })
    .fill("phase3-admin@example.test");
  await admin
    .getByLabel("Password", { exact: true })
    .fill("isolated-phase3-admin-only");
  await admin.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(admin).toHaveURL(origin + "/admin");
  await admin.goto("/admin/verification");
  const application = admin.locator(".manage-post").filter({ hasText: email });
  // Preserve accumulated isolated fixtures: the oldest pending applications are
  // listed first, so a newly registered Seller may be on a later page.
  await expect(admin.getByText("Page 1", { exact: true })).toBeVisible();
  for (let queuePage = 1; (await application.count()) === 0; queuePage++) {
    expect(
      queuePage,
      "The new application must appear in the paginated queue",
    ).toBeLessThan(100);
    const next = admin.getByRole("button", { name: "Next", exact: true });
    await expect(next).toBeEnabled();
    const loaded = admin.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/api/v1/admin/sellers" &&
        url.searchParams.get("page") === String(queuePage + 1) &&
        response.status() === 200
      );
    });
    await next.click();
    await loaded;
    await expect(
      admin.getByText(`Page ${queuePage + 1}`, { exact: true }),
    ).toBeVisible();
  }
  await application.getByRole("button", { name: "Review application" }).click();
  await expect(
    admin.getByRole("heading", {
      name: "Private verification documents",
      exact: true,
    }),
  ).toBeVisible();
  await admin
    .getByRole("button", { name: "Approve Seller", exact: true })
    .click();
  await admin
    .getByRole("button", { name: "Confirm approval", exact: true })
    .click();
  await expect(
    admin.getByText("Seller approved.", { exact: true }),
  ).toBeVisible();
  await page.goto("/seller/new");
  await expect(page.getByLabel("Food photo", { exact: true })).toBeEnabled();
  await page
    .getByLabel("Food photo", { exact: true })
    .setInputFiles("public/food/bread.jpg");
  await expect(page.getByAltText("Food photo 1")).toBeVisible();
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  const title = "Phase Three Bread " + Date.now();
  await page.getByLabel("Food name", { exact: true }).fill(title);
  await page.getByLabel("Unit price (BDT)", { exact: true }).fill("20.10");
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  await page.getByLabel("Consume within (hours)", { exact: true }).fill("12");
  await page.getByLabel("Ingredients", { exact: true }).fill("Flour");
  await page.getByLabel("Allergens, separated by commas").fill("Wheat");
  await page
    .getByRole("button", {
      name: /^Continue to (Basics|Food Information|Pickup & Review)$/,
    })
    .click();
  const local = (hours: number) =>
    new Date(Date.now() + (hours + 6) * 3600000).toISOString().slice(0, 16);
  await page.getByLabel("Pickup starts (Dhaka)").fill(local(2));
  await page.getByLabel("Pickup ends (Dhaka)").fill(local(4));
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your post is live", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Back to My Posts", exact: true })
    .click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.goto("/");
  await page.getByLabel("Search food or shops").fill(title);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator(".food-card")).toHaveCount(1);
  await page.locator(".food-name").filter({ hasText: title }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Wheat", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reserve food" }),
  ).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(
    /[\u0980-\u09e2\u09e6-\u09ef]/,
  );
  await page.goto("/seller/posts");
  page.on("dialog", (d) => d.accept());
  await page
    .locator(".sg-post-card")
    .filter({ hasText: title })
    .getByRole("button", { name: "Cancel post", exact: true })
    .click();
  await expect(
    page.locator(".sg-post-card").filter({ hasText: title }),
  ).toContainText("Cancelled");
  const ownPosts = await (
    await page.request.get("/api/v1/seller/posts?limit=20")
  ).json();
  const savedPost = ownPosts.items.find(
    (p: { title: string }) => p.title === title,
  );
  expect(Boolean(savedPost)).toBe(true);
  await admin.goto("/admin/posts");
  await admin.getByLabel("Post ID", { exact: true }).fill(savedPost.id);
  await admin.getByRole("button", { name: "View audit", exact: true }).click();
  await expect(admin.getByText(/Actor:/).first()).toBeVisible();
  await expect(admin.getByText(/Before:/).first()).toBeVisible();
  await adminContext.close();
});
