import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const expectedDatabase = "postgresql://trial_qa@127.0.0.1:55439/zarabic_qa_trial";
if (process.env.DATABASE_URL !== expectedDatabase || process.env.DIRECT_URL !== expectedDatabase) {
  throw new Error("Both database URLs must target the disposable Free Trial test database.");
}

const baseURL = "http://127.0.0.1:3038";
export default defineConfig({
  testDir: "./e2e",
  testMatch: ["free-trial.spec.ts", "notification-links.spec.ts"],
  workers: 1,
  timeout: 600_000,
  expect: { timeout: 20_000 },
  use: { baseURL, timezoneId: "Africa/Cairo", trace: "retain-on-failure" },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3038",
    url: baseURL + "/en/login",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: expectedDatabase,
      DIRECT_URL: expectedDatabase,
      NEXTAUTH_URL: baseURL,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      APP_PUBLIC_URL: baseURL,
      WORKER_MODE: "separate",
      OPENWA_URL: "http://127.0.0.1:9",
      OPENWA_API_KEY: "",
      OPENWA_SESSION_ID: "",
      OPENWA_WEBHOOK_SECRET: "",
      OPENWA_BACKUP_SESSION_ID: "",
      OPENWA_BACKUP_WEBHOOK_SECRET: "",
      PAYMOB_API_URL: "http://127.0.0.1:9",
      PAYMOB_API_KEY: "",
      PAYMOB_SECRET_KEY: "",
      PAYMOB_PUBLIC_KEY: "",
      PAYMOB_HMAC_SECRET: "trial-local-only",
      FEATURE_AUTO_RENEWAL: "false",
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
      GTM_CONTAINER_ID: "",
    },
  },
});
