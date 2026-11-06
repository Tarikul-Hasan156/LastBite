// Real local HTTPS/API/Mailpit acceptance. Only synthetic accounts; never print links/keys.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const https = require("node:https");
const { execFileSync } = require("node:child_process");
const {
  request,
  chromium,
} = require("../../frontend/node_modules/@playwright/test");
const deploy = path.resolve(__dirname, "..");
const privateDir = path.join(deploy, ".local-staging");
const settings = Object.fromEntries(
  fs
    .readFileSync(path.join(privateDir, ".env"), "utf8")
    .split(/\r?\n/)
    .filter((x) => x.includes("="))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1)];
    }),
);
const origin = "https://localhost:3443";
if (settings.APP_ORIGIN !== origin)
  throw Error("Only the explicit local staging origin is permitted");
const args = [
  "compose",
  "--project-name",
  "lastbite-local-staging",
  "--env-file",
  path.join(privateDir, ".env"),
  "-f",
  path.join(deploy, "compose.staging.yml"),
  "-f",
  path.join(deploy, "compose.local-staging.yml"),
];
const docker = (extra) =>
  execFileSync("docker", [...args, ...extra], {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
const topology = JSON.parse(docker(["config", "--format", "json"]));
if (
  topology.services.backend.environment.DB_NAME !== "lastbite_staging" ||
  !topology.networks.default.internal
)
  throw Error("Staging attestation refused");
const query = (sql) =>
  execFileSync(
    "docker",
    [
      ...args,
      "exec",
      "-T",
      "mysql",
      "sh",
      "-c",
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N lastbite_staging',
    ],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
function registerInternally(data, seller = false) {
  // A separate disposable client has its own legitimate source IP. Preserve all
  // staging counters/limits and avoid contaminating the shared browser IP budget.
  if (!data.email.endsWith("@example.test"))
    throw Error("Only synthetic recipients are allowed");
  const code = `const data=${JSON.stringify(data)}; (async()=>{
    const first=await fetch('http://backend:8080/api/v1/auth/csrf');
    const csrf=(await first.json()).csrf_token;
    const cookie=first.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
    const headers={Origin:'https://localhost:3443','X-CSRF-Token':csrf,Cookie:cookie};
    let body;
    if(${seller}){body=new FormData();for(const [k,v] of Object.entries(data))body.set(k,v);body.set('document',new Blob(['%PDF-1.4\\nSynthetic staging only\\n%%EOF'],{type:'application/pdf'}),'synthetic.pdf');}
    else{headers['Content-Type']='application/json';body=JSON.stringify(data);}
    const res=await fetch('http://backend:8080/api/v1/auth/register/${seller ? "seller" : "consumer"}',{method:'POST',headers,body});
    if(res.status!==202)process.exitCode=1;
  })().catch(()=>{process.exitCode=1});`;
  execFileSync(
    "docker",
    [...args, "run", "--rm", "--no-deps", "-T", "frontend", "node"],
    { input: code, stdio: ["pipe", "pipe", "pipe"] },
  );
}
const check = (v, label) => {
  if (!v) {
    const e = Error(label);
    e.safeAuditMessage = true;
    throw e;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function context() {
  return request.newContext({ baseURL: origin, ignoreHTTPSErrors: true });
}
async function mutate(api, route, data, status = 200, multipart = false) {
  const csrf = await (await api.get("/api/v1/auth/csrf")).json();
  const r = await api.post("/api/v1" + route, {
    headers: { Origin: origin, "X-CSRF-Token": csrf.csrf_token },
    ...(multipart ? { multipart: data } : { data }),
  });
  check(r.status() === status, "Unexpected API status for " + route);
  return r;
}
async function emailLink(email) {
  for (let i = 0; i < 40; i++) {
    const result = await (
      await fetch(
        "http://127.0.0.1:18025/api/v1/search?query=" +
          encodeURIComponent("to:" + email),
      )
    ).json();
    const id = result.messages?.find((x) =>
      x.To.some((to) => to.Address === email),
    )?.ID;
    if (id) {
      const msg = await (
        await fetch("http://127.0.0.1:18025/api/v1/message/" + id)
      ).json();
      check(
        msg.From.Address === "20234103156@cse.bubt.edu.bd",
        "Unexpected sender",
      );
      const link = msg.Text.match(
        /https:\/\/localhost:3443\/verify-email#token=([A-Za-z0-9_-]+)/,
      );
      check(link, "Verification link missing or wrong origin");
      check(
        msg.Text.includes("30 minutes"),
        "Verification TTL template changed",
      );
      return { link: link[0], token: link[1] };
    }
    await sleep(500);
  }
  throw Error("Local Mailpit delivery did not complete");
}
let stage = "local TLS";
async function main() {
  await new Promise((resolve, reject) => {
    https
      .get(
        origin,
        { ca: fs.readFileSync(path.join(privateDir, "ca.crt")) },
        (res) => {
          res.resume();
          res.on("end", () =>
            res.statusCode === 200
              ? resolve()
              : reject(Error("HTTPS edge unavailable")),
          );
        },
      )
      .on("error", () =>
        reject(Error("Local TLS certificate verification failed")),
      );
  });
  stage = "schema query";
  check(
    query("SELECT version,dirty FROM schema_migrations") === "21\t0",
    "Migration state invalid",
  );
  const id = crypto.randomBytes(6).toString("hex");
  const password = crypto.randomBytes(24).toString("hex");
  const email = `phase7-consumer-${id}@example.test`;
  const phone = "017" + String(Date.now() % 100000000).padStart(8, "0");
  const consumer = await context();
  stage = "consumer registration";
  registerInternally({
    name: "Local Staging Consumer",
    email,
    phone,
    password,
  });
  await mutate(consumer, "/auth/login", { identifier: email, password }, 401);
  stage = "Mailpit delivery";
  const mail = await emailLink(email);
  check(
    query(
      `SELECT COUNT(*) FROM notifications WHERE recipient='${email}' AND template_key='email_verification' AND JSON_EXTRACT(payload,'$.sealed') IS NOT NULL AND status='sent'`,
    ) === "1",
    "Encrypted outbox was not delivered",
  );
  check(
    query(
      `SELECT COUNT(*) FROM users WHERE email='${email}' AND email_verified_at IS NOT NULL`,
    ) === "0",
    "Account verified prematurely",
  );
  stage = "browser verification";
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    let loginStatus = 0;
    let loginErrorCode = "";
    let csrfStatus = 0;
    page.on("response", (r) => {
      if (r.url().endsWith("/api/v1/auth/csrf")) csrfStatus = r.status();
    });
    page.on("response", async (r) => {
      if (r.url().endsWith("/api/v1/auth/login")) {
        loginStatus = r.status();
        try {
          loginErrorCode = (await r.json()).error?.code || "";
        } catch {}
      }
    });
    await page.goto(mail.link);
    check(
      query(
        `SELECT COUNT(*) FROM users WHERE email='${email}' AND email_verified_at IS NOT NULL`,
      ) === "0",
      "GET consumed verification",
    );
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Email verified" })
      .waitFor();
    stage = "browser phone login";
    await page.goto(origin + "/login");
    stage = "phone identifier field";
    await page.getByLabel("Email or phone").fill(phone);
    stage = "password field";
    await page.getByLabel("Password", { exact: true }).fill(password);
    check(
      (await page.getByLabel("Email or phone").inputValue()) === phone,
      "Phone field reset before submission",
    );
    check(
      (await page.getByLabel("Password", { exact: true }).inputValue()) ===
        password,
      "Password field reset before submission",
    );
    check(
      await page.locator("form").evaluate((f) => f.checkValidity()),
      "Login form failed browser validation",
    );
    stage = "sign in submission";
    const loginRequest = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/v1/auth/login",
      { timeout: 10000 },
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    try {
      const response = await loginRequest;
      loginStatus = response.status();
    } catch {
      check(false, "Browser emitted no login request");
    }
    stage = "authenticated browser session";
    try {
      await page.waitForFunction(
        async () => (await fetch("/api/v1/me")).ok,
        null,
        { timeout: 10000 },
      );
    } catch {
      check(
        false,
        "Browser session unavailable; login HTTP " +
          loginStatus +
          ", code " +
          loginErrorCode +
          ", CSRF HTTP " +
          csrfStatus,
      );
    }
    const cookies = await page.context().cookies();
    check(
      cookies
        .filter((x) => x.name.startsWith("__Host-lastbite_"))
        .every((x) => x.secure && x.httpOnly && x.sameSite === "Strict"),
      "Cookie security regression",
    );
  } finally {
    await browser.close();
  }
  await mutate(consumer, "/auth/email/verify", { token: mail.token }, 400);
  await mutate(consumer, "/auth/login", { identifier: email, password });
  await mutate(consumer, "/auth/logout", {});
  await mutate(consumer, "/auth/login", { identifier: phone, password });
  check(
    (await consumer.get("/api/v1/admin/overview")).status() === 403,
    "Consumer accessed Admin",
  );
  stage = "seller registration";
  const seller = await context();
  const sellerEmail = `phase7-seller-${id}@example.test`;
  registerInternally(
    {
      name: "Local Staging Seller",
      email: sellerEmail,
      password,
      shop_name: "Local Staging Shop",
      address: "Synthetic staging location",
      document_type: "trade_license",
    },
    true,
  );
  await mutate(seller, "/auth/email/verify", {
    token: (await emailLink(sellerEmail)).token,
  });
  await mutate(seller, "/auth/login", { identifier: sellerEmail, password });
  check(
    (await seller.get("/api/v1/seller/profile")).status() === 200,
    "Seller dashboard inaccessible",
  );
  await mutate(seller, "/seller/posts", { status: "live" }, 403);
  stage = "admin provisioning";
  docker(["exec", "-T", "backend", "seed-admin"]);
  const admin = await context();
  const adminVerified =
    query(
      `SELECT COUNT(*) FROM users WHERE email='phase7-admin@example.test' AND email_verified_at IS NOT NULL`,
    ) === "1";
  if (!adminVerified)
    await mutate(admin, "/auth/email/verify", {
      token: (await emailLink("phase7-admin@example.test")).token,
    });
  await mutate(admin, "/admin/auth/login", {
    identifier: settings.ADMIN_EMAIL,
    password: settings.ADMIN_PASSWORD,
  });
  check(
    (await admin.get("/api/v1/admin/overview")).status() === 200,
    "Admin dashboard inaccessible",
  );
  check(
    (await admin.get("/api/v1/admin/operations")).status() === 404,
    "Operational diagnostics exposed at edge",
  );
  const badOrigin = await consumer.post("/api/v1/auth/logout", {
    headers: { Origin: "https://unapproved.invalid" },
    data: {},
  });
  check(badOrigin.status() === 403, "Unapproved origin accepted");
  for (const api of [consumer, seller, admin]) await api.dispose();
  console.log(
    JSON.stringify({
      localTLSVerified: true,
      schemaVersion: 21,
      intendedSender: true,
      encryptedOutbox: true,
      linkOrigin: true,
      getDoesNotConsume: true,
      singleUseReplayRejected: true,
      consumerEmailAndPhoneLogin: true,
      sellerPendingRestriction: true,
      adminLogin: true,
      csrfRejection: true,
      diagnosticsBlocked: true,
      physicalDeviceTested: false,
      externalEmailDelivered: false,
    }),
  );
}
main().catch((e) => {
  console.error(
    e.safeAuditMessage
      ? e.message
      : "Local staging acceptance failed at " +
          stage +
          " (" +
          e.name +
          "); no credentials printed.",
  );
  process.exitCode = 1;
});
