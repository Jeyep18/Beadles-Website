import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/workers",
  reporter: "list",
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:8787",
    launchOptions: { channel: "chrome" },
    viewport: { width: 390, height: 844 },
    trace: "off",
    screenshot: "off",
  },
  webServer: {
    command: "npm run preview:workers",
    url: "http://127.0.0.1:8787",
    reuseExistingServer: false,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
