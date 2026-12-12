export const DEFAULT_LAUNCH_HOLD_OPERATORS = ["jfespiritu@adnu.edu.ph"];
export const DEVELOPER_GITHUB_URL = "https://github.com/Jeyep18";
export const DEVELOPER_GITHUB_HANDLE = "github.com/Jeyep18";

function readEnv(key: string): string {
  const env = import.meta.env as Record<string, unknown> | undefined;
  const raw = env?.[key];
  return typeof raw === "string" ? raw.trim() : "";
}

export function isLaunchHoldEnabled(override?: string): boolean {
  const raw = (override ?? readEnv("VITE_LAUNCH_HOLD")).trim().toLowerCase();
  return raw === "true" || raw === "1";
}

export function getLaunchHoldOperatorEmails(override?: string): string[] {
  const raw = (override ?? readEnv("VITE_LAUNCH_HOLD_OPERATOR_EMAILS")).trim();
  if (!raw) return DEFAULT_LAUNCH_HOLD_OPERATORS;
  const parsed = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_LAUNCH_HOLD_OPERATORS;
}

export function isLaunchHoldOperator(
  email: string | null | undefined,
  operatorListOverride?: string,
): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  return getLaunchHoldOperatorEmails(operatorListOverride).includes(normalized);
}

export function isLaunchHoldBypassPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/apply" ||
    pathname === "/privacy" ||
    pathname === "/about" ||
    pathname === "/guide" ||
    pathname === "/auth/callback"
  );
}
