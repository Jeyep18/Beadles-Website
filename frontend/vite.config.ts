import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  // Lazy routes would otherwise discover dependencies on first visit, and Vite's
  // dev server reloads mid-session to re-bundle them. Scan every screen up front.
  optimizeDeps: { entries: ["index.html", "src/**/*.tsx"] },
  preview: { port: 4173, strictPort: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    // Signed-in screens are lazy chunks compiled on first use in jsdom.
    testTimeout: 15_000,
  },
});
