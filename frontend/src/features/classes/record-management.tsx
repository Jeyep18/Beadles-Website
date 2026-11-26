import { useId, useState } from "react";
import { AlertTriangle, Archive, ChevronDown, UserCog } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClassRecord, ClassesGateway, Enrollment } from "./gateway";
import { useClassCommand } from "./use-command";

export const selectFieldClassName =
  "flex min-h-11 w-full min-w-0 rounded-[var(--radius-inner)] border border-input bg-card px-3.5 py-2 text-base text-foreground shadow-2xs transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

export const disclosureSummaryClassName =
  "flex list-none items-center justify-between gap-3 text-sm font-semibold tracking-tight text-foreground [&::-webkit-details-marker]:hidden";

function Feedback({ message }: { message: string }) {
  return message ? (
    <p role="status" className="break-words text-sm text-muted-foreground">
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

function initials(name: string): string {
  const parts = name.trim().split(/[\s,]+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const second = parts[1]?.[0] ?? "";
  return (first + second).toUpperCase();
}

export function ClassDetailsForm({
  gateway,
  userId,
  current,
  onCreated,
}: {
  gateway: ClassesGateway;
  userId: string;
  current?: ClassRecord;
  onCreated?: (id: string) => void;
}) {
  const action = useClassCommand(gateway, userId);
  const [editRevision, setEditRevision] = useState<number>();
  const formId = useId();
  const stale =
    current !== undefined &&
    editRevision !== undefined &&
    editRevision !== current.revision;
  return (
    <Card className="py-0">
      <form
        className="flex flex-col gap-5 p-5 sm:p-6"
        onChange={() =>
          setEditRevision((revision) => revision ?? current?.revision)
        }
        onReset={() => setEditRevision(undefined)}
        onSubmit={(event) => {
          event.preventDefault();
          if (stale) return;
          const form = event.currentTarget;
          const fields = new FormData(form);
          const input = Object.fromEntries(
            classFields.map(([field]) => [
              field,
              String(fields.get(field) ?? "").trim(),
            ]),
          );
          void action
            .run(
              current ? "edit_class" : "create_class",
              current
                ? {
                    ...input,
                    class_id: current.id,
                    revision: editRevision ?? current.revision,
                  }
                : input,
              (result) => {
                if (!current && result.id) onCreated?.(result.id);
              },
            )
            .then((result) => {
              if (current && result) setEditRevision(undefined);
            });
        }}
      >
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            {current ? "Class details" : "Create a class"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {current
              ? "Update the subject title, code, section, or academic term."
              : "Set up a class workspace for synthetic roster and attendance records."}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {classFields.map(([field, label, maxLength]) => {
            const inputId = `${formId}-${field}`;
            return (
              <div
                key={field}
                className={
                  field === "title"
                    ? "grid gap-1.5 sm:col-span-2"
                    : "grid gap-1.5"
                }
              >
                <Label htmlFor={inputId}>{label}</Label>
                <Input
                  id={inputId}
                  name={field}
                  required
                  maxLength={maxLength}
                  defaultValue={current?.[field] ?? ""}
                />
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={action.busy || Boolean(stale)}>
            {current ? "Save class details" : "Create class"}
          </Button>
        </div>
        {stale && (
          <Alert variant="warning" role="status" className="grid gap-3">
            <AlertDescription className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Class details changed while you were editing. Use the latest
                details before saving.
              </span>
            </AlertDescription>
            <div>
              <Button type="reset" variant="outline" size="sm">
                Load latest details
              </Button>
            </div>
          </Alert>
        )}
        <Feedback message={action.message} />
      </form>
    </Card>
  );
}

export function ArchiveClass({
  gateway,
  userId,
  selected,
  showClasses,
}: {
  gateway: ClassesGateway;
  userId: string;
  selected: ClassRecord;
  showClasses: () => void;
}) {
  const action = useClassCommand(gateway, userId);
  return (
    <details className="beadle-disclosure group border border-absent/25">
      <summary className="flex list-none items-center gap-2 text-sm font-semibold tracking-tight text-absent [&::-webkit-details-marker]:hidden">
        <Archive className="size-4 shrink-0" aria-hidden="true" />
        Archive this class
        <ChevronDown
          className="ml-auto size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <form
        className="grid gap-4 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(
            "archive_class",
            {
              class_id: selected.id,
              revision: selected.revision,
            },
            showClasses,
          );
        }}
      >
        <p className="text-sm text-muted-foreground">
          Publish or cancel draft meetings first. Archiving closes invitations
          and requests and keeps published attendance available as read-only
          history.
        </p>
        <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/40 px-3.5 py-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            required
          />
          <span className="min-w-0 [overflow-wrap:anywhere]">Archive {selected.title}</span>
        </label>
        <Button
          type="submit"
          variant="destructive"
          className="justify-self-start"
          disabled={action.busy}
        >
          Confirm archive
        </Button>
        <Feedback message={action.message} />
      </form>
    </details>
  );
}

export function RosterList({ enrollments }: { enrollments: Enrollment[] }) {
  if (!enrollments.length) {
    return <p className="text-sm text-muted-foreground">No roster entries.</p>;
  }
  return (
    <ul className="divide-y divide-border-subtle">
      {enrollments.map((row) => (
        <li
          key={row.id}
          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-xs font-semibold text-brand-text"
            >
              {initials(row.roster_name)}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="break-words text-sm font-medium text-foreground">
                {row.roster_name}
              </p>
              <p className="break-all font-mono text-xs text-muted-foreground">
                Enrollment {row.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {row.eligible_until && row.eligible_until !== "infinity" && (
              <span className="text-xs text-muted-foreground tabular-nums">
                Last eligible {row.eligible_until}
              </span>
            )}
            <Badge variant={row.linked_user_id ? "brand" : "secondary"}>
              {row.linked_user_id ? "Account linked" : "No linked account"}
            </Badge>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RosterEntryActions({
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
  const [selected, setSelected] = useState("");
  const selectId = useId();
  const row = enrollments.find((entry) => entry.id === selected);
  if (!enrollments.length) return null;
  return (
    <div className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-4">
      <div className="grid gap-1.5">
        <Label htmlFor={selectId}>
          <UserCog className="size-4 text-muted-foreground" aria-hidden="true" />
          Edit roster entry
        </Label>
        <select
          id={selectId}
          className={selectFieldClassName}
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Choose an enrollment</option>
          {enrollments.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.roster_name} · {entry.id.slice(-8)}
            </option>
          ))}
        </select>
      </div>
      {row && (
        <EnrollmentActions
          key={row.id}
          {...{ gateway, userId, classId, row, rosterRevision }}
        />
      )}
    </div>
  );
}

function EnrollmentActions({
  gateway,
  userId,
  classId,
  row,
  rosterRevision,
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
  const fieldPrefix = useId();
  const target = { class_id: classId, enrollment_id: row.id };
  const staleName =
    renameRevision !== undefined && renameRevision !== rosterRevision;
  const staleEnd = endRevision !== undefined && endRevision !== rosterRevision;
  return (
    <div className="grid gap-4 border-t border-border-subtle pt-4">
      <form
        className="grid gap-3"
        onChange={() =>
          setRenameRevision((revision) => revision ?? rosterRevision)
        }
        onReset={() => setRenameRevision(undefined)}
        onSubmit={(event) => {
          event.preventDefault();
          if (staleName) return;
          const value = new FormData(event.currentTarget).get("roster_name");
          void action
            .run("rename_enrollment", {
              ...target,
              roster_revision: renameRevision ?? rosterRevision,
              roster_name: String(value ?? "").trim(),
            })
            .then((result) => {
              if (result) setRenameRevision(undefined);
            });
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`${fieldPrefix}-name`}>Roster name</Label>
          <Input
            id={`${fieldPrefix}-name`}
            name="roster_name"
            defaultValue={row.roster_name}
            maxLength={120}
            required
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="outline"
            disabled={action.busy || staleName}
          >
            Save roster name
          </Button>
          {staleName && (
            <Button type="reset" variant="ghost">
              Load latest name
            </Button>
          )}
        </div>
      </form>
      <details className="beadle-disclosure group border border-border">
        <summary className={disclosureSummaryClassName}>
          Remove from future attendance
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <form
          className="grid gap-3 p-4"
          onChange={() =>
            setEndRevision((revision) => revision ?? rosterRevision)
          }
          onReset={() => setEndRevision(undefined)}
          onSubmit={(event) => {
            event.preventDefault();
            if (staleEnd) return;
            const fields = new FormData(event.currentTarget);
            void action
              .run("end_enrollment", {
                ...target,
                roster_revision: endRevision ?? rosterRevision,
                eligible_until: fields.get("eligible_until"),
                reason: String(fields.get("reason") ?? "").trim(),
              })
              .then((result) => {
                if (result) setEndRevision(undefined);
              });
          }}
        >
          <p className="text-sm text-muted-foreground">
            Attendance after the last eligible date excludes this person.
            Published marks stay in their history.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`${fieldPrefix}-until`}>
                Last eligible date (Asia/Manila)
              </Label>
              <Input
                id={`${fieldPrefix}-until`}
                name="eligible_until"
                type="date"
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${fieldPrefix}-reason`}>Reason</Label>
              <Input
                id={`${fieldPrefix}-reason`}
                name="reason"
                maxLength={500}
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="destructive"
              disabled={action.busy || staleEnd}
            >
              End enrollment
            </Button>
            {staleEnd && (
              <Button type="reset" variant="ghost">
                Reset end date and reason
              </Button>
            )}
          </div>
        </form>
      </details>
      {(staleName || staleEnd) && (
        <Alert variant="warning" role="status">
          <AlertDescription className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              The roster changed while you were editing. Reload the changed
              fields before continuing.
            </span>
          </AlertDescription>
        </Alert>
      )}
      <Feedback message={action.message} />
    </div>
  );
}
