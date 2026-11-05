import { request, type FullConfig } from "@playwright/test";
export default async function setup(config: FullConfig) {
  if (process.env.LASTBITE_E2E_READ_ONLY === "true") return;
  const context = await request.newContext({
    baseURL: config.projects[0].use.baseURL,
  });
  try {
    const response = await context.get("/api/v1/auth/csrf");
    if (
      !response.ok() ||
      response.headers()["x-lastbite-test-isolation"] !== "v1"
    )
      throw new Error(
        "E2E isolation attestation failed. No mutating test will run: verify actual isolated MySQL and Redis configuration.",
      );
  } finally {
    await context.dispose();
  }
}
