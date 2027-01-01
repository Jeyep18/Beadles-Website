import { useId, type RefObject } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreEntryConsentBox, StudentRowsEditor } from "./class-form-sections";
import type { CreateClassDraft } from "./use-create-class-draft";

export function ClassListStep({
  draft,
  showErrors,
  firstFieldRef,
}: {
  draft: CreateClassDraft;
  showErrors: boolean;
  firstFieldRef: RefObject<HTMLInputElement | null>;
}) {
  const beadleSurnameId = useId();
  const beadleGivenId = useId();

  return (
    <div className="grid gap-6">
      <PreEntryConsentBox />

      <section
        aria-labelledby="wizard-beadle-name-heading"
        className="grid gap-3.5 rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/15 p-4 sm:p-5"
      >
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="wizard-beadle-name-heading"
              className="text-sm font-semibold text-foreground"
            >
              1. Your own name (optional)
            </h3>
            <Badge variant="brand">Optional · Linked to you</Badge>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Only fill this in if you are also enrolled as a student in
            this class. It adds your row automatically and links your
            account so you can track your own attendance.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={beadleSurnameId} className="text-xs">
              Your surname
            </Label>
            <Input
              id={beadleSurnameId}
              type="text"
              placeholder="e.g. Santos"
              maxLength={60}
              value={draft.beadleSurname}
              onChange={(e) => draft.setBeadleSurname(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={beadleGivenId} className="text-xs">
              Your given name
            </Label>
            <Input
              id={beadleGivenId}
              type="text"
              placeholder="e.g. Laya"
              maxLength={60}
              value={draft.beadleGivenName}
              onChange={(e) => draft.setBeadleGivenName(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="wizard-students-list-heading"
        className="grid gap-4 border-t border-border-subtle pt-5"
      >
        <div className="grid gap-1">
          <h3
            id="wizard-students-list-heading"
            className="text-sm font-semibold text-foreground"
          >
            2. Students on the class list
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Add the rest of the classmates who agreed to be listed
            (surname first). You do not need to repeat your own name
            below if you entered it above.
          </p>
        </div>

        <StudentRowsEditor
          rows={draft.rows}
          onRowsChange={draft.setRows}
          analysis={draft.rosterAnalysis}
          showErrors={showErrors}
          firstFieldRef={firstFieldRef}
          existingCount={draft.beadleCount}
        />
      </section>
    </div>
  );
}
