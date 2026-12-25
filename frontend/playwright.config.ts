import { defineConfig } from "@playwright/test";
const target = process.env.LASTBITE_E2E_URL || "http://localhost:3001";
const readOnly = process.env.LASTBITE_E2E_READ_ONLY === "true";
if (
  (!readOnly && target !== "http://localhost:3001") ||
  (readOnly && target !== "http://localhost:3002")
)
  throw new Error(
    "Refusing native or unapproved E2E target. Use isolated localhost:3001, or explicit read-only production smoke on localhost:3002.",
  );
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/global-setup.ts",
  testMatch: readOnly
    ? ["**/security.spec.ts", "**/frontend.spec.ts", "**/hydration.spec.ts"]
    : "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: target,
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
  },
  reporter: "list",
});
