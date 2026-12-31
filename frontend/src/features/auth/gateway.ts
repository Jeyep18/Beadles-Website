import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import type { PublicConfig } from "@/lib/config";
import { reportFailedResponse } from "@/lib/error-report";
import { hasUniversityEmail, UNIVERSITY_DOMAIN } from "./policy";

export interface AuthGateway {
  onChange(callback: (userId?: string | null) => void): () => void;
  getUser(): Promise<User | null>;
  eligibleProfile(userId: string): Promise<boolean>;
  beginSignIn(): Promise<string | void>;
  exchangeCode(code: string): Promise<void>;
  cancelExchange?(): void;
  signOut(): Promise<void>;
}
export class AuthConnectionError extends Error {}
function isTemporaryAuthError(error: {
  status?: number | undefined;
  name?: string | undefined;
}) {
  return (
    error.status === 0 ||
    (error.status !== undefined && error.status >= 500) ||
    error.name === "AuthRetryableFetchError"
  );
}

export function createBackend(config: PublicConfig) {
  // Each callback gets a fresh page. Supabase saves the session before
  // exchangeCodeForSession resolves, so cancel the actual PKCE fetch too.
  const exchange = new AbortController();
  const client = createClient(config.url, config.key, {
    global: {
      async fetch(input, init) {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
          return fetch(input, { ...init, signal: exchange.signal });
        }
        const response = await fetch(input, init);
        void reportFailedResponse(url, response);
        return response;
      },
    },
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: "beadle.auth",
    },
  });
  const auth = supabaseGateway(client, config.origin);
  auth.cancelExchange = () => exchange.abort();
  return { client, auth };
}

export function supabaseGateway(
  client: SupabaseClient,
  origin: string,
): AuthGateway {
  return {
    onChange(callback) {
      // Supabase advises against awaiting other Auth calls within its callback.
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        queueMicrotask(() => callback(session?.user.id ?? null));
      });
      return () => data.subscription.unsubscribe();
    },
    async getUser() {
      const { data: session, error: sessionError } =
        await client.auth.getSession();
      if (sessionError)
        throw isTemporaryAuthError(sessionError)
          ? new AuthConnectionError(
              "Session restoration is temporarily unavailable.",
            )
          : new Error("Session restoration failed.");
      if (!session.session) return null;
      // getSession is only a local hint. Verify the user with Auth before granting UI state.
      const { data, error } = await client.auth.getUser();
      if (error)
        throw isTemporaryAuthError(error)
          ? new AuthConnectionError(
              "Session verification is temporarily unavailable.",
            )
          : new Error(
              "Your session expired or could not be verified. Sign out and try again.",
            );
      return data.user;
    },
    async eligibleProfile(userId) {
      const {
        data: eligible,
        error,
        status,
      } = await client.rpc("current_user_is_eligible");
      if (error)
        throw status === 0 || status >= 500
          ? new AuthConnectionError(
              "University access is temporarily unavailable.",
            )
          : new Error(
              "University access could not be checked. Try again when connected.",
            );
      if (eligible !== true) return false;
      const {
        data: profile,
        error: profileError,
        status: profileStatus,
      } = await client
        .from("profiles")
        .select("id")
        .eq("id", userId)
        .maybeSingle();
      if (profileError || !profile)
        throw profileError && (profileStatus === 0 || profileStatus >= 500)
          ? new AuthConnectionError(
              "Account verification is temporarily unavailable.",
            )
          : new Error(
              "Your account profile is not ready. Contact the technical operator through the agreed channel.",
            );
      return true;
    },
    async beginSignIn() {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback`,
          skipBrowserRedirect: true,
          scopes: "openid email profile",
          queryParams: { hd: UNIVERSITY_DOMAIN, prompt: "select_account" },
        },
      });
      if (error || !data.url)
        throw new Error(
          "Google sign-in could not start. Check your connection and try again.",
        );
      return data.url;
    },
    async exchangeCode(code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error)
        throw new Error(
          "Sign-in could not finish. The link may have expired or opened in another browser. Start again in your normal browser.",
        );
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error)
        throw new Error(
          "Sign-out could not finish. Private views are locked. Reconnect and retry sign-out before sharing this device.",
        );
    },
  };
}

export function isEligibleUser(user: User): boolean {
  return (
    hasUniversityEmail(user.email) &&
    user.app_metadata.provider === "google" &&
    !user.is_anonymous
  );
}
