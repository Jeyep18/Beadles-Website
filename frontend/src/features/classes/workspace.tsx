import { useContext, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/lib/use-online";
import type {
  ClassesGateway,
  CommandAction,
  CommandResult,
  Enrollment,
  Invite,
  JoinRequest,
} from "./gateway";
import { createInviteToken, reviewRoster } from "./policy";
import { clearInviteIntent, readInviteIntent } from "./invite-intent";
import { ClassesContext } from "./context";
import { ClassCommandError } from "./gateway";
import { AttendanceWorkspace } from "@/features/attendance/workspace";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useVerificationPaused } from "@/features/auth/context";

const inputStyle =
  "mt-1 min-h-11 w-full rounded-md border border-input bg-background p-3";
const panelStyle =
  "flex min-w-0 flex-col gap-4 rounded-md border border-border p-4";

// Keep command inputs (especially invite secrets) out of TanStack's mutation cache.
// An uncertain retry of the same input reuses its operation ID.
function useCommand(gateway: ClassesGateway, userId: string) {
  const cache = useQueryClient();
  const connected = useOnline();
  const paused = useVerificationPaused();
  const online = connected && !paused;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const alive = useRef(true);
  const attempt = useRef<{ signature: string; operationId: string } | null>(
    null,
  );
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function run(
    action: CommandAction,
    input: Record<string, unknown>,
  ): Promise<CommandResult | null> {
    if (!online || running.current) return null;
    running.current = true;
    setBusy(true);
    setMessage("");
    const signature = JSON.stringify([action, input]);
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, operationId: crypto.randomUUID() };
    try {
      const result = await gateway.command(
        action,
        input,
        attempt.current.operationId,
      );
      if (!alive.current) return null;
      attempt.current = null;
      setMessage("Saved. The server confirmed this action.");
      await cache.invalidateQueries({ queryKey: ["classes", userId] });
      return alive.current ? result : null;
    } catch (error) {
      if (alive.current)
        setMessage(
          error instanceof ClassCommandError
            ? error.message
            : "The action was not confirmed. Retry the same input, or refresh to check current state. Permission, invitation or revision may have changed.",
        );
      return null;
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return {
    run,
    busy: busy || !online,
    message: !online ? "Offline. Connect before making changes." : message,
  };
}
function Feedback({ message }: { message: string }) {
  return message ? (
    <p role="status" className="break-words text-sm">
      {message}
    </p>
  ) : null;
}

export function ClassWorkspace({ userId }: { userId: string }) {
  const gateway = useContext(ClassesContext);
  if (!gateway)
    return (
      <p role="status">
        Class setup is unavailable. No class access has been granted.
      </p>
    );
  return <Workspace key={userId} gateway={gateway} userId={userId} />;
}
function Workspace({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const [selected, setSelected] = useState("");
  const query = useQuery({
    queryKey: ["classes", userId],
    queryFn: () => gateway.load(userId),
    retry: false,
  });
  if (query.isPending) return <p role="status">Loading your class access...</p>;
  if (query.isError && !query.data)
    return (
      <section className={panelStyle} role="alert">
        <h2>Class access unavailable</h2>
        <p>
          The M2 backend may not be ready, or your connection or permission
          changed. No action has been confirmed.
        </p>
        <Button
          onClick={() => {
            void query.refetch();
          }}
        >
          Retry class access
        </Button>
      </section>
    );
  const data = query.data;
  const active =
    data.classes.find((item) => item.id === selected) ?? data.classes[0];
  const canCreate =
    data.canCreate &&
    !data.classes.some((item) => item.main_beadle_id === userId);
  const isManager = Boolean(
    active && data.canCreate && active.main_beadle_id === userId,
  );
  return (
    <section className="flex min-w-0 flex-col gap-6" aria-label="Your classes">
      {query.isError && (
        <p role="alert">
          Class refresh failed. Showing the last confirmed access. Unsaved
          attendance remains in this page; reconnect and refresh before
          publishing.
        </p>
      )}
      <div>
        <h2 className="text-2xl font-semibold">Your classes</h2>
        <p>
          Use synthetic names only. Registration is voluntary and never
          determines attendance.
        </p>
      </div>
      <label>
        Your account reference — share with your main beadle to confirm your
        request
        <input className={inputStyle} readOnly value={userId} />
      </label>
      {data.classes.length ? (
        <label>
          Switch class
          <select
            className={inputStyle}
            value={active?.id ?? ""}
            onChange={(event) => {
              if (allowAttendanceNavigation()) setSelected(event.target.value);
            }}
          >
            {data.classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} · {item.section} (
                {item.main_beadle_id === userId
                  ? data.canCreate
                    ? "Main beadle"
                    : "Management disabled"
                  : "Student"}
                )
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>
          No approved class access yet. Submit your roster name through a
          private invitation and wait for the main beadle.
        </p>
      )}
      {active && (
        <section className={panelStyle}>
          <h3 className="text-xl font-semibold">{active.title}</h3>
          <p>
            {active.code} · {active.section} · {active.term}
          </p>
          <p>
            {isManager
              ? "Managing main beadle"
              : active.main_beadle_id === userId
                ? "Management access disabled"
                : "Approved student access"}
          </p>
          {isManager ? (
            <>
              <RosterEditor
                key={`roster-${active.id}`}
                gateway={gateway}
                userId={userId}
                classId={active.id}
                enrollments={data.enrollments.filter(
                  (row) => row.class_id === active.id,
                )}
              />
              <JoinRequestReview
                key={`review-${active.id}`}
                gateway={gateway}
                userId={userId}
                requests={data.requests.filter(
                  (row) =>
                    row.class_id === active.id && row.state === "pending",
                )}
                enrollments={data.enrollments.filter(
                  (row) => row.class_id === active.id,
                )}
              />
              <InvitePanel
                key={`invite-${active.id}`}
                gateway={gateway}
                userId={userId}
                classId={active.id}
                invites={data.invites.filter(
                  (row) => row.class_id === active.id,
                )}
              />
            </>
          ) : active.main_beadle_id === userId ? (
            <p>
              Management permission is disabled. Contact the technical operator
              through your existing channel.
            </p>
          ) : (
            <p>Your account is linked. Classmates' roster is private.</p>
          )}
          <AttendanceWorkspace
            key={active.id}
            userId={userId}
            classId={active.id}
            title={`${active.code} ${active.section} · ${active.title}`}
            manager={isManager}
          />
        </section>
      )}
      {canCreate && <ClassCreateForm gateway={gateway} userId={userId} />}
      <JoinClass gateway={gateway} userId={userId} />
      <section className={panelStyle} aria-label="Your join requests">
        <h3 className="font-semibold">Your join requests</h3>
        {data.requests
          .filter((row) => row.user_id === userId)
          .map((row) => (
            <p key={row.id}>
              {row.roster_name}:{" "}
              <strong>
                {row.state === "approved"
                  ? "Approved"
                  : row.state === "denied"
                    ? "Denied — contact your main beadle through the existing channel"
                    : "Pending main-beadle review"}
              </strong>
            </p>
          ))}
        {!data.requests.some((row) => row.user_id === userId) && (
          <p>No requests submitted.</p>
        )}
      </section>
    </section>
  );
}

function ClassCreateForm({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const action = useCommand(gateway, userId);
  return (
    <form
      className={panelStyle}
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const fields = new FormData(form);
        void action
          .run(
            "create_class",
            Object.fromEntries(
              ["title", "code", "section", "term"].map((name) => [
                name,
                String(fields.get(name) ?? "").trim(),
              ]),
            ),
          )
          .then((result) => {
            if (result) form.reset();
          });
      }}
    >
      <h3 className="text-xl font-semibold">Create your pilot class</h3>
      <p>
        Only explicitly permitted main beadles can create a class. The pilot
        allows three classes total and one per main beadle.
      </p>
      {(
        [
          ["title", "Class title"],
          ["code", "Subject code"],
          ["section", "Section"],
          ["term", "Term"],
        ] as const
      ).map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            className={inputStyle}
            name={name}
            required
            maxLength={name === "title" ? 120 : name === "term" ? 60 : 40}
          />
        </label>
      ))}
      <Button type="submit" disabled={action.busy}>
        {action.busy ? "Waiting..." : "Create class"}
      </Button>
      <Feedback message={action.message} />
    </form>
  );
}

function RosterEditor({
  gateway,
  userId,
  classId,
  enrollments,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  enrollments: Enrollment[];
}) {
  const [text, setText] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const action = useCommand(gateway, userId);
  const review = reviewRoster(text);
  return (
    <section className={panelStyle}>
      <h4 className="font-semibold">Roster names</h4>
      <p>
        Enrollment IDs stay stable without registration. No school IDs or app
        account are required. Use one name per line.
      </p>
      <ul className="flex flex-col gap-2">
        {enrollments.map((row) => (
          <li key={row.id} className="break-words">
            {row.roster_name}{" "}
            <span className="text-sm text-muted-foreground">
              —{" "}
              {row.linked_user_id ? "Account linked" : "Not registered/linked"}{" "}
              · Enrollment {row.id}
            </span>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError(review.error ?? "");
          if (!review.error) setReviewed(true);
        }}
      >
        <label>
          Add or paste synthetic roster names
          <textarea
            className={inputStyle}
            rows={5}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setReviewed(false);
              setError("");
            }}
            maxLength={12100}
          />
        </label>
        <Button type="submit" variant="outline" disabled={action.busy}>
          Review names
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {reviewed && (
        <div className="flex flex-col gap-3">
          <h5 className="font-semibold">
            Review {review.names.length} new enrollments
          </h5>
          <ol className="list-inside list-decimal">
            {review.names.map((name, index) => (
              <li key={index}>{name}</li>
            ))}
          </ol>
          {review.duplicates.length > 0 && (
            <p role="note">
              Repeated names: {review.duplicates.join(", ")}. Each line creates
              a separate enrollment. Check that these are different people.
            </p>
          )}
          <Button
            disabled={action.busy}
            onClick={() => {
              void action
                .run("add_roster", { class_id: classId, names: review.names })
                .then((result) => {
                  if (result) {
                    setText("");
                    setReviewed(false);
                  }
                });
            }}
          >
            {action.busy ? "Waiting..." : "Confirm add enrollments"}
          </Button>
        </div>
      )}
      <Feedback message={action.message} />
    </section>
  );
}

function JoinClass({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const [token, setToken] = useState(() => readInviteIntent() ?? "");
  const [name, setName] = useState("");
  const action = useCommand(gateway, userId);
  return (
    <form
      className={panelStyle}
      onSubmit={(event) => {
        event.preventDefault();
        void action
          .run("request_join", {
            token: token.trim(),
            roster_name: name.trim(),
          })
          .then((result) => {
            if (result) {
              clearInviteIntent();
              setToken("");
              setName("");
            }
          });
      }}
    >
      <h3 className="text-xl font-semibold">Request class access</h3>
      <p>
        Submit the name on your roster. Your main beadle verifies who you are
        and selects your enrollment. A Google display name alone does not
        establish identity. You cannot browse classmates.
      </p>
      <label>
        Private invitation token
        <input
          className={inputStyle}
          type="password"
          autoComplete="off"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required
          pattern="[a-f0-9]{64}"
          maxLength={64}
        />
      </label>
      <label>
        Your roster name
        <input
          className={inputStyle}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={120}
          autoComplete="name"
        />
      </label>
      <Button type="submit" disabled={action.busy}>
        {action.busy ? "Waiting..." : "Submit access request"}
      </Button>
      <Feedback message={action.message} />
    </form>
  );
}

function JoinRequestReview({
  gateway,
  userId,
  requests,
  enrollments,
}: {
  gateway: ClassesGateway;
  userId: string;
  requests: JoinRequest[];
  enrollments: Enrollment[];
}) {
  return (
    <section className={panelStyle}>
      <h4 className="font-semibold">Review join requests</h4>
      <p>
        Confirm the person's identity through your existing class process. Names
        may repeat. Select the correct stable enrollment explicitly.
      </p>
      {requests.length ? (
        requests.map((request) => (
          <RequestReview
            key={`${request.id}-${request.revision}`}
            gateway={gateway}
            userId={userId}
            request={request}
            enrollments={enrollments}
          />
        ))
      ) : (
        <p>No pending requests.</p>
      )}
    </section>
  );
}
function RequestReview({
  gateway,
  userId,
  request,
  enrollments,
}: {
  gateway: ClassesGateway;
  userId: string;
  request: JoinRequest;
  enrollments: Enrollment[];
}) {
  const [enrollment, setEnrollment] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const action = useCommand(gateway, userId);
  const review = (decision: "approved" | "denied") =>
    action.run("review_join", {
      request_id: request.id,
      enrollment_id: decision === "approved" ? enrollment : null,
      decision,
      revision: request.revision,
    });
  return (
    <form
      className={panelStyle}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirmed && enrollment) void review("approved");
      }}
    >
      <p>
        Claimed roster name: <strong>{request.roster_name}</strong>
      </p>
      <p className="break-all text-sm">Account reference: {request.user_id}</p>
      <label>
        Enrollment to link
        <select
          className={inputStyle}
          value={enrollment}
          onChange={(event) => {
            setEnrollment(event.target.value);
            setConfirmed(false);
          }}
          required
        >
          <option value="">Choose after verifying identity</option>
          {enrollments
            .filter(
              (row) =>
                !row.linked_user_id || row.linked_user_id === request.user_id,
            )
            .map((row) => (
              <option key={row.id} value={row.id}>
                {row.roster_name} · {row.id}
              </option>
            ))}
        </select>
      </label>
      <label className="flex items-start gap-3">
        <input
          className="mt-1 h-5 w-5 shrink-0"
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        I independently confirmed this account belongs to the selected roster
        member.
      </label>
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          disabled={action.busy || !confirmed || !enrollment}
        >
          Approve account link
        </Button>
        <Button
          variant="outline"
          disabled={action.busy}
          onClick={() => {
            void review("denied");
          }}
        >
          Deny request
        </Button>
      </div>
      <Feedback message={action.message} />
    </form>
  );
}

function InvitePanel({
  gateway,
  userId,
  classId,
  invites,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  invites: Invite[];
}) {
  const action = useCommand(gateway, userId);
  const [hours, setHours] = useState("24");
  const [link, setLink] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const pendingToken = useRef<string | null>(null);
  return (
    <section className={panelStyle}>
      <h4 className="font-semibold">Private join invitations</h4>
      <p>
        A link permits an access request only. Share it privately; it never
        grants automatic access or exposes the roster.
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const token = pendingToken.current ?? createInviteToken();
          pendingToken.current = token;
          void action
            .run("create_invite", {
              class_id: classId,
              token,
              expires_hours: Number(hours),
            })
            .then((result) => {
              if (result) {
                setLink(`${window.location.origin}/#join=${token}`);
                pendingToken.current = null;
              }
            });
        }}
      >
        <label>
          Expires after hours
          <input
            className={inputStyle}
            type="number"
            min={1}
            max={168}
            step={1}
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            required
          />
        </label>
        <Button type="submit" disabled={action.busy}>
          {action.busy ? "Waiting..." : "Create private invitation"}
        </Button>
      </form>
      {link && (
        <div className="flex flex-col gap-3">
          <label>
            New private link — copy before leaving
            <textarea className={inputStyle} readOnly value={link} rows={3} />
          </label>
          <Button
            variant="outline"
            onClick={() => {
              if (!navigator.clipboard) {
                setCopyMessage(
                  "Copy unavailable. Select and copy the link above.",
                );
                return;
              }
              void navigator.clipboard.writeText(link).then(
                () => setCopyMessage("Copied private invitation."),
                () =>
                  setCopyMessage(
                    "Copy unavailable. Select and copy the link above.",
                  ),
              );
            }}
          >
            Copy private link
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setLink("");
              setCopyMessage("");
            }}
          >
            Hide private link
          </Button>
          <Feedback message={copyMessage} />
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {invites.map((invite) => (
          <li key={invite.id} className="flex flex-wrap items-center gap-3">
            <span>
              Expires {new Date(invite.expires_at).toLocaleString()} ·{" "}
              {invite.revoked_at ? "Revoked" : "Not revoked"}
            </span>
            {!invite.revoked_at && (
              <Button
                variant="outline"
                disabled={action.busy}
                onClick={() => {
                  void action.run("revoke_invite", { invite_id: invite.id });
                }}
              >
                Revoke invitation
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Feedback message={action.message} />
    </section>
  );
}
