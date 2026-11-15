// Network-mocked synthetic UI tests. Database permission evidence is a separate suite.
import { test, expect, type Page } from "@playwright/test";
const userId = "00000000-0000-4000-8000-000000000001";
const classId = "10000000-0000-4000-8000-000000000001";
async function setup(page: Page, manager: boolean, hasClass = false) {
  const user = {
    id: userId,
    email: "synthetic@adnu.edu.ph",
    app_metadata: { provider: "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  };
  await page.addInitScript(
    ({ user }) => {
      const encode = (value: unknown) =>
        btoa(JSON.stringify(value))
          .replaceAll("=", "")
          .replaceAll("+", "-")
          .replaceAll("/", "_");
      const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, exp: 4102444800 })}.SYNTHETIC_SIGNATURE`;
      localStorage.setItem(
        "beadle.auth",
        JSON.stringify({
          access_token,
          refresh_token: "SYNTHETIC_REFRESH",
          expires_at: 4102444800,
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      );
    },
    { user },
  );
  let classes = hasClass
    ? [
        {
          id: classId,
          main_beadle_id: manager ? userId : "other-manager",
          title: "Synthetic class",
          code: "SYN101",
          section: "A",
          term: "Synthetic term",
          timezone: "Asia/Manila",
        },
      ]
    : [];
  const enrollments: {
    id: string;
    class_id: string;
    roster_name: string;
    linked_user_id: null;
  }[] = [];
  const requests: {
    id: string;
    class_id: string;
    user_id: string;
    roster_name: string;
    state: string;
    revision: number;
    enrollment_id: null;
  }[] = [];
  const commands: { action: string; input: Record<string, unknown> }[] = [];
  await page.route(
    "https://synthetic-project.supabase.co/**",
    async (route) => {
      const url = new URL(route.request().url());
      let body: unknown = [];
      if (url.pathname === "/auth/v1/user") body = user;
      else if (url.pathname.endsWith("/rpc/current_user_is_eligible"))
        body = true;
      else if (url.pathname.endsWith("/profiles")) body = [{ id: userId }];
      else if (url.pathname.endsWith("/pilot_beadles"))
        body = manager ? [{ user_id: userId, enabled: true }] : [];
      else if (url.pathname.endsWith("/classes")) body = classes;
      else if (url.pathname.endsWith("/enrollments")) body = enrollments;
      else if (url.pathname.endsWith("/join_requests")) body = requests;
      else if (url.pathname.endsWith("/rpc/m2_command")) {
        const { p_action: action, p_input: input } = route
          .request()
          .postDataJSON() as {
          p_action: string;
          p_input: Record<string, unknown>;
        };
        commands.push({ action, input });
        if (action === "create_class") {
          classes = [
            {
              id: classId,
              main_beadle_id: userId,
              title: input.title as string,
              code: input.code as string,
              section: input.section as string,
              term: input.term as string,
              timezone: "Asia/Manila",
            },
          ];
          body = { id: classId };
        } else if (action === "add_roster") {
          for (const [i, name] of (input.names as string[]).entries())
            enrollments.push({
              id: `synthetic-enrollment-${i}`,
              class_id: classId,
              roster_name: name,
              linked_user_id: null,
            });
          body = { ids: enrollments.map((r) => r.id) };
        } else if (action === "request_join") {
          requests.push({
            id: "synthetic-request",
            class_id: classId,
            user_id: userId,
            roster_name: input.roster_name as string,
            state: "pending",
            revision: 1,
            enrollment_id: null,
          });
          body = { id: "synthetic-request", state: "pending", revision: 1 };
        } else body = { id: "synthetic-result" };
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    },
  );
  return commands;
}
test("permitted main beadle creates class and reviews pasted names", async ({
  page,
}) => {
  const commands = await setup(page, true);
  await page.goto("/access");
  await page.getByLabel("Class title", { exact: true }).fill("Synthetic class");
  await page.getByLabel("Subject code", { exact: true }).fill("SYN101");
  await page.getByLabel("Section", { exact: true }).fill("A");
  await page.getByLabel("Term", { exact: true }).fill("Synthetic term");
  await page.getByRole("button", { name: "Create class", exact: true }).click();
  await page
    .getByLabel("Add or paste synthetic roster names")
    .fill("Cruz, Amihan\nCruz, Tomas\nPeña, Synthetic");
  expect(commands).toHaveLength(1);
  await page.getByRole("button", { name: "Review names" }).click();
  await expect(
    page.getByRole("heading", { name: "Review 3 new enrollments" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm add enrollments" }).click();
  await expect(
    page.getByLabel("Add or paste synthetic roster names"),
  ).toHaveValue("");
  await expect(
    page.getByRole("listitem").filter({ hasText: "Peña, Synthetic" }),
  ).toBeVisible();
  expect(commands[1]?.action).toBe("add_roster");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("private fragment is scrubbed and a student submits without roster browsing", async ({
  page,
}) => {
  const commands = await setup(page, false);
  const token = "ab".repeat(32);
  await page.goto(`/#join=${token}`);
  await expect(page).toHaveURL("http://127.0.0.1:4174/");
  await page.getByRole("link", { name: "View account access" }).click();
  await expect(page.getByLabel("Private invitation token")).toHaveValue(token);
  await expect(page.getByText("Roster names", { exact: true })).toHaveCount(0);
  await page
    .getByLabel("Your roster name", { exact: true })
    .fill("Cruz, Synthetic");
  await page.getByRole("button", { name: "Submit access request" }).click();
  await expect(
    page.getByText("Pending main-beadle review", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Private invitation token")).toHaveValue("");
  expect(commands[0]?.action).toBe("request_join");
  expect(
    await page.evaluate(() => sessionStorage.getItem("beadle.join-intent")),
  ).toBeNull();
});
test("approved student sees no manager controls, and logout removes private view", async ({
  page,
}) => {
  await setup(page, false, true);
  await page.goto("/access");
  await expect(
    page.getByText("Approved student access", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create private invitation" }),
  ).toHaveCount(0);
  await expect(page.getByText("Roster names", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue with Google", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Synthetic class", exact: true }),
  ).toHaveCount(0);
});
