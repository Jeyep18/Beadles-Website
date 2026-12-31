import { defineConfig } from "@playwright/test";

const origin = "http://127.0.0.1:4190";
const outDir = "test-results/rehearsal-app";

export default defineConfig({
  testDir: "./tests/rehearsal",
  outputDir: "./test-results/rehearsal",
  forbidOnly: true,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: origin,
    actionTimeout: 10_000,
    launchOptions: { channel: "chrome" },
    contextOptions: { reducedMotion: "reduce" },
    trace: "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `node ../node_modules/vite/bin/vite.js build --logLevel error --outDir ${outDir} && node ../node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4190 --strictPort --outDir ${outDir}`,
    url: origin,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
