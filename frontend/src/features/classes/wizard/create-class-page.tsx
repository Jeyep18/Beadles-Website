import { useContext, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resolveCreateClassState } from "../access";
import { ClassesContext } from "../context";
import type { ClassesGateway } from "../gateway";
import { useClassesData, useLaunchStatus } from "../queries";
import { ClassListStep } from "./class-list-step";
import { ConfirmStep } from "./confirm-step";
import {
  CreateClassBlockedState,
  CreateClassLoadError,
  CreateClassLoadingState,
} from "./create-class-states";
import { DetailsStep } from "./details-step";
import { DiscardSetupDialog } from "./discard-setup-dialog";
import { ScheduleStep } from "./schedule-step";
import { useCreateClassDraft } from "./use-create-class-draft";
import { useCreateClassSubmit } from "./use-create-class-submit";
import { useWizardStepFocus, useWizardSteps } from "./use-wizard-steps";
import { WizardFooter } from "./wizard-footer";
import { STEP_TITLES, type WizardStep } from "./wizard-helpers";
import { WizardProgressHeader } from "./wizard-progress-header";

const STEP_DESCRIPTIONS: Record<WizardStep, string> = {
  1: "Enter the official subject details and term.",
  2: "Add your weekly meeting days and times (Manila time).",
  3: "Enter the surname and given name of each classmate who agreed to be listed. Do not copy an official class list.",
  4: "Review the class details, schedule, and student count before creating.",
};

export function CreateClassPage({ userId }: { userId: string }) {
  const gateway = useContext(ClassesContext);
  if (!gateway) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Class setup is unavailable.
      </p>
    );
  }
  return <CreateClassBody key={userId} gateway={gateway} userId={userId} />;
}

function CreateClassBody({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const query = useClassesData(userId);
  const launchStatus = useLaunchStatus();
  const draft = useCreateClassDraft();
  const { step1Ref, step2Ref, step3Ref, step4Ref, consentRef, ...steps } =
    useWizardSteps(draft);
  const [keepSlotRequestMounted, setKeepSlotRequestMounted] = useState(false);

  const access = query.data
    ? resolveCreateClassState(userId, query.data, launchStatus.data)
    : null;
  const keepBlockedForSlotRequest =
    keepSlotRequestMounted && access?.state !== "suspended";

  const submission = useCreateClassSubmit({
    gateway,
    userId,
    draft,
    steps,
    hasWorkspace: Boolean(query.data),
    accessState: access?.state,
    keepBlockedForSlotRequest,
  });

  useWizardStepFocus(steps.step, submission.wizardVisible, {
    step1Ref,
    step2Ref,
    step3Ref,
    step4Ref,
  });

  if (!query.data) {
    return query.isError ? (
      <CreateClassLoadError onRetry={() => void query.refetch()} />
    ) : (
      <CreateClassLoadingState />
    );
  }

  if (
    Boolean(query.data.managerAccess) &&
    launchStatus.isPending &&
    launchStatus.fetchStatus !== "idle" &&
    !launchStatus.data &&
    !submission.keepWizardMounted &&
    !keepBlockedForSlotRequest
  ) {
    return <CreateClassLoadingState />;
  }

  if (
    !submission.keepWizardMounted &&
    access &&
    (access.state !== "can-create" || keepBlockedForSlotRequest)
  ) {
    return (
      <CreateClassBlockedState
        gateway={gateway}
        userId={userId}
        managerAccess={query.data.managerAccess}
        access={access}
        refreshError={query.isError}
        keepBlockedForSlotRequest={keepBlockedForSlotRequest}
        onRetryRefresh={() => void query.refetch()}
        onBack={submission.handleBackToClasses}
        onKeepSlotRequestMountedChange={setKeepSlotRequestMounted}
      />
    );
  }

  const { command } = submission;
  const { step } = steps;

  return (
    <section className="mx-auto grid w-full max-w-2xl min-w-0 gap-5 lg:max-w-3xl">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Back to classes"
          onClick={submission.handleExitClick}
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Create class
        </h1>
      </div>

      <WizardProgressHeader step={step} progressValue={draft.progressValue} />

      <form onSubmit={submission.handleFinalSubmit} noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{STEP_TITLES[step]}</CardTitle>
            <CardDescription>{STEP_DESCRIPTIONS[step]}</CardDescription>
          </CardHeader>

          <CardContent className="grid gap-5">
            {step === 1 && (
              <DetailsStep
                draft={draft}
                showAllErrors={steps.attemptedStep1}
                firstFieldRef={step1Ref}
              />
            )}

            {step === 2 && (
              <ScheduleStep
                draft={draft}
                showMissingDays={steps.attemptedStep2}
                firstFieldRef={step2Ref}
              />
            )}

            {step === 3 && (
              <ClassListStep
                draft={draft}
                showErrors={steps.attemptedStep3}
                firstFieldRef={step3Ref}
              />
            )}

            {step === 4 && (
              <ConfirmStep
                draft={draft}
                rosterPreviewOpen={steps.rosterPreviewOpen}
                onRosterPreviewOpenChange={steps.setRosterPreviewOpen}
                onEditStep={steps.setStep}
                verifyRef={step4Ref}
                consentRef={consentRef}
                verifyError={steps.verifyError}
                consentError={steps.consentError}
                busy={command.busy}
                message={command.message}
              />
            )}
          </CardContent>

          <WizardFooter
            step={step}
            busy={command.busy}
            saving={command.saving}
            onBack={steps.goBack}
          />
        </Card>
      </form>

      <DiscardSetupDialog
        open={submission.discardDialogOpen}
        onOpenChange={submission.setDiscardDialogOpen}
        onConfirmDiscard={submission.confirmDiscard}
      />
    </section>
  );
}
