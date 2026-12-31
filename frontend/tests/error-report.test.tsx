import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const config = { url: "https://project.supabase.co", key: "sb_publishable_synthetic", origin: "https://app.test" };
const PRIVATE = "Dela Cruz, Juan juan@adnu.edu.ph 0b9c2f5e-1111-4000-8000-000000000001";
const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
const reports = () => fetchMock.mock.calls.map((call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string).p_input);

async function load() {
  const module = await import("@/lib/error-report");
  module.startErrorReporting(config);
  return module;
}

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  window.history.replaceState(null, "", "/classes/0b9c2f5e-1111-4000-8000-000000000001/meetings/juan-cruz?t=secret");
});
afterEach(() => vi.unstubAllGlobals());

it("sends only technical details, never error text, IDs, links or typed text", async () => {
  const { reportError } = await load();
  const error = new TypeError(PRIVATE);
  error.stack = `TypeError: ${PRIVATE}\n at https://app.test/assets/index-Ab_1.js:12:345`;
  reportError("screen", error);
  expect(reports()).toEqual([{
    source: "screen", name: "TypeError", code: "", screen: "/classes/$/meetings/$",
    position: "index-Ab_1.js:12:345", release: "local", browser: expect.any(String),
  }]);
  const [, request] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(request.credentials).toBe("omit");
  expect(Object.keys(request.headers!)).toEqual(["apikey", "Content-Type"]);
});

it("reports server faults without their message and ignores refused input", async () => {
  const { reportFailedResponse } = await load();
  const url = new URL(`${config.url}/rest/v1/rpc/m3_command?name=Juan`);
  await reportFailedResponse(url, Response.json({ code: "P0001", message: PRIVATE }, { status: 400 }));
  expect(fetchMock).not.toHaveBeenCalled();
  await reportFailedResponse(url, Response.json({ code: "57014", message: PRIVATE }, { status: 500 }));
  expect(reports()).toEqual([expect.objectContaining({ source: "server", name: "m3_command", code: "57014" })]);
  expect(JSON.stringify(reports())).not.toMatch(/Juan|adnu/);
});

it("sends each error once and stops after ten per page", async () => {
  const { reportError } = await load();
  const named = (name: string) => Object.assign(new Error(), { name });
  reportError("script", named("Repeated"));
  reportError("script", named("Repeated"));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  for (let n = 0; n < 20; n += 1) reportError("script", named(`Error${n}`));
  expect(fetchMock).toHaveBeenCalledTimes(10);
});

it("reports a crashed screen and still shows the recovery page when reporting fails", async () => {
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  await load();
  const { ErrorBoundary } = await import("@/components/error-boundary");
  const Crash = () => { throw new RangeError(PRIVATE); };
  render(<ErrorBoundary><Crash /></ErrorBoundary>);
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  expect(reports()).toContainEqual(expect.objectContaining({ source: "screen", name: "RangeError" }));
});
