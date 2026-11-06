// Run only as a disposable Compose client on the isolated staging network.
const fs = require("node:fs");
const crypto = require("node:crypto");
const env = Object.fromEntries(
  fs
    .readFileSync("/run/staging.env", "utf8")
    .split(/\r?\n/)
    .filter((x) => x.includes("="))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1)];
    }),
);
if (env.APP_ORIGIN !== "https://localhost:3443" || env.SMTP_HOST !== "mailpit")
  throw Error("Staging scope refused");
const origin = env.APP_ORIGIN;
const ensure = (v, label) => {
  if (!v) throw Error(label);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const cookies = new Map();
  async function call(route, data, expected = 200, multipart = false) {
    let csrf;
    if (data !== undefined) csrf = (await call("/auth/csrf")).csrf_token;
    const headers = {
      Origin: origin,
      Cookie: [...cookies].map(([k, v]) => k + "=" + v).join("; "),
    };
    if (csrf) headers["X-CSRF-Token"] = csrf;
    let body;
    if (multipart) body = data;
    else if (data !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(data);
    }
    const res = await fetch("http://backend:8080/api/v1" + route, {
      method: data === undefined ? "GET" : "POST",
      headers,
      body,
    });
    for (const cookie of res.headers.getSetCookie()) {
      const p = cookie.split(";")[0];
      const i = p.indexOf("=");
      cookies.set(p.slice(0, i), p.slice(i + 1));
    }
    ensure(
      res.status === expected,
      "Unexpected status for " + route + ": " + res.status,
    );
    return res.json().catch(() => ({}));
  }
  return { call };
}
async function token(email) {
  for (let i = 0; i < 160; i++) {
    const list = await (
      await fetch(
        "http://mailpit:8025/api/v1/search?query=" +
          encodeURIComponent("to:" + email),
      )
    ).json();
    const id = list.messages?.find((x) =>
      x.To.some((x) => x.Address === email),
    )?.ID;
    if (id) {
      const msg = await (
        await fetch("http://mailpit:8025/api/v1/message/" + id)
      ).json();
      ensure(
        msg.From.Address === "20234103156@cse.bubt.edu.bd",
        "Unexpected verification sender",
      );
      const match = msg.Text.match(
        /https:\/\/localhost:3443\/verify-email#token=([A-Za-z0-9_-]+)/,
      );
      ensure(match, "Missing link");
      return match[1];
    }
    await pause(500);
  }
  throw Error("Local delivery unavailable");
}
async function main() {
  const password = crypto.randomBytes(24).toString("hex");
  const email =
    "phase7-internal-" +
    crypto.randomBytes(6).toString("hex") +
    "@example.test";
  const seller = client();
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "Staging Seller",
    email,
    password,
    shop_name: "Synthetic Shop",
    address: "Synthetic location",
    document_type: "trade_license",
  }))
    form.set(key, value);
  form.set(
    "document",
    new Blob(["%PDF-1.4\nSynthetic staging only\n%%EOF"], {
      type: "application/pdf",
    }),
    "synthetic.pdf",
  );
  await seller.call("/auth/register/seller", form, 202, true);
  await seller.call("/auth/email/verify", { token: await token(email) });
  await seller.call("/auth/login", { identifier: email, password });
  await seller.call("/seller/profile");
  await seller.call("/seller/posts", { status: "live" }, 403);
  const admin = client();
  await admin.call(
    "/admin/auth/login",
    { identifier: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD },
    401,
  );
  await admin.call("/auth/email/verify", {
    token: await token(env.ADMIN_EMAIL),
  });
  await admin.call("/admin/auth/login", {
    identifier: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
  });
  await admin.call("/admin/overview");
  await seller.call(
    "/auth/email/resend-verification",
    {
      email:
        "unknown-" + crypto.randomBytes(5).toString("hex") + "@example.test",
    },
    202,
  );
  console.log(
    JSON.stringify({
      sellerRegistrationAndLink: true,
      pendingSellerPublishingBlocked: true,
      adminEmailRequired: true,
      adminLinkAndLogin: true,
      genericResend: true,
      externalDelivery: false,
    }),
  );
}
main().catch((e) => {
  const safe =
    /^(Unexpected status|Unexpected verification sender|Missing link|Local delivery unavailable)/.test(
      e.message,
    );
  console.error(
    safe
      ? e.message
      : "Internal staging verification failed; sensitive diagnostics suppressed",
  );
  process.exitCode = 1;
});
