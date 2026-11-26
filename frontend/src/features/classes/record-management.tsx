import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ClassRecord, ClassesGateway, Enrollment } from "./gateway";
import { useClassCommand } from "./use-command";

const inputStyle = "beadle-field";
const panelStyle = "beadle-card flex flex-col gap-4";

function Feedback({ message }: { message: string }) {
  return message ? (
    <p role="status" className="break-words text-sm">
      {message}
    </p>
  ) : null;
}

const classFields = [
  ["title", "Class title", 120],
  ["code", "Subject code", 40],
  ["section", "Section", 40],
  ["term", "Term", 60],
] as const;

export function ClassDetailsForm({
  gateway, userId, current, onCreated,
}: {
  gateway: ClassesGateway;
  userId: string;
  current?: ClassRecord;
  onCreated?: (id: string) => void;
}) {
  const action = useClassCommand(gateway, userId);
  const [editRevision, setEditRevision] = useState<number>();
  const stale = current && editRevision !== undefined && editRevision !== current.revision;
  return (
    <form
      className={panelStyle}
      onChange={() => setEditRevision(revision => revision ?? current?.revision)}
      onReset={() => setEditRevision(undefined)}
      onSubmit={(event) => {
        event.preventDefault();
        if (stale) return;
        const form = event.currentTarget;
        const fields = new FormData(form);
        const input = Object.fromEntries(classFields.map(([field]) => [
          field, String(fields.get(field) ?? "").trim(),
        ]));
        void action.run(current ? "edit_class" : "create_class", current
          ? { ...input, class_id: current.id, revision: editRevision ?? current.revision }
          : input, result => {
          if (!current && result.id) onCreated?.(result.id);
        }).then(result => {
          if (current && result) setEditRevision(undefined);
        });
      }}
    >
      <h2 className="text-xl font-semibold tracking-tight">{current ? "Class details" : "Create a class"}</h2>
      {classFields.map(([field, label, maxLength]) => (
        <label className="text-sm font-medium" key={field}>
          {label}
          <input className={inputStyle} name={field} required maxLength={maxLength}
            defaultValue={current?.[field] ?? ""} />
        </label>
      ))}
      <Button className="self-start" type="submit" disabled={action.busy || Boolean(stale)}>
        {current ? "Save class details" : "Create class"}
      </Button>
      {stale && (
        <div className="grid gap-2 text-sm" role="status">
          <p>Class details changed while you were editing. Use the latest details before saving.</p>
          <Button type="reset" variant="outline" className="justify-self-start">Load latest details</Button>
        </div>
      )}
      <Feedback message={action.message} />
    </form>
  );
}

export function ArchiveClass({
  gateway, userId, selected, showClasses,
}: {
  gateway: ClassesGateway;
  userId: string;
  selected: ClassRecord;
  showClasses: () => void;
}) {
  const action = useClassCommand(gateway, userId);
  return (
    <details className="beadle-disclosure">
      <summary>Archive this class</summary>
      <form className="grid gap-3 p-4" onSubmit={event => {
        event.preventDefault();
        void action.run("archive_class", {
          class_id: selected.id,
          revision: selected.revision,
        }, showClasses);
      }}>
        <p>Publish or cancel draft meetings first. Archiving closes invitations and requests and keeps published attendance available as read-only history.</p>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5 shrink-0 accent-primary" required />
          Archive {selected.title}
        </label>
        <Button type="submit" variant="destructive" className="justify-self-start" disabled={action.busy}>Confirm archive</Button>
        <Feedback message={action.message} />
      </form>
    </details>
  );
}

export function RosterList({ enrollments }: { enrollments: Enrollment[] }) {
  if (!enrollments.length) return <p className="text-muted-foreground">No roster entries.</p>;
  return (
    <ul className="divide-y divide-border">
      {enrollments.map(row => (
        <li key={row.id} className="grid gap-0.5 break-words py-2">
          <span className="font-medium">{row.roster_name}</span>
          <span className="text-sm text-muted-foreground">
            {row.linked_user_id ? "Account linked" : "No linked account"}
            {row.eligible_until && row.eligible_until !== "infinity" ? " · Last eligible " + row.eligible_until : ""}
          </span>
          <span className="break-all text-sm text-muted-foreground">Enrollment {row.id}</span>
        </li>
      ))}
    </ul>
  );
}

export function RosterEntryActions({
  gateway, userId, classId, enrollments, rosterRevision,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  enrollments: Enrollment[];
  rosterRevision: number;
}) {
  const [selected, setSelected] = useState("");
  const row = enrollments.find(entry => entry.id === selected);
  if (!enrollments.length) return null;
  return (
    <div className="grid gap-3">
      <label className="text-sm font-medium">
        Edit roster entry
        <select className={inputStyle} value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">Choose an enrollment</option>
          {enrollments.map(entry => <option key={entry.id} value={entry.id}>
            {entry.roster_name} · {entry.id.slice(-8)}
          </option>)}
        </select>
      </label>
      {row && <EnrollmentActions key={row.id} {...{ gateway, userId, classId, row, rosterRevision }} />}
    </div>
  );
}

function EnrollmentActions({
  gateway, userId, classId, row, rosterRevision,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  row: Enrollment;
  rosterRevision: number;
}) {
  const action = useClassCommand(gateway, userId);
  const [renameRevision, setRenameRevision] = useState<number>();
  const [endRevision, setEndRevision] = useState<number>();
  const target = { class_id: classId, enrollment_id: row.id };
  const staleName = renameRevision !== undefined && renameRevision !== rosterRevision;
  const staleEnd = endRevision !== undefined && endRevision !== rosterRevision;
  return (
    <div className="grid gap-3">
      <form className="grid gap-2"
        onChange={() => setRenameRevision(revision => revision ?? rosterRevision)}
        onReset={() => setRenameRevision(undefined)}
        onSubmit={event => {
        event.preventDefault();
        if (staleName) return;
        const value = new FormData(event.currentTarget).get("roster_name");
        void action.run("rename_enrollment", {
          ...target,
          roster_revision: renameRevision ?? rosterRevision,
          roster_name: String(value ?? "").trim(),
        }).then(result => { if (result) setRenameRevision(undefined); });
      }}>
        <label className="text-sm font-medium">
          Roster name
          <input className={inputStyle} name="roster_name" defaultValue={row.roster_name} maxLength={120} required />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" disabled={action.busy || staleName}>Save roster name</Button>
          {staleName && (
            <Button type="reset" variant="ghost">Load latest name</Button>
          )}
        </div>
      </form>
      <details className="beadle-disclosure">
        <summary>Remove from future attendance</summary>
        <form className="grid gap-3 p-4"
          onChange={() => setEndRevision(revision => revision ?? rosterRevision)}
          onReset={() => setEndRevision(undefined)}
          onSubmit={event => {
          event.preventDefault();
          if (staleEnd) return;
          const fields = new FormData(event.currentTarget);
          void action.run("end_enrollment", {
            ...target,
            roster_revision: endRevision ?? rosterRevision,
            eligible_until: fields.get("eligible_until"),
            reason: String(fields.get("reason") ?? "").trim(),
          }).then(result => { if (result) setEndRevision(undefined); });
        }}>
          <p className="text-sm text-muted-foreground">Attendance after the last eligible date excludes this person. Published marks stay in their history.</p>
          <label className="text-sm font-medium">
            Last eligible date (Asia/Manila)
            <input className={inputStyle} name="eligible_until" type="date" required />
          </label>
          <label className="text-sm font-medium">
            Reason
            <input className={inputStyle} name="reason" maxLength={500} required />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={action.busy || staleEnd}>End enrollment</Button>
            {staleEnd && (
              <Button type="reset" variant="ghost">Reset end date and reason</Button>
            )}
          </div>
        </form>
      </details>
      {(staleName || staleEnd) && <p role="status">The roster changed while you were editing. Reload the changed fields before continuing.</p>}
      <Feedback message={action.message} />
    </div>
  );
}
