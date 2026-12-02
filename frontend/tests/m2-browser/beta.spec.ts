import { execFile } from "node:child_process";
import { promisify } from "node:util";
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

for (const role of ["ordinary", "beadle"] as const) {
  test(`an ${role} account cannot see or decide a direct review link`, async ({ page }) => {
    const { calls } = await mockReview(page, role);
    await page.goto(path);
    await expect(page.getByRole("alert")).toHaveText("Only the beta operator can review applications.");
    await expect(page.getByText(applicant.applicant_name)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Approve tester" })).toHaveCount(0);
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
  await page.getByRole("button", { name: "Approve tester" }).click();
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

test("landing progress uses the latest snapshot and handles empty and unavailable data", async ({ page }, info) => {
  const snapshot = {
    approved_testers: 3,
    practice_sessions_published: 7,
    improvements_shipped: 1,
    updated_at: now,
  };
  let state: "empty" | "ready" | "failed" = "empty";
  await page.route(`${project}/**`, (route) => {
    expect(route.request().url()).toContain("/beta_progress_snapshot?");
    return state === "failed"
      ? route.fulfill({ status: 503, json: { message: "Unavailable" } })
      : route.fulfill({ json: state === "empty" ? [] : [snapshot] });
  });
  if (info.project.name !== "desktop-chromium") await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  const section = page.getByRole("region", { name: "Community activity" });
  await expect(section.getByText("Community activity will appear after the first classes publish attendance.")).toBeVisible();
  state = "ready";
  await page.reload();
  await expect(section.locator("dd")).toHaveText(["3", "7", "1"]);
  await expect(section.locator("time")).toHaveAttribute("datetime", now);
  const rows = await section.locator("dl > div").evaluateAll((elements) =>
    elements.map((element) => ({ left: element.getBoundingClientRect().left, top: element.getBoundingClientRect().top })),
  );
  if (info.project.name === "desktop-chromium") {
    expect(rows[0]!.top).toBe(rows[2]!.top);
    expect(rows[0]!.left).toBeLessThan(rows[2]!.left);
  } else {
    expect(rows[0]!.left).toBe(rows[2]!.left);
    expect(rows[0]!.top).toBeLessThan(rows[2]!.top);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => window.innerWidth));

  snapshot.improvements_shipped = 2;
  await page.reload();
  await expect(section.locator("dd")).toHaveText(["3", "7", "2"]);
  state = "failed";
  await page.reload();
  await expect(section.getByText("Community activity is temporarily unavailable.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Request beadle access" }).first()).toBeVisible();
});

// The native runner owns the disposable database. This bridge uses its real
// anonymous SQL read, without borrowing credentials or changing local REST config.
const nativeDatabase = process.env.BEADLE_BETA_TEST_DATABASE ?? "";
if (/^beadle_beta_test_[a-f0-9]{32}$/.test(nativeDatabase)) {
  test("landing reload reads a refreshed native progress snapshot", async ({ page }) => {
    const run = promisify(execFile);
    const query = async (sql: string) => (await run("docker", [
      "exec", "supabase_db_Beadle_WebApp", "psql", "-XqAt",
      "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", nativeDatabase, "-c", sql,
    ])).stdout.trim();

    await page.route(`${project}/rest/v1/beta_progress_snapshot?**`, async (route) => {
      const rows = await query(`
        set role anon;
        select json_agg(row) from (
          select approved_testers, practice_sessions_published, improvements_shipped, updated_at
          from public.beta_progress_snapshot
        ) row;
      `);
      await route.fulfill({ json: JSON.parse(rows || "[]") });
    });
    await page.goto("/");
    const improvements = page.getByRole("region", { name: "Community activity" }).locator("dd").last();
    await expect(improvements).toHaveText("3");
    await query("update private.beta_settings set improvements_shipped=4; select private.refresh_beta_progress();");
    await page.reload();
    await expect(improvements).toHaveText("4");
  });
}
