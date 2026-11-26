import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import type { AuthGateway } from "@/features/auth/gateway";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { AuthController } from "@/features/auth/controller";
import { AuthContext } from "@/features/auth/context";
import { ClassesContext } from "@/features/classes/context";
import type { ClassesGateway, WorkspaceData } from "@/features/classes/gateway";
import { captureInviteIntent, clearInviteIntent, readInviteIntent } from "@/features/classes/invite-intent";
import { clearOnboardingSeen, markOnboardingSeen } from "@/features/auth/onboarding";
import { makeRouter } from "@/app/router";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { ErrorBoundary } from "@/components/error-boundary";

function show(
  controller: AuthController,
  path = "/",
  classesGateway: ClassesGateway | null = null,
) {
  const router = makeRouter();
  router.update({ history: createMemoryHistory({ initialEntries: [path] }) });
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cache}>
      <AuthContext.Provider value={controller}>
        <ClassesContext.Provider value={classesGateway}>
          <RouterProvider router={router} />
        </ClassesContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

function signedInGateway(email = "synthetic@adnu.edu.ph"): AuthGateway {
  return {
    onChange: () => () => {},
    getUser: async () =>
      ({
        id: "synthetic-user",
        email,
        app_metadata: { provider: "google" },
      }) as User,
    eligibleProfile: async () => true,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: async () => {},
  };
}

function emptyWorkspace(canCreate: boolean): WorkspaceData {
  return {
    canCreate,
    classes: [],
    enrollments: [],
    requests: [],
    invites: [],
  };
}
describe("local UI", () => {
  it("shows unavailable configuration, with no fake signed-in account", async () => {
    show(
      new AuthController(null, new QueryClient(), "Sign-in is not configured."),
    );
    expect(
      await screen.findByRole("heading", { name: "Class attendance, in one place" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Sign-in unavailable" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeDisabled();
    expect(screen.getByRole("complementary", { name: "Sample attendance register" })).toBeInTheDocument();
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
    expect(screen.queryByRole("button", { name: "Sign in with Google" }))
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
      screen.getByRole("button", { name: "Sign in with Google" }),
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

  it("verifies approved beadle access on the post-sign-in role chooser", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    const classesGateway: ClassesGateway = {
      load: vi.fn(async () => emptyWorkspace(true)),
      command: vi.fn(),
    };
    show(controller, "/", classesGateway);
    expect(
      await screen.findByRole("heading", { name: "How will you use Beadle?" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Beadle/ }));
    expect(
      await screen.findByRole("heading", { name: "Beadle workspace" }),
    ).toBeInTheDocument();
    expect(classesGateway.load).toHaveBeenCalledWith("synthetic-user");
    expect(
      screen.getByRole("link", { name: "Continue to workspace" }),
    ).toHaveAttribute("href", "/access/classes");
  });

  it("shows the developer contact notice when beadle access is denied", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    const gateway = signedInGateway("student.synthetic@adnu.edu.ph");
    const signOutSpy = vi.spyOn(gateway, "signOut");
    const controller = new AuthController(gateway, new QueryClient());
    await controller.refresh();
    const classesGateway: ClassesGateway = {
      load: vi.fn(async () => emptyWorkspace(false)),
      command: vi.fn(),
    };
    show(controller, "/", classesGateway);
    await userEvent.click(await screen.findByRole("button", { name: /Beadle/ }));
    expect(
      await screen.findByRole("heading", { name: "Beadle access required" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/John Francis Espiritu/)).toBeInTheDocument();
    expect(screen.getByText(/Facebook/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Continue as student" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Student workspace" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Beadle/ }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Use another account" }),
    );
    expect(signOutSpy).toHaveBeenCalledOnce();
  });

  it("distinguishes permission check failure from denial and supports retry", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    const load = vi
      .fn<ClassesGateway["load"]>()
      .mockRejectedValueOnce(new Error("Temporary network error"))
      .mockResolvedValueOnce(emptyWorkspace(true));
    show(controller, "/", { load, command: vi.fn() });
    await userEvent.click(await screen.findByRole("button", { name: /Beadle/ }));
    expect(
      await screen.findByRole("heading", { name: "Beadle access check unavailable" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Beadle access required" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByRole("heading", { name: "Beadle workspace" }),
    ).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("suggests student path and preserves invite intent across role selection", async () => {
    clearOnboardingSeen();
    const token = "cd".repeat(32);
    captureInviteIntent(new URL(`http://localhost/#join=${token}`), vi.fn());
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/", { load: vi.fn(), command: vi.fn() });
    expect(await screen.findByText(/Suggested · Invite ready/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Student/ }));
    expect(
      await screen.findByRole("heading", { name: "Student workspace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Continue to classes" }),
    ).toHaveAttribute("href", "/access/classes");
    expect(readInviteIntent()).toBe(token);
    clearInviteIntent();
  });

  it("skips the role chooser after first sign-in and reopens it from the Account page", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    markOnboardingSeen("synthetic-user");

    // Returning visit to / skips the chooser and goes directly to the workspace.
    const returning = show(controller, "/");
    expect(
      await screen.findByRole("heading", { name: "Class access pending" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "How will you use Beadle?" }),
    ).not.toBeInTheDocument();
    returning.unmount();

    // Account page exposes the feature guide link, which reopens the chooser.
    show(controller, "/access/account");
    const guideLink = await screen.findByRole("link", {
      name: "View feature guide",
    });
    await userEvent.click(guideLink);
    expect(
      await screen.findByRole("heading", { name: "How will you use Beadle?" }),
    ).toBeInTheDocument();
    clearOnboardingSeen();
  });
});
