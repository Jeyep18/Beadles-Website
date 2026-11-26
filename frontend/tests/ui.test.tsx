import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import type { AuthGateway } from "@/features/auth/gateway";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { AuthController } from "@/features/auth/controller";
import { AuthContext } from "@/features/auth/context";
import { makeRouter } from "@/app/router";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { ErrorBoundary } from "@/components/error-boundary";

function show(controller: AuthController, path = "/") {
  const router = makeRouter();
  router.update({ history: createMemoryHistory({ initialEntries: [path] }) });
  return render(
    <AuthContext.Provider value={controller}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
}
describe("local UI", () => {
  it("shows unavailable configuration, with no fake signed-in account", async () => {
    show(
      new AuthController(null, new QueryClient(), "Sign-in is not configured."),
    );
    expect(
      await screen.findByRole("heading", { name: "Sign-in unavailable" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeDisabled();
    expect(screen.getByText(/Student sign-in is optional/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" }))
      .toHaveAttribute("href", "/help#privacy");
    expect(
      screen.queryByText("Signed in. Class access is pending."),
    ).not.toBeInTheDocument();
  });
  it("protects the pending-access route when signed out", async () => {
    show(new AuthController(null, new QueryClient()), "/access");
    expect(
      await screen.findByRole("heading", { name: "Sign in to Beadle" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Signed in/ }),
    ).not.toBeInTheDocument();
  });
  it("offers only Google sign-in and disables it offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(
      <AuthContext.Provider value={new AuthController(null, new QueryClient())}>
        <GoogleSignIn />
      </AuthContext.Provider>,
    );
    expect(screen.getByRole("button")).toBeDisabled();
  });
  it("provides the privacy notice without signing in", async () => {
    show(new AuthController(null, new QueryClient()), "/help#privacy");
    const notice = await screen.findByRole("region", {
      name: "Privacy and data use",
    });
    expect(notice).toHaveAttribute("id", "privacy");
    expect(
      screen.getByText(/Declining it does not count as an absence/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" }))
      .not.toBeInTheDocument();
  });
  it("provides a safe unknown-route state", async () => {
    show(new AuthController(null, new QueryClient()), "/not-a-route");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
  });
  it("contains unexpected rendering errors without exposing error details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Broken(): never {
      throw new Error("PRIVATE DIAGNOSTIC");
    }
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(
      screen.getByRole("heading", { name: "Something went wrong" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("PRIVATE DIAGNOSTIC")).not.toBeInTheDocument();
  });
  it("navigation works with keyboard activation", async () => {
    show(new AuthController(null, new QueryClient()));
    const link = await screen.findByRole("link", { name: "Pilot information" });
    link.focus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("heading", { name: "Pilot information" }),
    ).toBeInTheDocument();
  });
  it("renders safe auth failure text and a session-clearing action", async () => {
    const gateway: AuthGateway = {
      onChange: () => () => {},
      getUser: async () => {
        throw new Error("Your session expired. Sign out and try again.");
      },
      eligibleProfile: async () => false,
      beginSignIn: async () => {
        throw new Error("Google sign-in could not start.");
      },
      exchangeCode: async () => {},
      signOut: async () => {},
    };
    const controller = new AuthController(gateway, new QueryClient());
    await controller.refresh();
    show(controller);
    expect(
      await screen.findByRole("heading", { name: "Sign-in needs attention" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Your session expired. Sign out and try again."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(
      await screen.findByText("Google sign-in could not start."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out / clear session" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Sign-in needs attention" }),
    ).not.toBeInTheDocument();
  });
  it("verified login reveals pending access without management controls", async () => {
    const gateway: AuthGateway = {
      onChange: () => () => {},
      getUser: async () =>
        ({
          id: "synthetic-user",
          email: "synthetic@adnu.edu.ph",
          app_metadata: { provider: "google" },
        }) as User,
      eligibleProfile: async () => true,
      beginSignIn: async () => {},
      exchangeCode: async () => {},
      signOut: async () => {},
    };
    const controller = new AuthController(gateway, new QueryClient());
    await controller.refresh();
    show(controller, "/access");
    expect(
      await screen.findByRole("heading", { name: "No class access yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No class-management permission has been granted/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Create class/ }),
    ).not.toBeInTheDocument();
  });
});
