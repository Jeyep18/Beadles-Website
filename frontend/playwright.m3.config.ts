import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/m3-browser",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4174",
    launchOptions: { channel: "chrome" },
    trace: "off",
    screenshot: "off",
  },
  webServer: {
    command: "node scripts/m2-test-server.mjs",
    url: "http://127.0.0.1:4174",
    reuseExistingServer: false,
  },
  projects: [
    { name: "android-sized-chromium", use: { ...devices["Pixel 7"] } },
    {
      name: "iphone-sized-chromium-not-safari",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    {
      name: "desktop-chromium",
      use: { viewport: { width: 1280, height: 800 } },
    },
  ],
});
