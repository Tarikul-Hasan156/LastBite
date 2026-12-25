import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // NEXT_DIST_DIR builds contain generated framework code, not project sources.
  globalIgnores([".next/**", ".next-*/**", "test-results/**", "playwright-report/**"]),
]);
