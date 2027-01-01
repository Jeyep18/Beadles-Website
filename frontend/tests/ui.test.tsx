import { setApplyIntent } from "@/features/apply/apply-intent";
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
import { acknowledgeTour, clearOnboardingSeen, markOnboardingSeen, resetPreviewTour, shouldAnnounceTour } from "@/features/auth/onboarding";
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
      await screen.findByRole("heading", { name: "Take attendance. Check your mark." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Sign-in unavailable" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeDisabled();
    expect(screen.getByRole("complementary", { name: "Attendance register preview" })).toBeInTheDocument();
    expect(screen.getByText(/Student sign-in is optional/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Privacy" })[0])
      .toHaveAttribute("href", "/privacy");
    expect(
      screen.queryByText("Signed in. Class access is pending."),
    ).not.toBeInTheDocument();
  });
  it("shows only Amihan's mark in the landing page student preview", async () => {
    show(new AuthController(null, new QueryClient()));
    const mark = await screen.findByRole("status", { name: /Amihan/ });
    expect(mark).toHaveTextContent("Present");
    await userEvent.click(screen.getByRole("radio", { name: "Late for Cruz, Amihan" }));
    await userEvent.click(screen.getByRole("radio", { name: "Present for Reyes, Marco" }));
    expect(mark).toHaveTextContent("Late");
  });
  it("protects the pending-access route when signed out", async () => {
    show(new AuthController(null, new QueryClient()), "/access");
    expect(
      await screen.findByRole("heading", { name: "Sign in to Beadles++" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try the demo" })).toHaveAttribute(
      "href",
      "/demo",
    );
    expect(screen.getByText("No sign-in needed")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Apply" }),
    ).toHaveAttribute("href", "/apply");
    // Without a launch status the hero stays in the closed layout.
    expect(
      screen.getByRole("link", { name: "Beadle applications & status" }),
    ).toHaveAttribute("href", "/apply");
    expect(
      screen.queryByRole("link", { name: /Apply for early access/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Signed in/ }),
    ).not.toBeInTheDocument();
  });
  it("switches the landing buttons when the server opens applications", async () => {
    let open = false;
    const gateway = {
      applicationsOpen: async () => open,
      launchStatus: async () => ({ applicationsOpen: open, appHold: true }),
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;
    const first = show(new AuthController(null, new QueryClient()), "/", gateway);
    expect(await screen.findByText(/Workspace access is currently paused/)).toBeVisible();
    expect(
      await screen.findByRole("link", { name: "Beadle applications & status" }),
    ).toHaveAttribute("href", "/apply");
    expect(screen.getAllByRole("link", { name: /Try the demo/ })[0]).toHaveAttribute("href", "/demo");
    first.unmount();

    open = true;
    show(new AuthController(null, new QueryClient()), "/", gateway);
    expect(await screen.findByText(/Workspace access is currently paused/)).toBeVisible();
    expect(
      await screen.findByRole("link", { name: /Apply for early access/ }),
    ).toHaveAttribute("href", "/apply");
    expect(screen.getAllByRole("link", { name: /Try the demo/ })[0]).toHaveAttribute("href", "/demo");
    expect(
      screen.queryByRole("link", { name: "Beadle applications & status" }),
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
    show(new AuthController(null, new QueryClient()), "/privacy");
    const notice = await screen.findByRole("region", {
      name: "Privacy and data use",
    });
    expect(notice).toHaveAttribute("id", "privacy");
    expect(screen.getByText(/John may also email you directly/)).toHaveTextContent(
      /When automated updates are enabled, Beadles\+\+ uses Resend/,
    );
    expect(
      screen.getAllByText(/Student sign-in (is|remains) optional/i).length,
    ).toBeGreaterThan(0);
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
    const link = (await screen.findAllByRole("link", { name: "Privacy" }))[0]!;
    link.focus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("heading", { name: "Privacy and data use" }),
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
      await screen.findByText(/Class access is unavailable/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Create class/ }),
    ).not.toBeInTheDocument();
  });

  it.each([true, false])("offers the tour on first ordinary sign-in with manager access %s", async canCreate => {
    clearInviteIntent();
    resetPreviewTour("synthetic-user");
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    const command = vi.fn();
    show(controller, "/auth/callback", { applicationsOpen: async () => true, load: async () => emptyWorkspace(canCreate), command });
    expect(await screen.findByRole("heading", { name: /Was I marked present/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /skip/i }));
    expect(await screen.findByRole("heading", { name: "Classes" })).toBeVisible();
    expect(shouldAnnounceTour("synthetic-user")).toBe(false);
    expect(command).not.toHaveBeenCalled();
  });

  it("shows the closed notice instead of the application form to signed-in applicants", async () => {
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/apply", {
      applicationsOpen: async () => false,
      load: async () => emptyWorkspace(false),
      command: vi.fn(),
    });
    expect(await screen.findByText("Early access applications are currently closed")).toBeVisible();
    expect(screen.queryByLabelText(/Full name/i)).not.toBeInTheDocument();
  });

  it("lets a verified user submit a private beadle application on /apply", async () => {
    const user = userEvent.setup();
    const controller = new AuthController(
      signedInGateway("applicant.synthetic@adnu.edu.ph"),
      new QueryClient(),
    );
    await controller.refresh();
    let submitted = false;
    const classesGateway: ClassesGateway = {
      applicationsOpen: async () => true,
      load: vi.fn(async () => ({
        ...emptyWorkspace(false),
        managerAccessOpen: false,
        application: submitted
          ? {
              id: "app-1",
              user_id: "synthetic-user",
              applicant_email: "applicant.synthetic@adnu.edu.ph",
              applicant_name: "Cruz, Amihan",
              referral_source: "Classmate",
              status: "pending" as const,
              notice_version: "2026-11-27",
              submitted_at: "2026-11-28T03:00:00Z",
              reviewed_at: null,
            }
          : null,
      })),
      command: vi.fn(async (action) => {
        if (action === "submit_beadle_application") submitted = true;
        return { id: "app-1", state: "pending" };
      }),
    };
    show(controller, "/apply", classesGateway);
    expect(
      await screen.findByDisplayValue("applicant.synthetic@adnu.edu.ph"),
    ).toBeInTheDocument();
    expect(screen.getByText("New beadle approvals are paused")).toBeVisible();
    expect(screen.getByText(/You can still check your application status here/)).toBeVisible();
    expect(screen.getByText(/reviews each request personally/)).toBeVisible();
    await user.type(screen.getByLabelText(/Full name/i), "Cruz, Amihan");
    await user.type(
      screen.getByLabelText(/How did you hear about Beadles\+\+/i),
      "Classmate",
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(
      screen.getByRole("button", { name: /Submit access request/i }),
    );
    expect(classesGateway.command).toHaveBeenCalledWith(
      "submit_beadle_application",
      expect.objectContaining({
        applicant_name: "Cruz, Amihan",
        referral_source: "Classmate",
      }),
      expect.any(String),
    );
    expect(
      await screen.findByRole("heading", { name: /Pending review/i }),
    ).toBeInTheDocument();
  });

  it("preserves an application callback destination", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    setApplyIntent();
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/auth/callback", { applicationsOpen: async () => true, load: async () => emptyWorkspace(false), command: vi.fn() });
    expect(await screen.findByRole("heading", { name: "Request beadle access" })).toBeVisible();
  });

  it("returns a skipped Profile replay to the guide without rearming the announcement", async () => {
    markOnboardingSeen("synthetic-user");
    acknowledgeTour("synthetic-user");
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/guide");
    await userEvent.click(await screen.findByRole("button", { name: /Replay the tour/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Skip" }));
    expect(await screen.findByRole("heading", { name: "Feature guide" })).toBeVisible();
    expect(shouldAnnounceTour("synthetic-user")).toBe(false);
  });

  it("preserves an invitation on first sign-in", async () => {
    clearOnboardingSeen();
    const token = "cd".repeat(32);
    captureInviteIntent(new URL(`http://localhost/#join=${token}`), vi.fn());
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/auth/callback", { applicationsOpen: async () => true, load: async () => emptyWorkspace(false), command: vi.fn() });
    expect(await screen.findByRole("heading", { name: "Join via invitation link" })).toBeVisible();
    expect(readInviteIntent()).toBe(token);
    clearInviteIntent();
  });

  it("dismisses the current announcement per account across restored workspace visits", async () => {
    resetPreviewTour("synthetic-user");
    markOnboardingSeen("synthetic-user");
    markOnboardingSeen("other-user");
    localStorage.setItem("beadle.tour-announcement.v0", JSON.stringify(["synthetic-user"]));
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    const restored = show(controller, "/classes");
    await userEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    restored.unmount();
    show(controller, "/classes");
    await screen.findByText(/Class access is unavailable/);
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(shouldAnnounceTour("other-user")).toBe(true);
  });

  it("skips the role chooser after first sign-in and exposes guide from Account", async () => {
    clearInviteIntent();
    clearOnboardingSeen();
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    markOnboardingSeen("synthetic-user");

    // Returning visit to / skips the chooser and goes directly to /classes.
    const returning = show(controller, "/");
    expect(
      await screen.findByText(/Class access is unavailable/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Was I marked present/ }),
    ).not.toBeInTheDocument();
    returning.unmount();

    // Account page exposes the feature guide link.
    show(controller, "/access/account");
    const guideLink = await screen.findByRole("link", {
      name: /Feature guide/i,
    });
    expect(guideLink).toHaveAttribute("href", "/guide");
    clearOnboardingSeen();
  });

  it("exposes John's portfolio, GitHub, and contact options on About Beadles++", async () => {
    show(new AuthController(null, new QueryClient()), "/about");
    expect(
      await screen.findByRole("heading", { name: "About Beadles++" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Web portfolio/i })).toHaveAttribute(
      "href",
      "https://johnfrancisespiritu.vercel.app/",
    );
    expect(screen.getByRole("link", { name: /GitHub/i })).toHaveAttribute(
      "href",
      "https://github.com/Jeyep18",
    );
  });

  it("renders the 1-5 star rating selector on Send feedback", async () => {
    const controller = new AuthController(signedInGateway(), new QueryClient());
    await controller.refresh();
    show(controller, "/feedback");
    const fiveStar = await screen.findByRole("radio", { name: /5 stars/i });
    expect(fiveStar).toHaveAttribute("aria-checked", "false");
    await userEvent.click(fiveStar);
    expect(fiveStar).toHaveAttribute("aria-checked", "true");
    await userEvent.hover(screen.getByRole("radio", { name: /2 stars/i }));
    expect(fiveStar.querySelector("svg")).toHaveClass("fill-current");
    expect(screen.getByText(/5 \/ 5 · Excellent/)).toBeInTheDocument();
  });

  it("leads landing and About with Start managing classes when self-service activation is open", async () => {
    let status = {
      applicationsOpen: false,
      appHold: false,
      activationOpen: true,
      classCreationOpen: true,
      capacityRequestsOpen: true,
    };
    const gateway = {
      applicationsOpen: async () => status.applicationsOpen,
      launchStatus: async () => status,
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;

    const landing = show(new AuthController(null, new QueryClient()), "/", gateway);
    expect(
      await screen.findByRole("link", { name: /Start managing classes/ }),
    ).toHaveAttribute("href", "/apply");
    expect(screen.getAllByRole("link", { name: /Try the demo/ })[0]).toHaveAttribute("href", "/demo");
    expect(
      screen.getByText(/Sign in with your @adnu\.edu\.ph account to create a class\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Student sign-in" })).toHaveAttribute(
      "href",
      "#student-sign-in",
    );
    expect(screen.queryByRole("link", { name: /Apply for early access/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Beadle applications & status" })).not.toBeInTheDocument();
    landing.unmount();

    const aboutOpen = show(new AuthController(null, new QueryClient()), "/about", gateway);
    expect(
      await screen.findByRole("link", { name: /Start managing classes/ }),
    ).toHaveAttribute("href", "/apply");
    aboutOpen.unmount();

    status = { ...status, activationOpen: false, applicationsOpen: true };
    const aboutManual = show(new AuthController(null, new QueryClient()), "/about", gateway);
    expect(
      await screen.findByRole("link", { name: /Apply for early access/ }),
    ).toHaveAttribute("href", "/apply");
    aboutManual.unmount();

    status = { ...status, activationOpen: false, applicationsOpen: false };
    show(new AuthController(null, new QueryClient()), "/about", gateway);
    expect(
      await screen.findByRole("link", { name: "Beadle applications & status" }),
    ).toHaveAttribute("href", "/apply");
  });

  it("keeps neutral buttons during a hold or loading and hides the create-class hint when creation is closed", async () => {
    const heldGateway = {
      applicationsOpen: async () => false,
      launchStatus: async () => ({
        applicationsOpen: false,
        appHold: true,
        activationOpen: true,
        classCreationOpen: true,
        capacityRequestsOpen: true,
      }),
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;

    const heldLanding = show(new AuthController(null, new QueryClient()), "/", heldGateway);
    expect(await screen.findByText(/Workspace access is currently paused/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
    expect(screen.queryByRole("link", { name: /Start managing classes/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in with your @adnu\.edu\.ph account to create a class\./)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Student sign-in" })).toHaveAttribute(
      "href",
      "#student-sign-in",
    );
    heldLanding.unmount();

    const heldAbout = show(new AuthController(null, new QueryClient()), "/about", heldGateway);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
    expect(screen.queryByRole("link", { name: /Start managing classes/ })).not.toBeInTheDocument();
    heldAbout.unmount();

    const creationClosedGateway = {
      applicationsOpen: async () => false,
      launchStatus: async () => ({
        applicationsOpen: false,
        appHold: false,
        activationOpen: true,
        classCreationOpen: false,
        capacityRequestsOpen: false,
      }),
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;

    const creationClosedLanding = show(
      new AuthController(null, new QueryClient()),
      "/",
      creationClosedGateway,
    );
    expect(await screen.findByRole("link", { name: /Start managing classes/ })).toHaveAttribute(
      "href",
      "/apply",
    );
    expect(screen.queryByText(/Sign in with your @adnu\.edu\.ph account to create a class\./)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Student sign-in" })).toHaveAttribute(
      "href",
      "#student-sign-in",
    );
    creationClosedLanding.unmount();

    const loadingGateway = {
      applicationsOpen: () => new Promise<boolean>(() => {}),
      launchStatus: () => new Promise(() => {}),
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;

    const loadingLanding = show(new AuthController(null, new QueryClient()), "/", loadingGateway);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
    expect(screen.queryByRole("link", { name: /Start managing classes/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Apply for early access/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in with your @adnu\.edu\.ph account to create a class\./)).not.toBeInTheDocument();
    loadingLanding.unmount();

    show(new AuthController(null, new QueryClient()), "/about", loadingGateway);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
  });

  it("keeps neutral wording on landing and About if launch status fails", async () => {
    const failing = {
      applicationsOpen: async () => {
        throw new Error("offline");
      },
      launchStatus: async () => {
        throw new Error("offline");
      },
      load: vi.fn(),
      command: vi.fn(),
    } as unknown as ClassesGateway;

    const landing = show(new AuthController(null, new QueryClient()), "/", failing);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
    expect(screen.queryByRole("link", { name: /Start managing classes/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Apply for early access/ })).not.toBeInTheDocument();
    landing.unmount();

    show(new AuthController(null, new QueryClient()), "/about", failing);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" })).toHaveAttribute(
      "href",
      "/apply",
    );
  });

  it("documents self-service class slots and fallback applications on Guide", async () => {
    show(new AuthController(null, new QueryClient()), "/guide");
    expect(await screen.findByRole("heading", { name: "Feature guide" })).toBeInTheDocument();
    expect(screen.queryByText(/Requires manual beadle access approval/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Up to 2 active classes by default/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Archive a class to free a slot, or request more slots up to 10; John reviews each request\./)).toBeInTheDocument();
    expect(screen.getAllByText(/Applications on the beadle access page apply while self-service is closed\./).length).toBeGreaterThan(0);
  });

  it("renders the 2027-01-02 privacy notice wording across sections 1, 4 and 5", async () => {
    show(new AuthController(null, new QueryClient()), "/privacy");
    expect(await screen.findByText("Notice version 2027-01-02")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "1. Class management access and class slots" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You do not need manual approval while self-service access is open\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/If you ask for more class slots, Beadles\+\+ stores the number you asked for/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Email alerts to John show only how many slot requests are waiting, not who sent them\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "GitHub runs the nightly backup and stores the encrypted copies for 14 days. One encrypted copy a month is also kept in John's private storage and replaces the previous one. If the app fails, it sends a technical report with the error type, screen, app version and browser. Reports never include names, emails, class details, attendance or error text, and are deleted after 30 days.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Requests for more class slots, including their reasons and notes, are deleted 12 months after they are sent\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/we keep your sign-in record \(account identifier, email address and Google account name\) and the suspended status while the suspension applies/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Only the beadle who manages a class can view the full class list/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/John can see each class manager's email address, name if they applied for access, status, activation date, slot limit and number of active classes\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/GitHub runs the encrypted nightly backups/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/processed by Cloudflare, GitHub, and Resend outside the Philippines\./),
    ).toBeInTheDocument();
  });
});
