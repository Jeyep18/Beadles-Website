import { useContext, useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, ChevronDown, ShieldAlert, ExternalLink } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  CreateClassBlockedCard,
  resolveCreateClassState,
  ResponsibilityAcknowledgment,
} from "../access";
import { ClassesContext } from "../context";
import type { ClassesGateway } from "../gateway";
import {
  composeRosterName,
  formatCalendarDate,
  formatMonthYear,
  formatPattern,
  formatSchoolYear,
  semesterLabels,
} from "../model";
import { useClassesData, useLaunchStatus } from "../queries";
import {
  ClassDetailsFields,
  PreEntryConsentBox,
  SchedulePatternsEditor,
  StudentRowsEditor,
} from "./class-form-sections";
import { useCreateClassDraft } from "./use-create-class-draft";
import { useCreateClassSubmit } from "./use-create-class-submit";
import { useWizardStepFocus, useWizardSteps } from "./use-wizard-steps";
import { STEP_TITLES } from "./wizard-helpers";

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

  const verifyCheckboxId = useId();
  const verifyErrorId = useId();
  const consentCheckboxId = useId();
  const consentErrorId = useId();
  const beadleSurnameId = useId();
  const beadleGivenId = useId();

  if (!query.data) {
    if (query.isError) {
      return (
        <Alert
          variant="destructive"
          role="alert"
          className="mx-auto grid max-w-2xl gap-3 p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight">
                Class setup unavailable
              </h1>
              <AlertDescription>
                Check your connection and try again.
              </AlertDescription>
            </div>
          </div>
          <div>
            <Button type="button" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      );
    }

    return (
      <section className="mx-auto grid w-full max-w-2xl min-w-0 gap-5" aria-busy="true">
        <Skeleton className="h-11 w-56" />
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-[380px] w-full rounded-[var(--radius-outer)]" />
        <p role="status" className="sr-only">
          Loading class setup…
        </p>
      </section>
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
    return (
      <section className="mx-auto grid w-full max-w-2xl min-w-0 gap-5" aria-busy="true">
        <Skeleton className="h-11 w-56" />
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-[380px] w-full rounded-[var(--radius-outer)]" />
        <p role="status" className="sr-only">
          Loading class setup…
        </p>
      </section>
    );
  }

  if (
    !submission.keepWizardMounted &&
    access &&
    (access.state !== "can-create" || keepBlockedForSlotRequest)
  ) {
    if (
      access.state === "needs-acknowledgment" &&
      !keepBlockedForSlotRequest
    ) {
      const managerAccess = query.data.managerAccess;
      const mode =
        managerAccess?.status !== "active"
          ? "first-time-new"
          : managerAccess.responsibilityVersion === null
            ? "first-time-existing"
            : "updated";
      return (
        <ResponsibilityAcknowledgment
          gateway={gateway}
          userId={userId}
          mode={mode}
          refreshError={query.isError}
          onRetryRefresh={() => void query.refetch()}
          onBack={submission.handleBackToClasses}
        />
      );
    }
    return (
      <CreateClassBlockedCard
        access={access}
        keepSlotRequestMounted={keepBlockedForSlotRequest}
        onKeepSlotRequestMountedChange={setKeepSlotRequestMounted}
      />
    );
  }

  const { command } = submission;
  const { step, verifyError, consentError } = steps;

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

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-foreground tabular-nums">
            {step} of 4 · {STEP_TITLES[step]}
          </span>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {draft.progressValue}% complete
          </span>
        </div>
        <Progress
          value={draft.progressValue}
          aria-label="Class setup progress"
          className="h-2 [&>[data-slot=progress-indicator]]:transition-transform [&>[data-slot=progress-indicator]]:duration-200 [&>[data-slot=progress-indicator]]:ease-out [&>[data-slot=progress-indicator]]:motion-reduce:transition-none"
        />
      </div>

      <form onSubmit={submission.handleFinalSubmit} noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{STEP_TITLES[step]}</CardTitle>
            <CardDescription>
              {step === 1 && "Enter the official subject details and term."}
              {step === 2 &&
                "Add your weekly meeting days and times (Manila time)."}
              {step === 3 &&
                "Enter the surname and given name of each classmate who agreed to be listed. Do not copy an official class list."}
              {step === 4 &&
                "Review the class details, schedule, and student count before creating."}
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-5">
            {step === 1 && (
              <ClassDetailsFields
                details={draft.details}
                onChange={draft.setDetails}
                schoolYears={draft.schoolYears}
                errors={draft.detailsErrors}
                showAllErrors={steps.attemptedStep1}
                firstFieldRef={step1Ref}
                showTermMonths
              />
            )}

            {step === 2 && (
              <SchedulePatternsEditor
                units={draft.units}
                onUnitsChange={draft.setUnits}
                patterns={draft.patterns}
                onPatternsChange={draft.setPatterns}
                showMissingDays={steps.attemptedStep2}
                firstFieldRef={step2Ref}
              />
            )}

            {step === 3 && (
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
                    showErrors={steps.attemptedStep3}
                    firstFieldRef={step3Ref}
                    existingCount={draft.beadleCount}
                  />
                </section>
              </div>
            )}

            {step === 4 && (
              <div className="grid gap-4">
                <div className="divide-y divide-border-subtle rounded-[var(--radius-inner)] border border-border bg-card">
                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        Details
                      </span>
                      <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                        {draft.details.title.trim()}
                      </p>
                      <p className="text-sm text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                        {draft.details.code.trim()} · {draft.details.section.trim()} ·{" "}
                        {semesterLabels[draft.details.semester]}{" "}
                        {formatSchoolYear(draft.details.school_year)}
                      </p>
                      {draft.details.term_start_month && draft.details.term_end_month && (
                        <p className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                          Semester: {formatMonthYear(draft.details.term_start_month)}{" "}
                          to {formatMonthYear(draft.details.term_end_month)}
                          {draft.deletionDate
                            ? ` · Scheduled deletion: ${formatCalendarDate(draft.deletionDate)} (Manila time)`
                            : ""}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      onClick={() => steps.setStep(1)}
                    >
                      Edit
                    </Button>
                  </div>

                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="grid min-w-0 flex-1 gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        Schedule
                      </span>
                      <p className="text-xs font-medium text-muted-foreground tabular-nums">
                        {draft.units} {draft.units === 1 ? "unit" : "units"} ·{" "}
                        {draft.schedStats.meetings}{" "}
                        {draft.schedStats.meetings === 1 ? "meeting" : "meetings"}
                        /week · {draft.schedStats.hours} h/week
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.patterns.map((p) => (
                          <Badge
                            key={p.id}
                            variant="secondary"
                            className="font-medium tabular-nums"
                          >
                            {formatPattern(p)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      onClick={() => steps.setStep(2)}
                    >
                      Edit
                    </Button>
                  </div>

                  <div className="grid gap-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid min-w-0 flex-1 gap-0.5">
                        <span className="text-xs font-medium text-muted-foreground">
                          Class list
                        </span>
                        <p className="text-sm font-semibold text-foreground tabular-nums">
                          {draft.rosterAnalysis.validRows.length}{" "}
                          {draft.rosterAnalysis.validRows.length === 1
                            ? "student"
                            : "students"}
                        </p>
                        {draft.beadleSurname.trim().length > 0 && (
                          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            Plus you (linked automatically):{" "}
                            <span className="font-medium text-foreground">
                              {composeRosterName({
                                surname: draft.beadleSurname,
                                given_name: draft.beadleGivenName,
                              })}
                            </span>
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        onClick={() => steps.setStep(3)}
                      >
                        Edit
                      </Button>
                    </div>

                    <Collapsible
                      open={steps.rosterPreviewOpen}
                      onOpenChange={steps.setRosterPreviewOpen}
                    >
                      <CollapsibleTrigger
                        type="button"
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs font-medium text-brand-text underline decoration-border can-hover:hover:decoration-current"
                      >
                        <span>
                          {steps.rosterPreviewOpen
                            ? "Hide student names"
                            : "Preview student names"}
                        </span>
                        <ChevronDown
                          className={cn(
                            "size-3.5 motion-safe:transition-transform motion-safe:duration-150",
                            steps.rosterPreviewOpen && "rotate-180",
                          )}
                          aria-hidden="true"
                        />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-2">
                        <ol className="max-h-48 list-inside list-decimal space-y-1 overflow-y-auto rounded-[var(--radius-inner)] bg-secondary/50 p-3 text-xs text-foreground tabular-nums">
                          {draft.rosterAnalysis.validRows.map((row) => (
                            <li
                              key={row.id}
                              className="[overflow-wrap:anywhere]"
                            >
                              {composeRosterName(row)}
                            </li>
                          ))}
                        </ol>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                </div>

                <div className="grid gap-3.5 rounded-[var(--radius-inner)] border border-border bg-secondary/40 p-4 text-sm">
                  <p className="text-muted-foreground">
                    Class lists and attendance records stay restricted to this
                    class. Share the{" "}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-brand-text underline"
                    >
                      privacy notice
                      <span className="sr-only"> (opens in a new tab)</span>
                      <ExternalLink aria-hidden="true" className="ml-0.5 inline size-3 align-[-1px]" />
                    </Link>{" "}
                    with classmates before recording attendance.
                  </p>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor={verifyCheckboxId}
                      className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-foreground select-none"
                    >
                      <Checkbox
                        ref={step4Ref}
                        id={verifyCheckboxId}
                        checked={draft.verified}
                        disabled={command.busy}
                        onCheckedChange={(checked) => {
                          draft.setVerified(checked === true);
                        }}
                        aria-invalid={Boolean(verifyError)}
                        aria-describedby={verifyError ? verifyErrorId : undefined}
                      />
                      <span>
                        I checked these names with classmates who agreed to be
                        listed, and did not copy an official class list.
                      </span>
                    </label>

                    {verifyError && (
                      <p
                        id={verifyErrorId}
                        className="flex items-center gap-1.5 text-xs font-medium text-absent"
                      >
                        <AlertCircle
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{verifyError}</span>
                      </p>
                    )}
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor={consentCheckboxId}
                      className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-foreground select-none"
                    >
                      <Checkbox
                        ref={consentRef}
                        id={consentCheckboxId}
                        checked={draft.consentAttested}
                        disabled={command.busy}
                        onCheckedChange={(checked) => {
                          draft.setConsentAttested(checked === true);
                        }}
                        aria-invalid={Boolean(consentError)}
                        aria-describedby={
                          consentError ? consentErrorId : undefined
                        }
                      />
                      <span>
                        I shared the privacy notice and obtained affirmative
                        informed consent from each classmate listed here before
                        entering their name.
                      </span>
                    </label>

                    {consentError && (
                      <p
                        id={consentErrorId}
                        className="flex items-center gap-1.5 text-xs font-medium text-absent"
                      >
                        <AlertCircle
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{consentError}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div aria-live="polite">
                  {command.message && !command.message.startsWith("Saved.") && (
                    <Alert variant="destructive" role="alert">
                      <AlertDescription>{command.message}</AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                disabled={command.busy}
                onClick={steps.goBack}
              >
                Back
              </Button>
            ) : (
              <span />
            )}

            <Button type="submit" disabled={command.busy} className="min-w-36">
              {step < 4
                ? "Continue"
                : command.saving
                  ? "Creating…"
                  : "Create class"}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <AlertDialog
        open={submission.discardDialogOpen}
        onOpenChange={submission.setDiscardDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard class setup?</AlertDialogTitle>
            <AlertDialogDescription>
              Leaving now discards the details, schedule, and student names
              entered on this page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={submission.confirmDiscard}
            >
              Discard setup
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
