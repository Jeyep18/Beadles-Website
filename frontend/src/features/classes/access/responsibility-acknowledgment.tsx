import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import type { ClassesGateway } from "../gateway";
import { PRIVACY_NOTICE_VERSION, RESPONSIBILITY_VERSION } from "../model";
import { useClassCommand } from "../use-command";

const RESPONSIBILITIES: readonly string[] = [
  "Manage only classes you are authorized to handle.",
  "Protect classmates’ information.",
  "Keep attendance records accurate.",
  "Get each classmate’s consent before entering their name.",
  "Share attendance reports only with the professor.",
];

export type AcknowledgmentMode =
  | "first-time-new"
  | "first-time-existing"
  | "updated";

export interface ResponsibilityAcknowledgmentProps {
  gateway: ClassesGateway;
  userId: string;
  mode?: AcknowledgmentMode;
  refreshError?: boolean;
  onRetryRefresh?: () => void;
  onBack?: () => void;
}

export function ResponsibilityAcknowledgment({
  gateway,
  userId,
  mode = "first-time-new",
  refreshError = false,
  onRetryRefresh,
  onBack,
}: ResponsibilityAcknowledgmentProps) {
  const command = useClassCommand(gateway, userId);
  const [agreed, setAgreed] = useState(false);
  const [activatedAwaitingRefresh, setActivatedAwaitingRefresh] =
    useState(false);
  const checkboxId = useId();
  const headingId = useId();

  const isOfflineMessage = command.message.startsWith("Offline.");
  const isUncertainFailure = command.message.startsWith(
    "The action was not confirmed.",
  );
  const hasErrorMessage =
    command.message.length > 0 &&
    !command.message.startsWith("Saved.") &&
    !isOfflineMessage;

  const pageHeading =
    mode === "updated"
      ? "Review updated responsibilities"
      : "Before you create a class";
  const cardLead =
    mode === "updated"
      ? "Confirm the updated responsibilities once before creating another class."
      : mode === "first-time-existing"
        ? "Confirm these five responsibilities once before creating a class."
        : "Confirm these five responsibilities once before setting up your first class.";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agreed || command.busy) return;
    setActivatedAwaitingRefresh(false);
    const result = await command.run("activate_manager_access", {
      responsibility_version: RESPONSIBILITY_VERSION,
      notice_version: PRIVACY_NOTICE_VERSION,
    });
    if (result) {
      setActivatedAwaitingRefresh(true);
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto grid w-full max-w-2xl min-w-0 gap-5"
    >
      <div className="flex items-center gap-2">
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Back to classes"
            onClick={onBack}
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Back to classes"
          >
            <Link to="/classes">
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        )}
        <h1
          id={headingId}
          className="text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          {pageHeading}
        </h1>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <Card className="min-w-0">
          <CardHeader className="gap-1.5">
            <h2 className="flex items-center gap-2 text-lg leading-snug font-semibold tracking-tight text-foreground">
              <ShieldCheck
                aria-hidden="true"
                className="size-5 shrink-0 text-brand-text"
              />
              <span>Beadle responsibilities</span>
            </h2>
            <CardDescription className="text-sm leading-relaxed">
              {cardLead}
            </CardDescription>
          </CardHeader>

          <CardContent className="grid min-w-0 gap-5">
            <ol className="grid min-w-0 gap-2.5 text-sm leading-relaxed text-foreground">
              {RESPONSIBILITIES.map((statement, index) => (
                <li
                  key={statement}
                  className="flex min-w-0 items-baseline gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-tint text-xs font-semibold text-brand-text tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {statement}
                  </span>
                </li>
              ))}
            </ol>

            <div className="border-t border-border-subtle pt-4">
              <Link
                to="/privacy"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-text underline"
              >
                <span>Read the privacy notice</span>
                <span className="sr-only"> (opens in a new tab)</span>
                <ExternalLink
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              </Link>
            </div>

            <label
              htmlFor={checkboxId}
              className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-3.5 text-sm leading-snug font-medium text-foreground select-none has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-brand-tint/40"
            >
              <Checkbox
                id={checkboxId}
                checked={agreed}
                disabled={command.busy}
                onCheckedChange={(checked) => setAgreed(checked === true)}
                className="mt-0.5 shrink-0"
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                I understand and agree to these beadle responsibilities and the
                privacy notice.
              </span>
            </label>

            {isOfflineMessage && (
              <Alert variant="warning" role="status">
                <AlertDescription>{command.message}</AlertDescription>
              </Alert>
            )}

            {(hasErrorMessage ||
              (activatedAwaitingRefresh && refreshError && onRetryRefresh)) && (
              <div className="grid gap-2">
                {hasErrorMessage && (
                  <Alert variant="destructive" role="alert">
                    <AlertDescription className="[overflow-wrap:anywhere]">
                      {command.message}
                    </AlertDescription>
                  </Alert>
                )}

                {activatedAwaitingRefresh && refreshError && onRetryRefresh && (
                  <Alert variant="warning" role="alert" className="grid gap-2.5">
                    <AlertDescription>
                      Your responsibilities were confirmed, but your workspace
                      could not refresh. Refresh to continue to class setup.
                    </AlertDescription>
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetryRefresh}
                      >
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                        <span>Refresh workspace</span>
                      </Button>
                    </div>
                  </Alert>
                )}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-5">
            <Button
              type="submit"
              disabled={!agreed || command.busy}
              className="w-full sm:w-auto sm:min-w-52"
            >
              {command.busy && !isOfflineMessage
                ? "Confirming…"
                : isUncertainFailure
                  ? "Retry confirmation"
                  : "Continue to class setup"}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </section>
  );
}
