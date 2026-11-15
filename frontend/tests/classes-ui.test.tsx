import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ClassWorkspace } from "@/features/classes/workspace";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassesGateway,
  CommandResult,
  WorkspaceData,
} from "@/features/classes/gateway";

vi.mock("@/features/classes/invite-intent", () => ({
  readInviteIntent: () => null,
  clearInviteIntent: vi.fn(),
}));
function fixture(manager = false) {
  const data: WorkspaceData = {
    canCreate: manager,
    classes: [
      {
        id: "class-a",
        main_beadle_id: "manager-a",
        title: "Synthetic Class A",
        code: "SYN101",
        section: "A",
        term: "Synthetic term",
        timezone: "Asia/Manila",
      },
    ],
    enrollments: [
      {
        id: "enrollment-a",
        class_id: "class-a",
        roster_name: "Amihan Cruz",
        linked_user_id: null,
      },
      {
        id: "enrollment-b",
        class_id: "class-a",
        roster_name: "Tomas Cruz",
        linked_user_id: null,
      },
    ],
    requests: [],
    invites: [],
  };
  const gateway: ClassesGateway = {
    load: vi.fn(async () => data),
    command: vi.fn(async () => ({ id: "synthetic-result" })),
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = (id: string) => (
    <QueryClientProvider client={cache}>
      <ClassesContext.Provider value={gateway}>
        <ClassWorkspace userId={id} />
      </ClassesContext.Provider>
    </QueryClientProvider>
  );
  return { data, gateway, cache, view };
}

describe("M2 components with synthetic mocked gateway; not hosted acceptance", () => {
  it("keeps cached class state mounted when a background access refresh fails", async () => {
    const f = fixture(true);
    render(f.view("manager-a"));
    const roster = await screen.findByLabelText(
      "Add or paste synthetic roster names",
    );
    await userEvent.type(roster, "Unsaved synthetic roster");
    vi.mocked(f.gateway.load).mockRejectedValueOnce(
      new Error("Synthetic connection failure"),
    );
    await act(async () => {
      await f.cache.invalidateQueries({ queryKey: ["classes", "manager-a"] });
    });
    expect(await screen.findByText(/Class refresh failed/)).toBeInTheDocument();
    expect(screen.getByLabelText("Add or paste synthetic roster names")).toBe(
      roster,
    );
    expect(roster).toHaveValue("Unsaved synthetic roster");
  });
  it("switches per-class roles and resets the previous class's roster input", async () => {
    const f = fixture(true);
    f.data.classes.push({
      id: "class-b",
      main_beadle_id: "other-manager",
      title: "Synthetic Class B",
      code: "SYN102",
      section: "B",
      term: "Synthetic term",
      timezone: "Asia/Manila",
    });
    render(f.view("manager-a"));
    await userEvent.type(
      await screen.findByLabelText("Add or paste synthetic roster names"),
      "Unsaved class A name",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Switch class"),
      "class-b",
    );
    expect(
      await screen.findByText("Approved student access"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Amihan Cruz")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Add or paste synthetic roster names"),
    ).not.toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Switch class"),
      "class-a",
    );
    expect(
      await screen.findByLabelText("Add or paste synthetic roster names"),
    ).toHaveValue("");
  });
  it("shows student access without roster, management or creation controls", async () => {
    const f = fixture();
    render(f.view("student-a"));
    expect(
      await screen.findByText("Approved student access"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Amihan Cruz")).not.toBeInTheDocument();
    expect(screen.queryByText("Roster names")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create class" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Classmates' roster is private/),
    ).toBeInTheDocument();
  });
  it("requires roster review and preserves repeated names as separate enrollments", async () => {
    const f = fixture(true);
    render(f.view("manager-a"));
    const field = await screen.findByLabelText(
      "Add or paste synthetic roster names",
    );
    await userEvent.type(field, "Amihan Cruz\nTomas Cruz\nAmihan Cruz");
    expect(f.gateway.command).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Review names" }));
    expect(screen.getByText(/Repeated names: Amihan Cruz/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Confirm add enrollments" }),
    );
    expect(f.gateway.command).toHaveBeenCalledWith(
      "add_roster",
      {
        class_id: "class-a",
        names: ["Amihan Cruz", "Tomas Cruz", "Amihan Cruz"],
      },
      expect.any(String),
    );
  });
  it("requires explicit enrollment and independent identity confirmation before approval", async () => {
    const f = fixture(true);
    f.data.requests = [
      {
        id: "request-a",
        class_id: "class-a",
        user_id: "student-a",
        roster_name: "Cruz",
        state: "pending",
        revision: 2,
        enrollment_id: null,
      },
    ];
    render(f.view("manager-a"));
    const approve = await screen.findByRole("button", {
      name: "Approve account link",
    });
    expect(approve).toBeDisabled();
    await userEvent.selectOptions(
      screen.getByLabelText("Enrollment to link"),
      "enrollment-b",
    );
    expect(approve).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", { name: /independently confirmed/ }),
    );
    await userEvent.click(approve);
    expect(f.gateway.command).toHaveBeenCalledWith(
      "review_join",
      {
        request_id: "request-a",
        enrollment_id: "enrollment-b",
        decision: "approved",
        revision: 2,
      },
      expect.any(String),
    );
  });
  it("shows own pending and denied states without revealing another user's claims", async () => {
    const f = fixture();
    f.data.classes = [];
    f.data.requests = [
      {
        id: "r1",
        class_id: "a",
        user_id: "student-a",
        roster_name: "Own pending name",
        state: "pending",
        revision: 1,
        enrollment_id: null,
      },
      {
        id: "r2",
        class_id: "b",
        user_id: "student-a",
        roster_name: "Own denied name",
        state: "denied",
        revision: 2,
        enrollment_id: null,
      },
      {
        id: "r3",
        class_id: "a",
        user_id: "other",
        roster_name: "Other private name",
        state: "pending",
        revision: 1,
        enrollment_id: null,
      },
    ];
    render(f.view("student-a"));
    expect(
      await screen.findByText("Pending main-beadle review"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Denied — contact/)).toBeInTheDocument();
    expect(screen.queryByText(/Other private name/)).not.toBeInTheDocument();
  });
  it("keeps invitation inputs out of query and mutation caches and reuses uncertain operation ID", async () => {
    const f = fixture();
    f.data.classes = [];
    vi.mocked(f.gateway.command).mockRejectedValueOnce(
      new Error("PRIVATE_DIAGNOSTIC"),
    );
    render(f.view("student-a"));
    const token = "ab".repeat(32);
    await userEvent.type(
      await screen.findByLabelText("Private invitation token"),
      token,
    );
    await userEvent.type(
      screen.getByLabelText("Your roster name"),
      "Synthetic Student",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Submit access request" }),
    );
    await screen.findByText(/The action was not confirmed/);
    expect(screen.queryByText("PRIVATE_DIAGNOSTIC")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Submit access request" }),
    );
    await waitFor(() => expect(f.gateway.command).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(f.gateway.command).mock.calls;
    expect(calls[0]?.[2]).toBe(calls[1]?.[2]);
    expect(
      JSON.stringify(
        f.cache
          .getQueryCache()
          .getAll()
          .map((q) => [q.queryKey, q.state.data]),
      ),
    ).not.toContain(token);
    expect(f.cache.getMutationCache().getAll()).toHaveLength(0);
  });
  it("resets form state when the authenticated account changes", async () => {
    const f = fixture();
    const rendered = render(f.view("student-a"));
    await userEvent.type(
      await screen.findByLabelText("Your roster name"),
      "Previous private input",
    );
    rendered.rerender(f.view("student-b"));
    await waitFor(() =>
      expect(screen.getByLabelText("Your roster name")).toHaveValue(""),
    );
    expect(f.gateway.load).toHaveBeenCalledWith("student-b");
  });
  it("does not show management controls after operator eligibility is disabled", async () => {
    const f = fixture(true);
    f.data.canCreate = false;
    render(f.view("manager-a"));
    expect(
      await screen.findByText(/Management permission is disabled/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Roster names")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create private invitation" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Your account reference/)).toHaveValue(
      "manager-a",
    );
  });
  it("ignores a previous account's delayed command confirmation", async () => {
    const f = fixture();
    let release!: (result: CommandResult) => void;
    vi.mocked(f.gateway.command).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const rendered = render(f.view("student-a"));
    await userEvent.type(
      await screen.findByLabelText("Private invitation token"),
      "ab".repeat(32),
    );
    await userEvent.type(
      screen.getByLabelText("Your roster name"),
      "Previous Student",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Submit access request" }),
    );
    rendered.rerender(f.view("student-b"));
    await screen.findByLabelText("Your roster name");
    await act(async () => {
      release({ id: "old-result" });
    });
    expect(
      screen.queryByText(/Saved. The server confirmed/),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Your roster name")).toHaveValue("");
    expect(screen.getByLabelText(/Your account reference/)).toHaveValue(
      "student-b",
    );
  });
  it("explains missing backend without fake class access", async () => {
    const f = fixture();
    vi.mocked(f.gateway.load).mockRejectedValue(new Error("schema missing"));
    render(f.view("student-a"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Class access unavailable",
    );
    expect(screen.queryByText("Synthetic Class A")).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("alert")).getByRole("button", {
        name: "Retry class access",
      }),
    ).toBeEnabled();
  });
});
