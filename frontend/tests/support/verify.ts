import path from "node:path";
import { expect, test as base } from "@playwright/test";

type VerifyFixtures = {
  capture: (name: string) => Promise<void>;
  localOnly: void;
};

export const test = base.extend<VerifyFixtures>({
  capture: async ({ page }, provide) => {
    await provide(async (name) => {
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
      await page.screenshot({ path: evidencePath(`${name}.png`), animations: "disabled" });
    });
  },
  localOnly: [
    async ({ context, page }, provide) => {
      const external: string[] = [];
      const crashes: string[] = [];
      await context.route(
        (url) => url.protocol.startsWith("http") && url.hostname !== "127.0.0.1",
        async (route) => {
          external.push(new URL(route.request().url()).origin);
          await route.abort();
        },
      );
      await context.routeWebSocket(
        (url) => url.hostname !== "127.0.0.1",
        async (socket) => {
          external.push(new URL(socket.url()).origin);
          await socket.close();
        },
      );
      page.on("pageerror", (error) => crashes.push(error.message));
      await provide();
      expect(external, "requests to outside services").toEqual([]);
      expect(crashes, "uncaught page errors").toEqual([]);
    },
    { auto: true },
  ],
});

export function evidencePath(file: string) {
  const { project } = test.info();
  return path.join(project.outputDir, project.name, file);
}

export { expect };
