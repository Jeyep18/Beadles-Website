import { isStaleChunkError } from "./stale-chunk";
import type { PublicConfig } from "./config";

type Source = "screen" | "script" | "server";
export type ErrorReport = {
  source: Source;
  name: string;
  code: string;
  screen: string;
  position: string;
  release: string;
  browser: string;
};

const SCREENS = new Set([
  "about", "access", "account", "apply", "auth", "beta-review", "callback", "classes", "demo",
  "edit", "feedback", "guide", "help", "join", "meetings", "new", "operator", "privacy",
]);
const BROWSERS = [
  ["Edge", /Edg/], ["Samsung", /SamsungBrowser/], ["Firefox", /Firefox|FxiOS/],
  ["Chrome", /Chrome|CriOS/], ["Safari", /Safari/],
] as const;
const MAX_REPORTS_PER_PAGE = 10;
const MASKED_DATABASE_FAULT = /Review (?:the )?fields before retrying\.$|^permission denied for /;
const WRITES_FROZEN = "P0001";

/** Any path part that is not a known screen name becomes "$", so IDs and typed text never leave. */
export function screenOf(pathname: string) {
  const parts = pathname.split("/").filter(Boolean).slice(0, 6);
  return `/${parts.map((part) => (SCREENS.has(part) ? part : "$")).join("/")}`;
}

function browserOf(userAgent: string) {
  return BROWSERS.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? "Other";
}

function nameOf(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  return /^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(name) ? name : "UnknownError";
}

function positionOf(error: unknown) {
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  return /\/assets\/([\w-]{1,60}\.js:\d{1,7}:\d{1,7})/.exec(stack)?.[1] ?? "";
}

const release = /\/assets\/([\w-]{1,60})\.js/.exec(import.meta.url)?.[1] ?? "local";
const sent = new Set<string>();
let config: PublicConfig | null = null;

function send(details: Pick<ErrorReport, "source" | "name" | "code" | "position">) {
  if (!config || sent.size >= MAX_REPORTS_PER_PAGE) return;
  const report: ErrorReport = {
    ...details,
    screen: screenOf(window.location.pathname),
    release,
    browser: browserOf(navigator.userAgent),
  };
  const body = JSON.stringify({ p_input: report });
  if (sent.has(body)) return;
  sent.add(body);
  void fetch(`${config.url}/rest/v1/rpc/report_app_error`, {
    method: "POST",
    keepalive: true,
    credentials: "omit",
    headers: { apikey: config.key, "Content-Type": "application/json" },
    body,
  }).catch(() => {
    // Offline or blocked. Reporting a failed report would loop.
  });
}

export function reportError(source: "screen" | "script", error: unknown) {
  if (isStaleChunkError(error)) return;
  send({ source, name: nameOf(error), code: "", position: positionOf(error) });
}

function isServerFault(status: number, code: string, message: string) {
  if (status >= 500 || status === 404) return true;
  if (status === 401) return false;
  return code === WRITES_FROZEN || MASKED_DATABASE_FAULT.test(message);
}

/** Reports server faults and missing functions. Refused input and expired sessions are expected. */
export async function reportFailedResponse(url: URL, response: Response) {
  if (response.ok) return;
  const operation = /^\/(?:rest\/v1\/rpc|rest\/v1|auth\/v1)\/([a-z][a-z0-9_]{0,59})$/.exec(url.pathname)?.[1];
  const body: unknown = await response.clone().json().catch(() => null);
  const { code = "", message = "" } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!isServerFault(response.status, String(code), String(message))) return;
  send({
    source: "server",
    name: operation ?? "UnknownRequest",
    code: /^[A-Z0-9]{5,8}$/.test(String(code)) ? String(code) : String(response.status),
    position: "",
  });
}

export function startErrorReporting(publicConfig: PublicConfig) {
  config = publicConfig;
  window.addEventListener("error", (event) => {
    if (event.error) reportError("script", event.error);
  });
  window.addEventListener("unhandledrejection", (event) => reportError("script", event.reason));
}
