export type PublicConfig = { url: string; key: string; origin: string };
export type ConfigResult =
  { ok: true; value: PublicConfig } | { ok: false; message: string };

export function readConfig(
  env: Record<string, unknown>,
  browserOrigin: string,
): ConfigResult {
  const url =
    typeof env.VITE_SUPABASE_URL === "string" ? env.VITE_SUPABASE_URL : "";
  const key =
    typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === "string"
      ? env.VITE_SUPABASE_PUBLISHABLE_KEY
      : "";
  const origin =
    typeof env.VITE_APP_ORIGIN === "string" ? env.VITE_APP_ORIGIN : "";
  const invalid = {
    ok: false as const,
    message:
      "Sign-in is not configured for this environment. No backend connection has been established.",
  };
  try {
    const endpoint = new URL(url);
    const local = ["127.0.0.1", "localhost"].includes(endpoint.hostname);
    if (
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash ||
      !["", "/"].includes(endpoint.pathname)
    )
      return invalid;
    if (
      !(
        endpoint.protocol === "https:" &&
        endpoint.hostname.endsWith(".supabase.co")
      ) &&
      !(local && endpoint.protocol === "http:")
    )
      return invalid;
    if (
      url.includes("your-project") ||
      !key.startsWith("sb_publishable_") ||
      key.length < 30 ||
      /REPLACE|EXAMPLE|PLACEHOLDER/i.test(key)
    )
      return invalid;
    if (origin !== browserOrigin || new URL(origin).origin !== origin)
      return invalid;
    return { ok: true, value: { url: endpoint.origin, key, origin } };
  } catch {
    return invalid;
  }
}
