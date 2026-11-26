import { useContext, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type {
  ClassRecord,
  ClassesGateway,
  Enrollment,
  Invite,
  JoinRequest,
  WorkspaceData,
} from "./gateway";
import { createInviteToken, reviewRoster } from "./policy";
import { clearInviteIntent, readInviteIntent } from "./invite-intent";
import { ClassesContext } from "./context";
import { useClassCommand } from "./use-command";
import { ArchiveClass, ClassDetailsForm, RosterEntryActions, RosterList } from "./record-management";
import { AttendanceSettings, AttendanceWorkspace } from "@/features/attendance/workspace";
import { localToday } from "@/features/attendance/model";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useVerificationPaused } from "@/features/auth/context";

const inputStyle = "beadle-field";
const panelStyle = "beadle-card flex flex-col gap-4";

function Feedback({ message }: { message: string }) {
  return message ? (
    <p role="status" className="break-words text-sm">
      {message}
    </p>
  ) : null;
}

type ClassSection = "details" | "roster" | "access";
type WorkspaceProps = {
  userId: string;
  view: "attendance" | "classes";
  classId: string | undefined;
  section: ClassSection;
  showClasses: () => void;
  openClass: (id: string, section?: ClassSection) => void;
  openAttendance: (id: string) => void;
};

function classRole(row: ClassRecord, userId: string, canManage: boolean) {
  if (row.main_beadle_id !== userId) return "Student";
  return canManage ? "Main beadle" : "Management access disabled";
}

function currentEnrollment(row: Enrollment, today: string) {
  return row.eligible_until === null || row.eligible_until >= today;
}

export function ClassWorkspace(props: WorkspaceProps) {
  const gateway = useContext(ClassesContext);
  if (!gateway) return <p role="status">Class setup is unavailable.</p>;
  return <Workspace key={props.userId} gateway={gateway} {...props} />;
}

function Workspace({
  gateway, userId, view, classId, section, showClasses, openClass, openAttendance,
}: WorkspaceProps & { gateway: ClassesGateway }) {
  const paused = useVerificationPaused();
  const query = useQuery({
    queryKey: ["classes", userId],
    queryFn: () => gateway.load(userId),
    retry: false,
    enabled: !paused,
    refetchInterval: (current) => {
      const snapshot = current.state.data;
      if (!snapshot) return false;
      // Separate class and request reads can straddle an approval commit.
      const awaitingClass = snapshot.requests.some(request =>
        request.user_id === userId && (
          request.state === "pending" ||
          (request.state === "approved" && !snapshot.classes.some(row => row.id === request.class_id))
        ),
      );
      return awaitingClass ? 10_000 : false;
    },
  });
  const data = query.data;
  if (!data) {
    return query.isError ? (
      <section className={panelStyle} role="alert">
        <h1>Class access unavailable</h1>
        <p>Check your connection and retry.</p>
        <Button onClick={() => void query.refetch()}>Retry class access</Button>
      </section>
    ) : <p role="status">Loading your classes...</p>;
  }
  const active = data.classes.filter(row => !row.archived_at);
  const archived = data.classes.filter(row => row.archived_at);
  const selected = classId ? data.classes.find(row => row.id === classId) : undefined;
  const activeClass = selected ?? active.find(row => row.main_beadle_id === userId) ?? active[0];
  const canCreate = data.canCreate && !active.some(row => row.main_beadle_id === userId);
  const requests = data.requests.filter(row => row.user_id === userId);
  const hasInvite = Boolean(readInviteIntent());

  return (
    <section className="grid min-w-0 gap-4 sm:gap-6" aria-label={view === "classes" ? "Your classes" : "Attendance workspace"}>
      {query.isError && (
        <p role="alert" className="beadle-card text-destructive">
          Class refresh failed. Showing the last confirmed access. Reconnect and refresh before publishing.
        </p>
      )}
      {classId && !selected ? (
        <section className={panelStyle}>
          <h1>{query.isFetching ? "Loading class..." : "Class unavailable"}</h1>
          {!query.isFetching && <p>Choose a class you have access to or refresh the list.</p>}
          <Button onClick={showClasses}>View classes</Button>
        </section>
      ) : view === "attendance" ? (
        activeClass ? (
          <>
            <header className="beadle-card flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium text-primary">
                  {classRole(activeClass, userId, data.canCreate)}{activeClass.archived_at ? " · Archived" : ""}
                </p>
                <h1>{activeClass.title}</h1>
                <p className="break-words text-sm text-muted-foreground">
                  {activeClass.code} · {activeClass.section} · {activeClass.term}
                </p>
              </div>
              {data.classes.length > 1 && (
                <label className="w-full min-w-0 text-sm font-medium sm:w-64">
                  Switch class
                  <select className={inputStyle} value={activeClass.id} onChange={event => openAttendance(event.target.value)}>
                    {active.map(row => (
                      <option key={row.id} value={row.id}>{row.title} · {row.section} ({classRole(row, userId, data.canCreate)})</option>
                    ))}
                    {archived.length > 0 && (
                      <optgroup label="Archived">
                        {archived.map(row => <option key={row.id} value={row.id}>{row.title} · {row.section}</option>)}
                      </optgroup>
                    )}
                  </select>
                </label>
              )}
            </header>
            <AttendanceWorkspace
              key={activeClass.id}
              userId={userId}
              classId={activeClass.id}
              title={activeClass.code + " " + activeClass.section + " · " + activeClass.title}
              manager={data.canCreate && activeClass.main_beadle_id === userId}
              readOnly={Boolean(activeClass.archived_at)}
            />
          </>
        ) : (
          <section className={panelStyle}>
            <h1>Attendance</h1>
            <p>{archived.length ? "Open an archived class to view past attendance." : "Join or create a class to view attendance."}</p>
            <Button className="self-start" onClick={showClasses}>View classes</Button>
          </section>
        )
      ) : selected ? (
        <ClassManagement
          key={selected.id}
          {...{ gateway, userId, data, section, showClasses, openClass, openAttendance }}
          selected={selected}
        />
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h1>Classes</h1>
            <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>
              {query.isFetching ? "Refreshing classes..." : "Refresh classes"}
            </Button>
          </header>
          {active.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {active.map(row => (
                <ClassCard key={row.id} {...{ row, userId, openClass, openAttendance }} canManage={data.canCreate} />
              ))}
            </div>
          ) : <p className="beadle-card">No active classes yet.</p>}
          {canCreate && (
            <details className="beadle-disclosure" open={!active.length && !hasInvite}>
              <summary>Create a class</summary>
              <div className="p-3"><ClassDetailsForm {...{ gateway, userId }} onCreated={id => openClass(id, "roster")} /></div>
            </details>
          )}
          <details className="beadle-disclosure" open={hasInvite || (!active.length && !canCreate)}>
            <summary>Join a class</summary>
            <div className="p-3"><JoinClass {...{ gateway, userId }} /></div>
          </details>
          {requests.length > 0 && (
            <section className={panelStyle} aria-label="Your join requests">
              <h2 className="text-lg font-semibold tracking-tight">Your join requests</h2>
              {requests.map(row => (
                <p key={row.id}>
                  {row.roster_name}:{" "}
                  <strong>{row.state === "approved"
                    ? "Approved"
                    : row.state === "denied"
                      ? "Denied or closed — contact your main beadle"
                      : "Pending main-beadle review"}</strong>
                </p>
              ))}
            </section>
          )}
          {archived.length > 0 && (
            <details className="beadle-disclosure">
              <summary>Archived classes</summary>
              <div className="grid gap-3 p-3 sm:grid-cols-2">
                {archived.map(row => (
                  <ClassCard key={row.id} {...{ row, userId, openClass, openAttendance }} canManage={data.canCreate} />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function ClassCard({
  row, userId, canManage, openClass, openAttendance,
}: Pick<WorkspaceProps, "userId" | "openClass" | "openAttendance"> & { row: ClassRecord; canManage: boolean }) {
  return (
    <article className={panelStyle}>
      <div className="grid gap-1">
        <p className="text-sm font-medium text-primary">{classRole(row, userId, canManage)}</p>
        <h2 className="break-words text-lg font-semibold">{row.title}</h2>
        <p className="text-sm text-muted-foreground">{row.code} · {row.section} · {row.term}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => openAttendance(row.id)}>
          {row.archived_at ? "View history" : "Open attendance"}
        </Button>
        {row.main_beadle_id === userId && canManage && (
          <Button variant="outline" onClick={() => openClass(row.id)}>
            {row.archived_at ? "Class details" : "Manage class"}
          </Button>
        )}
      </div>
    </article>
  );
}

function ClassManagement({
  gateway, userId, data, selected, section, showClasses, openClass, openAttendance,
}: Pick<WorkspaceProps, "userId" | "section" | "showClasses" | "openClass" | "openAttendance"> & {
  gateway: ClassesGateway;
  data: WorkspaceData;
  selected: ClassRecord;
}) {
  const classId = selected.id;
  const enrollments = data.enrollments.filter(row => row.class_id === classId);
  const manager = data.canCreate && selected.main_beadle_id === userId;
  const invites = data.invites.filter(row => row.class_id === classId);
  const requests = data.requests.filter(row => row.class_id === classId && row.state === "pending");
  return (
    <>
      <header className="beadle-card grid gap-3">
        <Button variant="ghost" className="justify-self-start" onClick={showClasses}>Back to classes</Button>
        <div>
          <h1>{selected.title}</h1>
          <p className="text-sm text-muted-foreground">
            {selected.code} · {selected.section} · {selected.term}{selected.archived_at ? " · Archived" : ""}
          </p>
        </div>
        <Button variant="outline" className="justify-self-start" onClick={() => openAttendance(classId)}>
          {selected.archived_at ? "View history" : "Open attendance"}
        </Button>
      </header>
      {manager && selected.archived_at && (
        <section className={panelStyle}>
          <h2 className="text-lg font-semibold">Archived roster</h2>
          <RosterList enrollments={enrollments} />
        </section>
      )}
      {manager && !selected.archived_at && (
        <>
          <nav aria-label="Class management" className="flex flex-wrap gap-2">
            {([["details","Details"],["roster","Roster"],["access","Invitations and requests"]] as const)
              .map(([target,label]) => (
                <Button key={target} aria-current={section === target ? "page" : undefined}
                  variant={section === target ? "default" : "outline"}
                  onClick={() => openClass(classId, target)}>{label}</Button>
              ))}
          </nav>
          {section === "details" && (
            <>
              <ClassDetailsForm {...{ gateway, userId }} current={selected} />
              <AttendanceSettings {...{ classId,userId }} section="contact" />
              <ArchiveClass key={selected.revision} {...{ gateway, userId, selected, showClasses }} />
            </>
          )}
          {section === "roster" && (
            <>
              <RosterEditor {...{ gateway,userId,classId,enrollments }} rosterRevision={selected.roster_revision} />
              <AttendanceSettings {...{ classId,userId }} section="dates" />
            </>
          )}
          {section === "access" && (
            <>
              <JoinRequestReview {...{ gateway,userId,requests }} enrollments={enrollments.filter(row => currentEnrollment(row, localToday()))} />
              <InvitePanel {...{ gateway,userId,classId,invites }} />
            </>
          )}
        </>
      )}
    </>
  );
}

function RosterEditor({
  gateway,
  userId,
  classId,
  enrollments,
  rosterRevision,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  enrollments: Enrollment[];
  rosterRevision: number;
}) {
  const [text, setText] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const action = useClassCommand(gateway, userId);
  const review = reviewRoster(text);
  const today = localToday();
  const current = enrollments.filter(row => currentEnrollment(row, today));
  const past = enrollments.filter(row => !currentEnrollment(row, today));
  return (
    <section className={panelStyle}>
      <h2 className="text-lg font-semibold tracking-tight">Roster names</h2>
      <p>
        Enrollment IDs stay stable without registration. No school IDs or app
        account are required. Use one name per line.
      </p>
      <RosterEntryActions {...{ gateway, userId, classId, enrollments, rosterRevision }} />
      <details className="beadle-disclosure">
        <summary>Roster ({current.length})</summary>
        <div className="px-4 py-2"><RosterList enrollments={current} /></div>
      </details>
      {past.length > 0 && (
        <details className="beadle-disclosure">
          <summary>Past enrollments ({past.length})</summary>
          <div className="px-4 py-2"><RosterList enrollments={past} /></div>
        </details>
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!acknowledged) return;
          setError(review.error ?? "");
          if (!review.error) setReviewed(true);
        }}
      >
        <div className="flex flex-col gap-2 rounded-md border border-border p-3">
          <h5 className="font-semibold">Before adding names</h5>
          <p>
            Use invented names in this preview. Before using real records,
            confirm you may store them here and give classmates the privacy
            notice, including anyone who will not sign in. Keep roster and
            invitation details private. Correct errors and report disclosures.
          </p>
          <a href="/help#privacy" className="underline" onClick={(event) => {
            if (!allowAttendanceNavigation()) event.preventDefault();
          }}>
            Read the privacy and data-use notice
          </a>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => {
                setAcknowledged(event.target.checked);
                setReviewed(false);
              }}
            />
            I have read and will follow the roster rules.
          </label>
        </div>
        <label>
          Add or paste synthetic roster names
          <textarea
            className={inputStyle}
            rows={5}
            disabled={!acknowledged}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setReviewed(false);
              setError("");
            }}
            maxLength={12100}
          />
        </label>
        <Button type="submit" variant="outline" disabled={action.busy || !acknowledged}>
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
            disabled={action.busy || !acknowledged}
            onClick={() => {
              if (!acknowledged) return;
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
  const action = useClassCommand(gateway, userId);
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
      <h2 className="text-xl font-semibold tracking-tight">Request class access</h2>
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
      <h2 className="text-lg font-semibold tracking-tight">Review join requests</h2>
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
  const action = useClassCommand(gateway, userId);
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
  const action = useClassCommand(gateway, userId);
  const [hours, setHours] = useState("24");
  const [link, setLink] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const pendingToken = useRef<string | null>(null);
  return (
    <section className={panelStyle}>
      <h2 className="text-lg font-semibold tracking-tight">Private join invitations</h2>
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
