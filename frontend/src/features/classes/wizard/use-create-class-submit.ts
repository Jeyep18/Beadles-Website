import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { CreateClassState } from "../access";
import type { ClassesGateway } from "../gateway";
import { useClassCommand } from "../use-command";
import { buildCreateClassPayload } from "./create-class-payload";
import type { CreateClassDraft } from "./use-create-class-draft";
import type { WizardSteps } from "./use-wizard-steps";

interface CreateClassSubmitOptions {
  gateway: ClassesGateway;
  userId: string;
  draft: CreateClassDraft;
  steps: Pick<
    WizardSteps,
    | "step"
    | "goNextFromStep1"
    | "goNextFromStep2"
    | "goNextFromStep3"
    | "validateStep4"
  >;
  hasWorkspace: boolean;
  accessState: CreateClassState | undefined;
  keepBlockedForSlotRequest: boolean;
}

export function useCreateClassSubmit({
  gateway,
  userId,
  draft,
  steps,
  hasWorkspace,
  accessState,
  keepBlockedForSlotRequest,
}: CreateClassSubmitOptions) {
  const navigate = useNavigate();
  const command = useClassCommand(gateway, userId);
  const [submitting, setSubmitting] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const submittedRef = useRef(false);

  const keepWizardMounted = steps.step > 1 || draft.isDirty || submitting;
  const wizardVisible =
    hasWorkspace &&
    (keepWizardMounted ||
      (accessState === "can-create" && !keepBlockedForSlotRequest));

  useEffect(() => {
    const warnUnload = (event: BeforeUnloadEvent) => {
      if (
        wizardVisible &&
        !submittedRef.current &&
        (draft.isDirty || submitting)
      ) {
        event.preventDefault();
      }
    };
    const warnNavigate = (event: Event) => {
      if (
        wizardVisible &&
        !submittedRef.current &&
        (draft.isDirty || submitting) &&
        !window.confirm("Leave class setup? Your unsaved details will be lost.")
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warnUnload);
    window.addEventListener("beadle-attendance-navigation", warnNavigate);
    return () => {
      window.removeEventListener("beforeunload", warnUnload);
      window.removeEventListener("beadle-attendance-navigation", warnNavigate);
    };
  }, [wizardVisible, draft.isDirty, submitting]);

  function handleExitClick() {
    if (!submittedRef.current && draft.isDirty && !submitting) {
      setDiscardDialogOpen(true);
      return;
    }
    submittedRef.current = true;
    void navigate({ to: "/classes" });
  }

  function confirmDiscard() {
    submittedRef.current = true;
    setDiscardDialogOpen(false);
    void navigate({ to: "/classes" });
  }

  function handleBackToClasses() {
    void navigate({ to: "/classes" });
  }

  function handleFinalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (command.busy) return;

    if (steps.step === 1) {
      steps.goNextFromStep1();
      return;
    }
    if (steps.step === 2) {
      steps.goNextFromStep2();
      return;
    }
    if (steps.step === 3) {
      steps.goNextFromStep3();
      return;
    }

    if (!steps.validateStep4()) {
      return;
    }

    const payload = buildCreateClassPayload({
      details: draft.details,
      units: draft.units,
      patterns: draft.patterns,
      validRows: draft.rosterAnalysis.validRows,
      beadleSurname: draft.beadleSurname,
      beadleGivenName: draft.beadleGivenName,
    });

    setSubmitting(true);
    void command
      .run("create_class", payload, (result) => {
        if (result.id) {
          submittedRef.current = true;
          void navigate({
            to: "/classes/$classId",
            params: { classId: result.id },
          });
        }
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  return {
    command,
    submitting,
    keepWizardMounted,
    wizardVisible,
    discardDialogOpen,
    setDiscardDialogOpen,
    handleExitClick,
    confirmDiscard,
    handleBackToClasses,
    handleFinalSubmit,
  };
}

export type CreateClassSubmission = ReturnType<typeof useCreateClassSubmit>;
