import type { RefObject } from "react";
import { SchedulePatternsEditor } from "./class-form-sections";
import type { CreateClassDraft } from "./use-create-class-draft";

export function ScheduleStep({
  draft,
  showMissingDays,
  firstFieldRef,
}: {
  draft: CreateClassDraft;
  showMissingDays: boolean;
  firstFieldRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <SchedulePatternsEditor
      units={draft.units}
      onUnitsChange={draft.setUnits}
      patterns={draft.patterns}
      onPatternsChange={draft.setPatterns}
      showMissingDays={showMissingDays}
      firstFieldRef={firstFieldRef}
    />
  );
}
