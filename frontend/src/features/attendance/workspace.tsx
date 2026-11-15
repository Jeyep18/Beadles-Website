import { useContext, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  AttendanceContext,
  type Action,
  type AttendanceGateway,
} from "./gateway";
import { AttendanceEditor } from "./editor";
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

const inputStyle =
  "min-h-11 w-full rounded-md border border-input bg-background p-3";
export function AttendanceWorkspace({
  userId,
  classId,
  title,
  manager,
}: {
  userId: string;
  classId: string;
  title: string;
  manager: boolean;
}) {
  const gateway = useContext(AttendanceContext);
  return gateway ? (
    <Workspace
      key={`${userId}/${classId}/${manager}`}
      {...{ gateway, userId, classId, title, manager }}
    />
  ) : (
    <p>Attendance service unavailable.</p>
  );
}
function Workspace({
  gateway,
  userId,
  classId,
  title,
  manager,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  title: string;
  manager: boolean;
}) {
  const [selected, setSelected] = useState("");
  const query = useQuery({
    queryKey: ["attendance", userId, classId],
    queryFn: () => gateway.load(classId),
    retry: false,
    refetchInterval: 45000,
    refetchIntervalInBackground: false,
    refetchOnReconnect: "always",
    refetchOnWindowFocus: "always",
  });
  if (!query.data)
    return (
      <section aria-label="Class attendance">
        <h3>Attendance</h3>
        <p role="status">
          {query.isError
            ? "Attendance unavailable. No attendance action has been confirmed."
            : "Loading attendance..."}
        </p>
        <Button onClick={() => void query.refetch()}>Refresh attendance</Button>
      </section>
    );
  const data = query.data;
  const meeting =
    data.sessions.find((row) => row.id === selected) ?? data.sessions[0];
  // Pin the first loaded meeting. Polling must never move a dirty editor to a
  // newly created meeting from another tab. This render adjustment precedes children.
  if (!selected && meeting) setSelected(meeting.id);
  const draft = data.drafts.find((row) => row.session_id === meeting?.id);
  return (
    <section className="flex flex-col gap-4" aria-label="Class attendance">
      <h3 className="text-xl font-semibold">Attendance</h3>
      <p role="status">
        {query.isError
          ? "Connection error. Showing the last confirmed read."
          : `Last checked at ${localTime(new Date(query.dataUpdatedAt).toISOString())} Asia/Manila`}
      </p>
      <Button onClick={() => void query.refetch()}>Refresh attendance</Button>
      {manager && (
        <>
          <CommandForm
            {...{ gateway, userId, classId }}
            action="create_session"
            title="Create meeting"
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
          <details>
            <summary className="min-h-11 cursor-pointer">
              Approved issue contact and roster eligibility
            </summary>
            <p>
              Roster names should be entered surname first for the attendance
              list. Eligibility dates describe class enrollment, independently
              of app signup. Changes affect unpublished drafts; published
              snapshots stay fixed.
            </p>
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
            <CommandForm
              {...{ gateway, userId, classId }}
              action="set_eligibility"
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
                roster_revision: data.rosterRevision,
              })}
            />
          </details>
          {data.sessions.length > 0 && (
            <label>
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
                    {row.local_date} {row.scheduled_time} · {row.state} ·
                    revision {row.revision}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meeting && (
            <section
              key={meeting.id}
              className="flex flex-col gap-4"
              aria-label="Selected meeting"
            >
              <h4>
                {meeting.local_date} · {meeting.scheduled_time} Asia/Manila ·{" "}
                {meeting.duration_minutes} minutes
              </h4>
              <SessionDraftEditor
                {...{ gateway, userId, meeting }}
                draft={draft ?? null}
                rosterRevision={data.rosterRevision}
              />
              {meeting.state === "published" && (
                <PublishedMeeting {...{ data, meeting }} />
              )}
              {meeting.state === "published" && (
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
              )}
              {meeting.state !== "cancelled" && (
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
      {!manager && <StudentHistory {...{ data, title }} />}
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
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  action: Action;
  title: string;
  fields: React.ReactNode;
  input: (form: FormData) => Record<string, unknown>;
}) {
  const cmd = useAttendanceCommand(gateway);
  const cache = useQueryClient();
  const [saved, setSaved] = useState(false);
  async function run(values: Record<string, unknown>) {
    const result = await cmd.run(action, values);
    if (result) {
      setSaved(true);
      void cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
    }
  }
  return (
    <form
      className="flex flex-col gap-3 border border-border rounded-md p-3"
      aria-label={title}
      onChange={() => setSaved(false)}
      onSubmit={(event) => {
        event.preventDefault();
        setSaved(false);
        void run({
          class_id: classId,
          ...input(new FormData(event.currentTarget)),
        });
      }}
    >
      <h4>{title}</h4>
      <fieldset
        disabled={cmd.busy || cmd.uncertain}
        className="flex min-w-0 flex-col gap-3"
      >
        {fields}
      </fieldset>
      <Button type="submit" disabled={!cmd.online || cmd.busy || cmd.uncertain}>
        {cmd.busy ? "Saving" : title}
      </Button>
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
    <section aria-label="Published attendance">
      <p role="status">Published · revision {meeting.revision}</p>
      <p>
        Present {counts.P} · Absent {counts.A} · Late {counts.L}
      </p>
      {data.snapshots
        .filter((row) => row.session_id === meeting.id)
        .map((row) => (
          <p key={row.enrollment_id}>
            {row.roster_name}:{" "}
            {records.find(
              (record) => record.enrollment_id === row.enrollment_id,
            )?.mark ?? "Unknown"}
          </p>
        ))}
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
  const held = data.sessions.filter(
    (row) =>
      row.state === "published" &&
      new Date(row.scheduled_start).getTime() <= now,
  );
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
      <h4>Your published attendance history</h4>
      <p>
        Present {counts.P} · Absent {counts.A} · Late {counts.L}. Missing rows
        are Unknown. Drafts, future and cancelled meetings do not count as
        absences. AF policy awaiting confirmation.
      </p>
      {data.sessions.length === 0 && (
        <p>No published attendance available for your linked enrollment.</p>
      )}
      {data.sessions
        .filter(
          (row) =>
            row.state !== "draft" &&
            new Date(row.scheduled_start).getTime() <= now,
        )
        .map((meeting) => {
          const mark =
            meeting.state === "cancelled"
              ? "Cancelled"
              : (data.records.find((row) => row.session_id === meeting.id)
                  ?.mark ?? "Unknown");
          return (
            <article
              key={meeting.id}
              className="border border-border p-3 rounded-md flex flex-col gap-2"
            >
              <p>
                {meeting.local_date} {meeting.scheduled_time} Asia/Manila ·{" "}
                {mark} · revision {meeting.revision}
              </p>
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
      <Button onClick={() => setOpen(!open)}>Report an attendance issue</Button>
      {open && (
        <div className="flex flex-col gap-3">
          <p>
            {contact
              ? `Approved contact: ${contact.contact}`
              : "No approved contact supplied. Ask your main beadle through your existing class channel."}
          </p>
          <p>
            Copy these details and send them yourself. No message is sent by
            this app.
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
