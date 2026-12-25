import { defineConfig, devices } from "@playwright/test";

const production = "http://127.0.0.1:4183";
const development = "http://127.0.0.1:4184";
const withoutBackend = {
  VITE_SUPABASE_URL: "",
  VITE_SUPABASE_PUBLISHABLE_KEY: "",
};
const phone = devices["Pixel 7"];
const desktop = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "./tests/verify",
  outputDir: "./test-results/verify",
  fullyParallel: true,
  forbidOnly: true,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    launchOptions: { channel: "chrome" },
    contextOptions: { reducedMotion: "reduce" },
    serviceWorkers: "block",
    trace: "off",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "npm run build && npm run preview -- --port 4183",
      url: production,
      env: withoutBackend,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --port 4184",
      url: development,
      env: withoutBackend,
      reuseExistingServer: false,
    },
  ],
  projects: [
    { name: "demo-phone", testMatch: "demo.spec.ts", use: { ...phone, baseURL: production } },
    { name: "demo-desktop", testMatch: "demo.spec.ts", use: { ...desktop, baseURL: production } },
    { name: "failures-phone", testMatch: "failures.spec.ts", use: { ...phone, baseURL: development } },
    { name: "failures-desktop", testMatch: "failures.spec.ts", use: { ...desktop, baseURL: development } },
  ],
});
