import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env", quiet: true });

/**
 * Whole-site E2E — Zarabicschool (e2e/README.md).
 * Runs against a production build (`next start`) by default, a per-run test academy
 * (e2e/support/fixture.ts) and the Paymob test double. WhatsApp never leaves the machine.
 * E2E_SERVER=dev uses `next dev` instead; E2E_BASE_URL points at an already running app.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const executablePath = process.env.E2E_CHROMIUM_PATH || undefined;

// For the server Playwright starts (inherited from this process; .env never overrides
// a variable that is already set) and for the specs: Paymob only through the local test
// double, never the real API; the run's own origin allowed; the WhatsApp gateway (WAHA) on
// a closed port, so queued notifications are held and nothing is sent.
process.env.PAYMOB_API_URL = "http://127.0.0.1:4010";
process.env.PAYMOB_API_KEY ||= "e2e-double";
process.env.PAYMOB_INTEGRATION_ID_EGP ||= "1";
process.env.PAYMOB_IFRAME_ID_EGP ||= "1";
process.env.PAYMOB_HMAC_SECRET ||= "e2e-paymob-test-hmac";
process.env.ALLOWED_ORIGINS = new URL(baseURL).origin;
process.env.MESSAGING_PROVIDER = ""; // a production start refuses console/fake
process.env.WAHA_URL = "http://127.0.0.1:9";
process.env.WAHA_API_KEY = "e2e-closed";
process.env.WAHA_SESSION = "primary";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/support/global-setup.ts",
  globalTeardown: "./e2e/support/global-teardown.ts",
  // One shared database and the app's in-memory rate limits: one worker, in order.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }], ["json", { outputFile: "e2e/.run/results.json" }]],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    // The fixture users live in Cairo; the device zone sync then changes nothing.
    timezoneId: "Africa/Cairo",
    launchOptions: { executablePath },
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
    },
  ],
  webServer: [
    {
      command: "node e2e/support/paymob-double.mjs",
      url: "http://127.0.0.1:4010/health",
      reuseExistingServer: true,
    },
    ...(process.env.E2E_BASE_URL
      ? []
      : [
          {
            // The server log feeds the A09 logging checks (e2e/security/owasp-top10.spec.ts).
            command: `sh -c "${process.env.E2E_SERVER === "dev" ? "npm run dev" : "npm run start"} 2>&1 | tee e2e/.run/server.log"`,
            url: baseURL,
            reuseExistingServer: !process.env.CI,
            timeout: 180_000,
          },
        ]),
  ],
});
