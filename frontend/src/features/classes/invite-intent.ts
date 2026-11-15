// A join bearer secret is captured before React/router initialization. It never
// becomes a route search parameter, query key, telemetry event or OAuth return URL.
const KEY = "beadle.join-intent";
const TTL = 30 * 60 * 1000;
export function clearInviteIntent(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* unavailable storage */
  }
}
export function captureInviteIntent(url: URL, scrub: () => void): void {
  if (url.pathname !== "/" || !url.hash.startsWith("#join=")) return;
  const token = url.hash.slice(6);
  scrub();
  clearInviteIntent();
  if (!/^[0-9a-f]{64}$/.test(token)) return;
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ token, expiresAt: Date.now() + TTL }),
    );
  } catch {
    /* Ask for the link again; never put a secret back in the URL. */
  }
}
export function readInviteIntent(): string | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (
      stored &&
      typeof stored === "object" &&
      "token" in stored &&
      "expiresAt" in stored &&
      typeof stored.token === "string" &&
      /^[0-9a-f]{64}$/.test(stored.token) &&
      typeof stored.expiresAt === "number" &&
      stored.expiresAt > Date.now() &&
      stored.expiresAt <= Date.now() + TTL
    )
      return stored.token;
  } catch {
    /* corrupt or unavailable storage */
  }
  clearInviteIntent();
  return null;
}
