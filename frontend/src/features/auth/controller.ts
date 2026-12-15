import type { QueryClient } from "@tanstack/react-query";
import type { AuthGateway } from "./gateway";
import { isEligibleUser, AuthConnectionError } from "./gateway";
import { isInAppBrowser, oauthCallbackMessage, OPEN_IN_BROWSER } from "./policy";
import { clearApplyIntent } from "@/features/apply/apply-intent";
import { clearReviewIntent } from "@/features/beta/review-intent";
import { clearInviteIntent } from "@/features/classes/invite-intent";

export type AuthState =
  | { status: "unconfigured"; message: string }
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "pending-access"; userId: string; email: string; verificationError?: string }
  | { status: "error"; message: string; timedOut?: boolean };

export class AuthController {
  private state: AuthState;
  private listeners = new Set<() => void>();
  private generation = 0;
  private unsubscribe: (() => void) | undefined;
  private started: Promise<void> | undefined;
  private callbackInProgress = false;
  private locked = false;
  private lastVerifiedUserId: string | undefined;
  private signInTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private gateway: AuthGateway | null,
    private cache: QueryClient,
    configError?: string,
  ) {
    this.state = gateway
      ? { status: "loading" }
      : {
          status: "unconfigured",
          message: configError ?? "Sign-in is not configured.",
        };
  }
  getSnapshot = (): AuthState => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(state: AuthState) {
    if (state.status !== "loading") this.stopSignInTimer();
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  private stopSignInTimer() {
    clearTimeout(this.signInTimer);
    this.signInTimer = undefined;
  }
  private watchSignIn() {
    // Initial session events can repeat while the same check is pending.
    if (this.signInTimer !== undefined) return;
    this.signInTimer = setTimeout(() => {
      ++this.generation;
      this.locked = true;
      if (this.callbackInProgress) this.gateway?.cancelExchange?.();
      this.callbackInProgress = false;
      this.clearPrivateState();
      this.set({
        status: "error",
        timedOut: true,
        message: "Sign-in took too long. Check your connection and try again.",
      });
    }, 30_000);
  }
  private clearPrivateState() {
    // Cancel first; clear immediately, so a delayed request cannot restore another account's data.
    void this.cache.cancelQueries();
    this.cache.clear();
  }
  start(url: URL, scrubCallback: () => void): Promise<void> {
    if (this.started) return this.started;
    this.started = this.initialize(url, scrubCallback);
    return this.started;
  }
  private async initialize(url: URL, scrubCallback: () => void) {
    if (!this.gateway) {
      if (url.pathname === "/auth/callback") scrubCallback();
      return;
    }
    this.callbackInProgress = url.pathname === "/auth/callback";
    this.unsubscribe = this.gateway.onChange((userId) => {
      if (!this.callbackInProgress && !this.locked) void this.refresh(userId);
    });
    if (this.callbackInProgress) {
      const params = new URLSearchParams(url.search);
      const fragment = new URLSearchParams(url.hash.slice(1));
      scrubCallback(); // Remove OAuth codes and provider errors before rendering or navigation.
      const message =
        oauthCallbackMessage(params) ?? oauthCallbackMessage(fragment);
      const code = params.get("code");
      if (!message && !code) {
        // A successful callback removes its one-time code. On reload, verify
        // the saved session instead of requiring the code a second time.
        // After logout, no saved session means normal signed-out state.
        await this.refresh();
        this.callbackInProgress = false;
        return;
      }
      if (message || !code) {
        this.callbackInProgress = false;
        this.locked = true;
        this.clearPrivateState();
        this.set({
          status: "error",
          message:
            message ??
            "No sign-in code was received. Start Google sign-in again.",
        });
        return;
      }
      const generation = ++this.generation;
      this.watchSignIn();
      try {
        await this.gateway.exchangeCode(code);
        if (generation !== this.generation) return;
      } catch (error) {
        if (generation !== this.generation) return;
        this.callbackInProgress = false;
        this.locked = true;
        this.clearPrivateState();
        this.set({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Sign-in could not finish.",
        });
        return;
      }
      this.callbackInProgress = false;
    }
    await this.refresh();
  }
  async refresh(eventUserId?: string | null) {
    if (!this.gateway || this.locked) return;
    const generation = ++this.generation;
    const sameAccount =
      this.state.status === "pending-access" &&
      this.state.userId === eventUserId;
    if (!sameAccount) {
      this.watchSignIn();
      this.clearPrivateState();
      this.set({ status: "loading" });
    }
    try {
      const user = await this.gateway.getUser();
      if (generation !== this.generation) return;
      if (this.lastVerifiedUserId && this.lastVerifiedUserId !== user?.id) {
        clearInviteIntent();
        clearApplyIntent();
      }
      this.lastVerifiedUserId = user?.id;
      if (!user) {
        this.clearPrivateState();
        this.set({ status: "signed-out" });
        return;
      }
      if (sameAccount && user.id !== eventUserId) {
        this.watchSignIn();
        this.clearPrivateState();
        this.set({ status: "loading" });
      }
      if (
        !isEligibleUser(user) ||
        !(await this.gateway.eligibleProfile(user.id))
      ) {
        if (generation !== this.generation) return;
        this.locked = true;
        this.clearPrivateState();
        this.set({
          status: "error",
          message:
            "This account is not eligible. Use your adnu.edu.ph Google account. University login does not grant class access.",
        });
        return;
      }
      if (generation === this.generation)
        this.set({ status: "pending-access", userId: user.id, email: user.email ?? "" });
    } catch (error) {
      if (generation === this.generation) {
        // Keep this account's open in-memory draft mounted through a failed
        // background recheck, but lock its controls until verification succeeds.
        // An actual account change/denial still clears everything above.
        if (
          error instanceof AuthConnectionError &&
          sameAccount &&
          this.state.status === "pending-access" &&
          this.state.userId === eventUserId
        ) {
          this.set({
            status: "pending-access",
            userId: eventUserId,
            email: this.state.email,
            verificationError:
              "Session recheck failed. Your draft remains in this page. Reconnect and recheck before making changes.",
          });
          return;
        }
        this.clearPrivateState();
        this.set({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Session verification failed.",
        });
      }
    }
  }
  async signIn(beforeSignIn?: () => void) {
    if (!this.gateway) return;
    if (isInAppBrowser(navigator.userAgent)) {
      this.set({ status: "error", message: OPEN_IN_BROWSER });
      return;
    }
    clearReviewIntent();
    beforeSignIn?.();
    // Only the new callback page can complete this redirect.
    this.locked = true;
    const generation = ++this.generation;
    this.watchSignIn();
    this.clearPrivateState();
    this.set({ status: "loading" });
    try {
      const url = await this.gateway.beginSignIn();
      if (generation === this.generation && url) window.location.assign(url);
    } catch (error) {
      if (generation !== this.generation) return;
      this.set({
        status: "error",
        message: error instanceof Error ? error.message : "Sign-in failed.",
      });
    }
  }
  async signOut() {
    if (!this.gateway) return;
    this.stopSignInTimer();
    if (this.callbackInProgress) this.gateway.cancelExchange?.();
    this.callbackInProgress = false;
    clearInviteIntent();
    clearApplyIntent();
    clearReviewIntent();
    this.lastVerifiedUserId = undefined;
    this.locked = true;
    ++this.generation;
    this.clearPrivateState();
    this.set({ status: "loading" });
    try {
      await this.gateway.signOut();
      this.clearPrivateState();
      this.locked = false;
      this.set({ status: "signed-out" });
    } catch (error) {
      this.set({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Sign-out failed. Reconnect and retry.",
      });
    }
  }
  dispose() {
    this.stopSignInTimer();
    if (this.callbackInProgress) this.gateway?.cancelExchange?.();
    ++this.generation;
    this.unsubscribe?.();
    this.listeners.clear();
  }
}
