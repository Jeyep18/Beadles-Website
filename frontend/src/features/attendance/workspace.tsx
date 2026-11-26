import { useContext, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  AttendanceContext,
  type Action,
  type CommandResult,
  type AttendanceGateway,
} from "./gateway";
import { AttendanceEditor } from "./editor";
import { AttendanceTotals, MarkBadge } from "./mark-display";
import { useAttendanceCommand } from "./use-command";
import { allowAttendanceNavigation } from "./navigation";
import {
  issueDetails,
  localTime,
  localToday,
  totals,
  type AttendanceData,
  type Meeting,
  type Draft,
} from "./model";

const inputStyle = "beadle-field";
export function AttendanceWorkspace({
  userId,
  classId,
  title,
  manager,
  readOnly = false,
}: {
  userId: string;
  classId: string;
  title: string;
  manager: boolean;
  readOnly?: boolean;
}) {
  const gateway = useContext(AttendanceContext);
  return gateway ? (
    <Workspace
      key={`${userId}/${classId}/${manager}`}
      {...{ gateway, userId, classId, title, manager, readOnly }}
    />
  ) : (
    <p>Attendance service unavailable.</p>
  );
}
function useAttendanceData(gateway: AttendanceGateway, userId: string, classId: string) {
  return useQuery({
    queryKey: ["attendance", userId, classId],
    queryFn: () => gateway.load(classId),
    retry: false,
    refetchInterval: 45000,
    refetchIntervalInBackground: false,
    refetchOnReconnect: "always",
    refetchOnWindowFocus: "always",
  });
}

function Workspace({
  gateway,
  userId,
  classId,
  title,
  manager,
  readOnly,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  title: string;
  manager: boolean;
  readOnly: boolean;
}) {
  const [selected, setSelected] = useState("");
  const query = useAttendanceData(gateway, userId, classId);
  if (!query.data)
    return (
      <section className="beadle-card grid gap-3" aria-label="Class attendance">
        <h2 className="text-xl font-semibold">{manager ? "Attendance" : "My attendance"}</h2>
        <p role="status">
          {query.isError
            ? "Attendance unavailable. No attendance action has been confirmed."
            : "Loading attendance..."}
        </p>
        <Button className="justify-self-start" variant="outline" onClick={() => void query.refetch()}>Refresh attendance</Button>
      </section>
    );
  const data = query.data;
  const meeting =
    data.sessions.find((row) => row.id === selected) ??
    (manager && !readOnly ? data.sessions.find(row =>
      row.state === "draft" && data.drafts.some(draft => draft.session_id === row.id && !draft.retired_at),
    ) : undefined) ??
    data.sessions[0];
  // Pin the first loaded meeting. Polling must never move a dirty editor to a
  // newly created meeting from another tab. This render adjustment precedes children.
  if (!selected && meeting) setSelected(meeting.id);
  const draft = data.drafts.find((row) => row.session_id === meeting?.id);
  return (
    <section className="beadle-card flex flex-col gap-4" aria-label="Class attendance">
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">
            {manager ? "Attendance" : "My attendance"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {manager && !readOnly && draft && !draft.retired_at && meeting?.state === "draft" && (
              <Button onClick={() => document.getElementById("attendance-editor")?.focus()}>
                Resume draft
              </Button>
            )}
            <Button variant="ghost" aria-label="Refresh attendance" onClick={() => void query.refetch()}>
              Refresh
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {query.isError
            ? "Connection error. Showing the last confirmed read."
            : `Last checked at ${localTime(new Date(query.dataUpdatedAt).toISOString())} Asia/Manila`}
        </p>
      </header>
      {manager && (
        <>
          {!readOnly && (
            <details className="beadle-disclosure" open={!meeting}>
              <summary>{meeting ? "Create a meeting" : "New meeting"}</summary>
              <div className="p-3 sm:p-4">
                <CommandForm
                  {...{ gateway, userId, classId }}
                  action="create_session"
                  title="Create meeting"
                  onConfirmed={({ id }) => {
                    if (allowAttendanceNavigation()) setSelected(id);
                  }}
                  fields={
                    <>
                      <label>
                        Class-local date, Asia/Manila
                        <input
                          className={inputStyle}
                          name="local_date"
                          type="date"
                          defaultValue={localToday()}
                          required
                        />
                      </label>
                      <label>
                        Scheduled start time
                        <input
                          className={inputStyle}
                          name="scheduled_time"
                          type="time"
                          required
                        />
                      </label>
                      <label>
                        Duration in minutes
                        <input
                          className={inputStyle}
                          name="duration_minutes"
                          type="number"
                          min="1"
                          max="720"
                          defaultValue="90"
                          required
                        />
                      </label>
                    </>
                  }
                  input={(form) => ({
                    local_date: form.get("local_date"),
                    scheduled_time: form.get("scheduled_time"),
                    duration_minutes: Number(form.get("duration_minutes")),
                  })}
                />
              </div>
            </details>
          )}
          {data.sessions.length > 0 && (
            <section
              className="grid gap-2 rounded-xl bg-muted p-3 sm:p-4"
              aria-label="Meeting selection"
            >
              <label className="text-sm font-medium">
                Choose meeting
                <select
                  className={inputStyle}
                  value={meeting?.id ?? ""}
                  onChange={(event) => {
                    if (allowAttendanceNavigation())
                      setSelected(event.target.value);
                  }}
                >
                  {data.sessions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.local_date} · {row.scheduled_time.slice(0, 5)} · {row.state}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}
          {meeting && (
            <section
              key={meeting.id}
              className="flex flex-col gap-4"
              aria-label="Selected meeting"
            >
              <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border pb-3">
                <h3 className="font-semibold tabular-nums">
                  {meeting.local_date} · {meeting.scheduled_time.slice(0, 5)} Asia/Manila
                </h3>
                <span className="text-sm text-muted-foreground">
                  {meeting.duration_minutes} minutes
                </span>
              </header>
              <SessionDraftEditor
                {...{ gateway, userId, meeting }}
                draft={draft ?? null}
                rosterRevision={data.rosterRevision}
              />
              {meeting.state === "published" && (
                <PublishedMeeting {...{ data, meeting }} />
              )}
              {!readOnly && meeting.state === "published" && (
                <details className="beadle-disclosure">
                  <summary>Correct published attendance</summary>
                  <div className="p-3 sm:p-4">
                    <CommandForm
                      key={`correction-${meeting.id}-${meeting.revision}`}
                      {...{ gateway, userId, classId }}
                      action="correct"
                      title="Confirm published correction"
                      fields={
                        <>
                          <p>
                            Published changes retain before/after marks, your
                            account, server time and reason.
                          </p>
                          <label>
                            Published enrollment
                            <select
                              className={inputStyle}
                              name="enrollment_id"
                              required
                            >
                              {data.snapshots
                                .filter((row) => row.session_id === meeting.id)
                                .map((row) => (
                                  <option
                                    key={row.enrollment_id}
                                    value={row.enrollment_id}
                                  >
                                    {row.roster_name}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label>
                            Corrected mark
                            <select className={inputStyle} name="mark">
                              <option value="P">Present</option>
                              <option value="A">Absent</option>
                              <option value="L">Late</option>
                            </select>
                          </label>
                          <label>
                            Correction reason
                            <input
                              className={inputStyle}
                              name="reason"
                              maxLength={500}
                              required
                            />
                          </label>
                          <label className="min-h-11 flex items-center gap-3">
                            <input type="checkbox" required />I reviewed this
                            published correction.
                          </label>
                        </>
                      }
                      input={(form) => ({
                        session_id: meeting.id,
                        revision: meeting.revision,
                        enrollment_id: form.get("enrollment_id"),
                        mark: form.get("mark"),
                        reason: form.get("reason"),
                      })}
                    />
                  </div>
                </details>
              )}
              {!readOnly && meeting.state !== "cancelled" && (
                <details className="beadle-disclosure">
                  <summary>Cancel meeting</summary>
                  <div className="p-3 sm:p-4">
                    <CommandForm
                      key={`cancel-${meeting.revision}`}
                      {...{ gateway, userId, classId }}
                      action="cancel"
                      title="Confirm cancellation"
                      fields={
                        <>
                          <label>
                            Cancellation reason
                            <input
                              className={inputStyle}
                              name="reason"
                              maxLength={500}
                              required
                            />
                          </label>
                          <label className="min-h-11 flex items-center gap-3">
                            <input type="checkbox" required />
                            Cancel this meeting. Its marks will be excluded from
                            student totals.
                          </label>
                        </>
                      }
                      input={(form) => ({
                        session_id: meeting.id,
                        revision: meeting.revision,
                        reason: form.get("reason"),
                      })}
                    />
                  </div>
                </details>
              )}
              {meeting.state === "cancelled" && (
                <p>
                  Cancelled. {meeting.cancellation_reason} Attendance is
                  excluded from totals.
                </p>
              )}
            </section>
          )}
        </>
      )}
      {readOnly && manager && !meeting && <p>No attendance was published for this class.</p>}
      {!manager && <StudentHistory {...{ data, title }} />}
    </section>
  );
}
type SettingsProps = {
  userId: string;
  classId: string;
  section: "contact" | "dates";
};

export function AttendanceSettings(props: SettingsProps) {
  const gateway = useContext(AttendanceContext);
  return gateway && <ManagerAttendanceSettings gateway={gateway} {...props} />;
}

function ManagerAttendanceSettings({
  gateway, userId, classId, section,
}: SettingsProps & { gateway: AttendanceGateway }) {
  const query = useAttendanceData(gateway, userId, classId);
  const data = query.data;
  if (!data) {
    return <p role="status">{query.isError ? "Attendance settings are unavailable." : "Loading attendance settings..."}</p>;
  }
  return (
    <section className="beadle-card">
      {section === "contact" ? (
        <CommandForm
          key={`contact-${data.contact?.revision}`}
          {...{ gateway, userId, classId }}
          action="set_contact"
          title="Save approved contact"
          fields={
            <>
              <label>
                Existing contact channel and value
                <textarea
                  className={inputStyle}
                  name="contact"
                  maxLength={500}
                  defaultValue={data.contact?.contact ?? ""}
                  required
                />
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="approved" required />I approve
                sharing this contact with active class members.
              </label>
            </>
          }
          input={(form) => ({
            contact: form.get("contact"),
            approved: form.get("approved") === "on",
            revision: data.contact?.revision ?? 0,
          })}
        />
      ) : (
        <CommandForm
          {...{ gateway, userId, classId }}
          action="set_eligibility"
          rosterRevision={data.rosterRevision}
          title="Update enrollment dates"
          fields={
            <>
              <label>
                Enrollment
                <select
                  className={inputStyle}
                  name="enrollment_id"
                  required
                >
                  {data.enrollments.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.roster_name} ({row.eligible_from} to{" "}
                      {row.eligible_until ?? "ongoing"})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Eligible from
                <input
                  className={inputStyle}
                  type="date"
                  name="eligible_from"
                  required
                />
              </label>
              <label>
                Eligible through, leave blank if ongoing
                <input
                  className={inputStyle}
                  type="date"
                  name="eligible_until"
                />
              </label>
              <label>
                Reason
                <input
                  className={inputStyle}
                  name="reason"
                  maxLength={500}
                  required
                />
              </label>
            </>
          }
          input={(form) => ({
            enrollment_id: form.get("enrollment_id"),
            eligible_from: form.get("eligible_from"),
            eligible_until: form.get("eligible_until") || null,
            reason: form.get("reason"),
          })}
        />
      )}
    </section>
  );
}

// Keep an opened draft mounted if another device publishes/cancels it. Its local
// marks remain available for comparison until the user explicitly dismisses it.
function SessionDraftEditor({
  gateway,
  userId,
  meeting,
  draft,
  rosterRevision,
}: {
  gateway: AttendanceGateway;
  userId: string;
  meeting: Meeting;
  draft: Draft | null;
  rosterRevision: number;
}) {
  const [opened, setOpened] = useState(() =>
    meeting.state === "draft" ? draft : null,
  );
  return opened ? (
    <AttendanceEditor
      gateway={gateway}
      userId={userId}
      meeting={meeting}
      draft={draft ?? opened}
      rosterRevision={rosterRevision}
      onClose={() => {
        if (allowAttendanceNavigation()) setOpened(null);
      }}
    />
  ) : null;
}
function CommandForm({
  gateway,
  userId,
  classId,
  action,
  title,
  fields,
  input,
  onConfirmed,
  rosterRevision,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  action: Action;
  title: string;
  fields: React.ReactNode;
  input: (form: FormData) => Record<string, unknown>;
  onConfirmed?: (result: CommandResult) => void;
  rosterRevision?: number;
}) {
  const cmd = useAttendanceCommand(gateway);
  const cache = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [editRevision, setEditRevision] = useState<number>();
  const revisionChanged = editRevision !== undefined && editRevision !== rosterRevision;
  async function run(values: Record<string, unknown>) {
    const result = await cmd.run(action, values);
    if (result) {
      setSaved(true);
      await cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
      setEditRevision(undefined);
      onConfirmed?.(result);
      if (action === "set_eligibility") void cache.invalidateQueries({ queryKey: ["classes", userId] });
    }
  }
  return (
    <form
      className="grid min-w-0 gap-3"
      aria-label={title}
      onChange={() => {
        setSaved(false);
        setEditRevision(revision => revision ?? rosterRevision);
      }}
      onReset={() => setEditRevision(undefined)}
      onSubmit={(event) => {
        event.preventDefault();
        if (revisionChanged) return;
        setSaved(false);
        void run({
          class_id: classId,
          ...(rosterRevision !== undefined && { roster_revision: editRevision ?? rosterRevision }),
          ...input(new FormData(event.currentTarget)),
        });
      }}
    >
      {action !== "create_session" && <h3 className="text-lg font-semibold tracking-tight">{title}</h3>}
      <fieldset
        disabled={cmd.busy || cmd.uncertain}
        className={action === "create_session" ? "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] items-end gap-3" : "grid min-w-0 gap-3"}
      >
        {fields}
      </fieldset>
      <Button
        type="submit"
        variant={action === "cancel" ? "destructive" : action === "create_session" ? "default" : "outline"}
        className="justify-self-start"
        disabled={!cmd.online || cmd.busy || cmd.uncertain || revisionChanged}
      >
        {cmd.busy ? "Saving" : title}
      </Button>
      {revisionChanged && (
        <div className="grid gap-2">
          <p role="status">The roster changed while you were editing.</p>
          <Button type="reset" variant="outline" className="justify-self-start">Reset enrollment dates</Button>
        </div>
      )}
      {saved && <p role="status">Saved. Server confirmed.</p>}
      {!cmd.online && <p role="status">Disconnected. Connect before saving.</p>}
      {cmd.error && <p role="alert">{cmd.error.message}</p>}
      {cmd.uncertain && (
        <Button
          disabled={!cmd.online || cmd.busy}
          onClick={() => {
            if (cmd.pending.current) void run(cmd.pending.current.input);
          }}
        >
          Retry same operation
        </Button>
      )}
    </form>
  );
}
function PublishedMeeting({
  data,
  meeting,
}: {
  data: AttendanceData;
  meeting: Meeting;
}) {
  const records = data.records.filter((row) => row.session_id === meeting.id);
  const counts = totals(
    Object.fromEntries(records.map((row) => [row.enrollment_id, row.mark])),
  );
  return (
    <section className="grid gap-3" aria-label="Published attendance">
      <p className="font-medium text-primary" role="status">Published · revision {meeting.revision}</p>
      <AttendanceTotals counts={counts} />
      <details className="beadle-disclosure">
        <summary>Published roster</summary>
        <ul className="divide-y divide-border px-4">
          {data.snapshots
            .filter((row) => row.session_id === meeting.id)
            .map((row) => (
              <li key={row.enrollment_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 break-words">{row.roster_name}</span>
                <MarkBadge mark={
                  records.find((record) => record.enrollment_id === row.enrollment_id)?.mark ?? "Unknown"
                } />
              </li>
            ))}
        </ul>
      </details>
      <CorrectionHistory
        corrections={data.corrections.filter(
          (row) => row.session_id === meeting.id,
        )}
      />
    </section>
  );
}
function CorrectionHistory({
  corrections,
}: {
  corrections: AttendanceData["corrections"];
}) {
  return (
    <>
      {corrections.map((row) => (
        <p key={row.id}>
          Correction {row.before_mark} → {row.after_mark}, revision{" "}
          {row.revision}. {row.reason} · Actor {row.actor_id} ·{" "}
          {new Date(row.changed_at).toLocaleString("en-PH", {
            timeZone: "Asia/Manila",
          })}{" "}
          Asia/Manila
        </p>
      ))}
    </>
  );
}
export function StudentHistory({
  data,
  title,
}: {
  data: AttendanceData;
  title: string;
}) {
  const now = Date.parse(data.serverTime);
  const history = data.sessions.filter(
    (row) => row.state !== "draft" && new Date(row.scheduled_start).getTime() <= now,
  );
  const held = history.filter((row) => row.state === "published");
  const counts = totals(
    Object.fromEntries(
      data.records
        .filter((row) => held.some((session) => session.id === row.session_id))
        .map((row) => [`${row.session_id}/${row.enrollment_id}`, row.mark]),
    ),
  );
  return (
    <section
      className="flex flex-col gap-4"
      aria-label="Your published attendance history"
    >
      <AttendanceTotals counts={counts} />
      <div className="grid gap-1">
        <h3 className="text-lg font-semibold tracking-tight">Published history</h3>
        <p className="text-sm text-muted-foreground">
          Only published marks count. Missing marks show as Unknown. AF policy awaiting confirmation.
        </p>
      </div>
      {history.length === 0 && (
        <p className="rounded-lg bg-muted p-4">No published attendance yet.</p>
      )}
      {history.map((meeting) => {
        const mark =
          meeting.state === "cancelled"
            ? "Cancelled"
            : (data.records.find((row) => row.session_id === meeting.id)
                ?.mark ?? "Unknown");
        return (
          <article
            key={meeting.id}
            className="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:p-4"
          >
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-medium tabular-nums">{meeting.local_date}</h4>
                <p className="text-sm text-muted-foreground">
                  {meeting.scheduled_time.slice(0, 5)} Asia/Manila · Revision {meeting.revision}
                </p>
              </div>
              <MarkBadge mark={mark} />
            </header>
            {meeting.state === "cancelled" && (
              <p>{meeting.cancellation_reason}</p>
            )}
            <CorrectionHistory
              corrections={data.corrections.filter(
                (row) => row.session_id === meeting.id,
              )}
            />
            <IssueContact
              contact={data.contact}
              details={issueDetails(title, meeting, mark)}
            />
          </article>
        );
      })}
    </section>
  );
}
export function IssueContact({
  contact,
  details,
}: {
  contact: AttendanceData["contact"];
  details: string;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <div>
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>Report an attendance issue</Button>
      {open && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg bg-muted p-3">
          <p className="break-words">
            {contact
              ? `Approved contact: ${contact.contact}`
              : "No approved contact supplied. Ask your main beadle through your existing class channel."}
          </p>
          <p>
            Copy these details and send them through your class channel.
          </p>
          <label>
            Copyable meeting details
            <textarea
              className={inputStyle}
              rows={7}
              readOnly
              value={details}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <Button
            variant="outline"
            className="self-start"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(details);
                setMessage("Meeting details copied.");
              } catch {
                setMessage(
                  "Automatic copy unavailable. Select the meeting details above and use your device’s Copy command.",
                );
              }
            }}
          >
            Copy meeting details
          </Button>
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </div>
  );
}
