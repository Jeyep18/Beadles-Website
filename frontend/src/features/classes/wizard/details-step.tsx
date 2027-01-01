import type { RefObject } from "react";
import { ClassDetailsFields } from "./class-form-sections";
import type { CreateClassDraft } from "./use-create-class-draft";

export function DetailsStep({
  draft,
  showAllErrors,
  firstFieldRef,
}: {
  draft: CreateClassDraft;
  showAllErrors: boolean;
  firstFieldRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <ClassDetailsFields
      details={draft.details}
      onChange={draft.setDetails}
      schoolYears={draft.schoolYears}
      errors={draft.detailsErrors}
      showAllErrors={showAllErrors}
      firstFieldRef={firstFieldRef}
      showTermMonths
    />
  );
}
