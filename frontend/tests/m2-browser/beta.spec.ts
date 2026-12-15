import { expect, test, type Page } from "@playwright/test";
import { PRIVACY_NOTICE_VERSION } from "../../src/features/classes/model";

const applicationId = "00000000-0000-4000-8000-000000000012";
const path = `/beta-review/${applicationId}`;
const project = "https://synthetic-project.supabase.co";
const now = "2026-11-28T03:00:00Z";
const applicant = {
  applicant_name: "Fictional Applicant",
  applicant_email: "fictional-applicant@adnu.edu.ph",
  referral_source: "Department group chat",
  submitted_at: now,
  status: "pending",
};

async function mockReview(page: Page, role: "operator" | "ordinary" | "beadle", signedIn = true) {
  const user = {
    id: "00000000-0000-4000-8000-000000000123",
    email: `${role}@adnu.edu.ph`,
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: now,
  };
  const token = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: user.id, exp: 4102444800 })).toString("base64url")}.SYNTHETIC_SIGNATURE`;
  const session = {
    access_token: token,
    refresh_token: "SYNTHETIC_REFRESH",
    expires_at: 4102444800,
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
  if (signedIn) {
    await page.addInitScript((session) => {
      localStorage.setItem("beadle.auth", JSON.stringify(session));
    }, session);
  }

  let status = "pending";
  const actions: string[] = [];
  const calls: string[] = [];
  await page.route(`${project}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    // Shell-level launch switch; not part of the review call contract asserted below.
    if (url.pathname.endsWith("/rpc/launch_status")) {
      return route.fulfill({ json: { applications_open: false, app_hold: false } });
    }
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === "/auth/v1/authorize") {
      const callback = url.searchParams.get("redirect_to");
      expect(new URL(callback!).pathname).toBe("/auth/callback");
      return route.fulfill({ status: 302, headers: { location: `${callback}?code=SYNTHETIC_ONLY` } });
    }
    if (url.pathname === "/auth/v1/token") return route.fulfill({ json: session });
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: user });
    if (url.pathname.endsWith("/current_user_is_eligible")) return route.fulfill({ json: true });
    if (url.pathname.endsWith("/profiles")) return route.fulfill({ json: [{ id: user.id }] });
    if (url.pathname.endsWith("/privacy_consents")) {
      return route.fulfill({ json: [{ notice_version: PRIVACY_NOTICE_VERSION, accepted_at: now }] });
    }
    if (url.pathname.endsWith("/activate_pilot_permission")) return route.fulfill({ json: role === "beadle" });
    if (url.pathname.endsWith("/get_beta_application")) {
      expect(method).toBe("GET");
      expect(url.searchParams.get("p_application_id")).toBe(applicationId);
      return role === "operator"
        ? route.fulfill({ json: { ...applicant, status } })
        : route.fulfill({ status: 403, json: { code: "42501" } });
    }
    if (url.pathname.endsWith("/decide_beta_application")) {
      expect(method).toBe("POST");
      expect(role).toBe("operator");
      const body = request.postDataJSON();
      expect(body.p_application_id).toBe(applicationId);
      actions.push(body.p_decision);
      if (status !== "pending") return route.fulfill({ status: 409, json: { code: "PT409" } });
      status = body.p_decision;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  return { actions, calls };
}

test("Messenger shows browser instructions without starting OAuth", async ({ page }) => {
  const { calls } = await mockReview(page, "ordinary", false);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { value: "Mobile [FBAN/MessengerForiOS;FBAV/123]" });
  });
  for (const route of ["/", "/apply", path]) {
    await page.goto(route);
    await expect(page.getByText(/original link into Chrome or Safari/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in with Google|Continue with university Google/ })).toHaveCount(0);
  }
  expect(calls.some((call) => call.includes("/auth/v1/authorize"))).toBe(false);
});

test("timeout cancels a stalled code exchange before it can save a session", async ({ page }) => {
  await mockReview(page, "ordinary", false);
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem("beadle.auth-code-verifier", JSON.stringify("synthetic-verifier"));
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (!String(input).includes("/token?grant_type=pkce")) return original(input, init);
      sessionStorage.setItem("exchange", "pending");
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          sessionStorage.setItem("exchange", "aborted");
          reject(new DOMException("Cancelled", "AbortError"));
        });
      });
    };
  });
  await page.goto("/auth/callback?code=SYNTHETIC_ONLY");
  const exchange = () => page.evaluate(() => sessionStorage.getItem("exchange"));
  await expect.poll(exchange).toBe("pending");
  await expect(page).toHaveURL(/\/auth\/callback$/);
  await page.clock.fastForward(30_000);
  await expect.poll(exchange).toBe("aborted");
  await expect(page.getByRole("button", { name: "Try again" })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("beadle.auth"))).toBeNull();
});

test("a stalled callback offers a fresh sign-in after 30 seconds", async ({ page }) => {
  await mockReview(page, "ordinary", true);
  await page.clock.install();
  // Leave the first user check pending until the retry navigates away.
  await page.route(`${project}/auth/v1/user`, () => {}, { times: 1 });
  await page.goto("/auth/callback");
  await expect(page.getByText("Finishing Google sign-in...")).toBeVisible();
  await page.clock.fastForward(30_000);
  await expect(page.getByRole("alert")).toContainText("Sign-in took too long");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeEnabled();
  const redirect = page.waitForRequest(`${project}/auth/v1/authorize**`);
  await retry.click();
  await redirect;
});

for (const role of ["ordinary", "beadle"] as const) {
  test(`an ${role} account cannot see or decide a direct review link`, async ({ page }) => {
    const { calls } = await mockReview(page, role);
    await page.goto(path);
    await expect(page.getByRole("alert")).toHaveText("Only the operator can review applications.");
    await expect(page.getByText(applicant.applicant_name)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Approve beadle" })).toHaveCount(0);
    expect(calls.filter((call) => call.startsWith("POST /rest/v1/"))).toEqual([
      "POST /rest/v1/rpc/current_user_is_eligible",
    ]);
  });
}

test("review link is read-only and returns through the real callback code path", async ({ page }) => {
  const { actions, calls } = await mockReview(page, "operator", false);
  await page.goto(path);
  const signIn = page.getByRole("button", { name: "Sign in with Google" });
  await expect(signIn).toBeEnabled();
  expect(calls).toEqual([]);
  await signIn.click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.getByText(applicant.applicant_name)).toBeVisible();
  await expect(page.getByText(applicant.applicant_email)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("beadle.beta-review"))).toBeNull();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  expect(calls.filter((call) => call.startsWith("POST /rest/v1/"))).toEqual([
    "POST /rest/v1/rpc/current_user_is_eligible",
  ]);
  expect(actions).toEqual([]);
  await page.getByRole("button", { name: "Approve beadle" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  expect(actions).toEqual(["approved"]);
  await page.reload();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Decline" })).toHaveCount(0);
  expect(actions).toEqual(["approved"]);
});

test("operator can decline from a direct link", async ({ page }) => {
  const { actions } = await mockReview(page, "operator");
  await page.goto(path);
  await expect(page.getByText("Department group chat")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy email" })).toBeVisible();
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(page.getByText("Declined", { exact: true })).toBeVisible();
  expect(actions).toEqual(["denied"]);
});

test("signed-in student opens Send feedback from the profile menu and retries after an uncertain failure", async ({ page }) => {
  await mockReview(page, "ordinary");
  const submitted: Array<Record<string, unknown>> = [];
  let failOnce = true;
  await page.route(`${project}/rest/v1/rpc/submit_beta_feedback`, async (route) => {
    const body = route.request().postDataJSON() as { p_input: Record<string, unknown> };
    submitted.push(body.p_input);
    if (failOnce) {
      failOnce = false;
      return route.fulfill({ status: 503, json: { message: "Temporary outage" } });
    }
    return route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000099", state: "queued" } });
  });

  await page.goto("/classes");
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Send feedback" }).click();
  await expect(page).toHaveURL(/\/feedback$/);
  await expect(page.getByRole("heading", { name: "Send feedback" })).toBeVisible();
  await expect(page.getByLabel("Verified university email")).toHaveValue("ordinary@adnu.edu.ph");

  await page.getByText("Bug report").click();
  await page.getByRole("radio", { name: /^4 stars/ }).click();
  await page.getByLabel(/Device, browser, or page/).fill("Chrome on Android, Classes page");
  await page.getByLabel("Feedback", { exact: true }).fill("Publishing a practice meeting was smooth, though the button spacing is tight.");
  await page.getByRole("button", { name: "Send feedback" }).click();

  await expect(page.getByRole("alert")).toContainText("not confirmed");
  await page.getByRole("button", { name: "Retry same submission" }).click();
  await expect(page.getByText("Thanks for your feedback")).toBeVisible();
  expect(submitted).toHaveLength(2);
  expect(submitted[0]!.operation_id).toBe(submitted[1]!.operation_id);
  expect(submitted[0]).toMatchObject({
    category: "bug",
    rating: 4,
    context_note: "Chrome on Android, Classes page",
  });
});

test("signed-out direct visit to /feedback requires sign-in", async ({ page }) => {
  await mockReview(page, "ordinary", false);
  await page.goto("/feedback");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("public landing and application intake reflect early access", async ({ page }) => {
  let intakeOpen = false;
  let held = true;
  await page.route(`${project}/rest/v1/rpc/beadle_applications_open`, (route) =>
    route.fulfill({ json: intakeOpen }),
  );
  await page.route(`${project}/rest/v1/rpc/launch_status`, (route) =>
    route.fulfill({ json: { applications_open: intakeOpen, app_hold: held } }),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Take attendance. Check your mark." })).toBeVisible();
  await expect(page.getByText(/Workspace access is currently paused/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Try the demo" })).toHaveAttribute("href", "/demo");
  await page.goto("/about");
  await expect(page.getByRole("link", { name: "Beadle applications & status" })).toHaveAttribute("href", "/apply");
  await page.getByRole("link", { name: "Apply", exact: true }).click();
  await expect(page.getByText("Early access applications are currently closed")).toBeVisible();
  await expect(page.getByText("Step 1. Verify your @adnu.edu.ph account")).toHaveCount(0);

  intakeOpen = true;
  await page.reload();
  await expect(page.getByText("Step 1. Verify your @adnu.edu.ph account")).toBeVisible();
  await page.goto("/about");
  await expect(page.getByRole("link", { name: "Apply for early access" })).toHaveAttribute("href", "/apply");

  // The landing hero follows the same server switch without a rebuild.
  held = false;
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Apply for early access" })).toHaveAttribute("href", "/apply");
  await expect(page.getByText("Use your verified @adnu.edu.ph Google account.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Try the demo" })).toHaveAttribute("href", "/demo");
});
