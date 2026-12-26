import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const address = "http://127.0.0.1:8799";
if (!process.env.TEST_DATABASE_URL) {
  throw new Error(
    "Use scripts/check-release.sh --release-smoke with its disposable database",
  );
}
export default defineConfig({
  testDir: ".",
  testMatch: "smoke.spec.js",
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: address,
    browserName: "chromium",
    serviceWorkers: "block",
    timezoneId: "UTC",
    reducedMotion: "reduce",
  },
  webServer: {
    command: "go test -count=1 -timeout=3m -run '^TestLocalUI$' .",
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    env: { TEST_UI: "yes" },
    url: address,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
