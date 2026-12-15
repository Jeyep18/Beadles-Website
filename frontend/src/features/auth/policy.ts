export const UNIVERSITY_DOMAIN = "adnu.edu.ph";
export const OPEN_IN_BROWSER =
  "For Google sign-in, open the app menu (⋯) and choose Open in browser, or copy the original link into Chrome or Safari.";

// Match explicit app/webview markers only. Ordinary mobile browsers share
// many of the same WebKit and Chrome tokens.
export function isInAppBrowser(userAgent: string): boolean {
  return /\b(?:FBAN|FBAV|FB_IAB|FB4A|FBIOS|Messenger|Instagram|Line\/|TikTok|BytedanceWebview|MicroMessenger)\b|;\s*wv\)/i.test(userAgent);
}
export function hasUniversityEmail(email: string | undefined): boolean {
  return typeof email === "string" && /^[^@\s]+@adnu\.edu\.ph$/i.test(email);
}
// M1 has one authenticated destination. No arbitrary redirects or invitation storage.
export function safeReturnPath(value: unknown): "/access" {
  return value === "/access" ? value : "/access";
}
export function oauthCallbackMessage(params: URLSearchParams): string | null {
  if (params.has("error") || params.has("error_code")) {
    return params.get("error") === "access_denied"
      ? "Google sign-in was cancelled or denied. Try again in your normal browser."
      : "Google sign-in could not finish. Try again in your normal browser. Institutional blocking requires investigation.";
  }
  return null;
}
