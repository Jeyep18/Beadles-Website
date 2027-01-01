import { useId, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ExternalLink } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmSummary } from "./confirm-summary";
import type { CreateClassDraft } from "./use-create-class-draft";
import type { WizardStep } from "./wizard-helpers";

export function ConfirmStep({
  draft,
  rosterPreviewOpen,
  onRosterPreviewOpenChange,
  onEditStep,
  verifyRef,
  consentRef,
  verifyError,
  consentError,
  busy,
  message,
}: {
  draft: CreateClassDraft;
  rosterPreviewOpen: boolean;
  onRosterPreviewOpenChange: (open: boolean) => void;
  onEditStep: (step: WizardStep) => void;
  verifyRef: RefObject<HTMLButtonElement | null>;
  consentRef: RefObject<HTMLButtonElement | null>;
  verifyError: string | undefined;
  consentError: string | undefined;
  busy: boolean;
  message: string;
}) {
  const verifyCheckboxId = useId();
  const verifyErrorId = useId();
  const consentCheckboxId = useId();
  const consentErrorId = useId();

  return (
    <div className="grid gap-4">
      <ConfirmSummary
        draft={draft}
        rosterPreviewOpen={rosterPreviewOpen}
        onRosterPreviewOpenChange={onRosterPreviewOpenChange}
        onEditStep={onEditStep}
      />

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
            <ExternalLink
              aria-hidden="true"
              className="ml-0.5 inline size-3 align-[-1px]"
            />
          </Link>{" "}
          with classmates before recording attendance.
        </p>

        <div className="grid gap-1.5">
          <label
            htmlFor={verifyCheckboxId}
            className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-foreground select-none"
          >
            <Checkbox
              ref={verifyRef}
              id={verifyCheckboxId}
              checked={draft.verified}
              disabled={busy}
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
              disabled={busy}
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
        {message && !message.startsWith("Saved.") && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
