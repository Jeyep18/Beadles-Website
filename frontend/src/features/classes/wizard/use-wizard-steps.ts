import { useEffect, useRef, useState, type RefObject } from "react";
import type { CreateClassDraft } from "./use-create-class-draft";
import type { WizardStep } from "./wizard-helpers";

export interface WizardStepFocusRefs {
  step1Ref: RefObject<HTMLInputElement | null>;
  step2Ref: RefObject<HTMLInputElement | null>;
  step3Ref: RefObject<HTMLInputElement | null>;
  step4Ref: RefObject<HTMLButtonElement | null>;
}

export function useWizardSteps(draft: CreateClassDraft) {
  const [step, setStep] = useState<WizardStep>(1);
  const [attemptedStep1, setAttemptedStep1] = useState(false);
  const [attemptedStep2, setAttemptedStep2] = useState(false);
  const [attemptedStep3, setAttemptedStep3] = useState(false);
  const [attemptedStep4, setAttemptedStep4] = useState(false);
  const [rosterPreviewOpen, setRosterPreviewOpen] = useState(false);

  const step1Ref = useRef<HTMLInputElement>(null);
  const step2Ref = useRef<HTMLInputElement>(null);
  const step3Ref = useRef<HTMLInputElement>(null);
  const step4Ref = useRef<HTMLButtonElement>(null);
  const consentRef = useRef<HTMLButtonElement>(null);

  function goNextFromStep1() {
    setAttemptedStep1(true);
    const { detailsErrors } = draft;
    if (
      detailsErrors.title ||
      detailsErrors.code ||
      detailsErrors.section ||
      detailsErrors.semester ||
      detailsErrors.school_year ||
      detailsErrors.term_months
    ) {
      if (detailsErrors.title) step1Ref.current?.focus();
      return;
    }
    setStep(2);
  }

  function goNextFromStep2() {
    setAttemptedStep2(true);
    const { units, patterns, patternIssues } = draft;
    if (
      !Number.isFinite(units) ||
      units < 0.5 ||
      units > 12 ||
      patterns.length === 0 ||
      patternIssues.length > 0
    ) {
      return;
    }
    setStep(3);
  }

  function goNextFromStep3() {
    setAttemptedStep3(true);
    const { rosterAnalysis } = draft;
    if (
      rosterAnalysis.validRows.length === 0 ||
      rosterAnalysis.rowErrors.size > 0 ||
      rosterAnalysis.overLimit
    ) {
      return;
    }
    draft.pruneEmptyRows();
    setStep(4);
  }

  function goBack() {
    setStep((prev) => (prev - 1) as WizardStep);
  }

  function validateStep4(): boolean {
    setAttemptedStep4(true);
    if (!draft.verified) {
      step4Ref.current?.focus();
      return false;
    }
    if (!draft.consentAttested) {
      consentRef.current?.focus();
      return false;
    }
    const { detailsErrors, patternIssues, rosterAnalysis } = draft;
    return !(
      detailsErrors.title ||
      detailsErrors.code ||
      detailsErrors.section ||
      detailsErrors.term_months ||
      patternIssues.length > 0 ||
      rosterAnalysis.validRows.length === 0 ||
      rosterAnalysis.rowErrors.size > 0 ||
      rosterAnalysis.overLimit
    );
  }

  const verifyError =
    attemptedStep4 && !draft.verified
      ? "Confirm that these names came from classmates who agreed, not a copied official list."
      : undefined;
  const consentError =
    attemptedStep4 && !draft.consentAttested
      ? "Confirm that you obtained informed consent from each listed classmate before saving."
      : undefined;

  return {
    step,
    setStep,
    attemptedStep1,
    attemptedStep2,
    attemptedStep3,
    rosterPreviewOpen,
    setRosterPreviewOpen,
    step1Ref,
    step2Ref,
    step3Ref,
    step4Ref,
    consentRef,
    goNextFromStep1,
    goNextFromStep2,
    goNextFromStep3,
    goBack,
    validateStep4,
    verifyError,
    consentError,
  };
}

export function useWizardStepFocus(
  step: WizardStep,
  wizardVisible: boolean,
  { step1Ref, step2Ref, step3Ref, step4Ref }: WizardStepFocusRefs,
) {
  useEffect(() => {
    if (!wizardVisible) return;
    const frame = window.requestAnimationFrame(() => {
      if (step === 1) step1Ref.current?.focus();
      else if (step === 2) step2Ref.current?.focus();
      else if (step === 3) step3Ref.current?.focus();
      else if (step === 4) step4Ref.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step, wizardVisible, step1Ref, step2Ref, step3Ref, step4Ref]);
}

export type WizardSteps = ReturnType<typeof useWizardSteps>;
