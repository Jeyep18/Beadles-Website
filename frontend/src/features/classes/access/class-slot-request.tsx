import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  PauseCircle,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { CapacityRequest, ClassesGateway } from "../gateway";
import { MAX_CLASS_ALLOWANCE, PRIVACY_NOTICE_VERSION } from "../model";
import { useClassCommand } from "../use-command";
import {
  MAX_REQUEST_STEP,
  resolveClassSlotRequestState,
  type CapacityRequestsAvailabilityStatus,
} from "./slot-request-state";

const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;
const PRIVACY_REMINDER =
  "Do not include classmates' names, attendance or excuse details.";

const DRIFT_ERROR_MESSAGES = new Set([
  "You already have a pending request for more class slots.",
  "Capacity request already pending.",
  "Use your remaining class slots before requesting more.",
  "Class slots still available.",
  "Requests for more class slots are paused. Try again later.",
  "Capacity requests are closed.",
]);

const MANILA_DATE_FORMAT = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "short",
  day: "numeric",
});

function slotWord(count: number): string {
  return count === 1 ? "class slot" : "class slots";
}

function formatManilaDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return MANILA_DATE_FORMAT.format(parsed);
}

function formatPendingSentence(requestedSlots: number, createdAt: string): string {
  return `Request for ${requestedSlots} more ${slotWord(requestedSlots)} sent on ${formatManilaDate(createdAt)}. John reviews these personally.`;
}

function SlotFieldError({ id, message }: { id: string; message: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="flex items-center gap-1.5 text-xs font-medium text-absent"
    >
      <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function DecisionRow({ decision }: { decision: CapacityRequest }) {
  const dateLabel = formatManilaDate(decision.reviewed_at ?? decision.created_at);
  const granted = decision.granted_slots ?? 0;
  const requested = decision.requested_slots;
  const note = decision.decision_note?.trim() ?? "";

  let badgeLabel: string;
  let badgeClassName: string;
  let summaryText: string;
  let Icon: typeof CheckCircle2;

  if (decision.status === "approved") {
    badgeLabel = "Approved";
    badgeClassName = "border-present/30 bg-present-surface text-present";
    summaryText = `Approved ${granted} more ${slotWord(granted)}.`;
    Icon = CheckCircle2;
  } else if (decision.status === "partially_approved") {
    badgeLabel = "Partly approved";
    badgeClassName = "border-late/35 bg-late-surface text-late";
    summaryText = `Approved ${granted} of ${requested} requested ${slotWord(requested)}.`;
    Icon = Info;
  } else {
    badgeLabel = "Declined";
    badgeClassName = "border-border bg-secondary text-muted-foreground";
    summaryText = `Request for ${requested} more ${slotWord(requested)} declined.`;
    Icon = XCircle;
  }

  return (
    <div className="grid min-w-0 gap-1.5 py-2.5 text-sm first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="outline" className={badgeClassName}>
          <Icon aria-hidden="true" className="size-3" />
          <span>{badgeLabel}</span>
        </Badge>
        <span className="text-xs text-muted-foreground tabular-nums">
          {dateLabel}
        </span>
      </div>
      <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
        {summaryText}
      </p>
      {note.length > 0 && (
        <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">
          <span className="font-medium text-foreground">Note from John: </span>
          {note}
        </p>
      )}
    </div>
  );
}

export interface ClassSlotRequestSectionProps {
  gateway: ClassesGateway;
  userId: string;
  usedSlots: number;
  classAllowance: number;
  capacityRequests: readonly CapacityRequest[] | undefined;
  capacityRequestsOpen: boolean;
  capacityRequestsStatus?: CapacityRequestsAvailabilityStatus;
  launchStatusChecking?: boolean;
  onRetryLaunchStatus?: () => void;
  onKeepMountedChange?: (keepMounted: boolean) => void;
  triggerVariant?: "default" | "outline";
  showDecisionHistory?: boolean;
}

export function ClassSlotRequestSection({
  gateway,
  userId,
  usedSlots,
  classAllowance,
  capacityRequests,
  capacityRequestsOpen,
  capacityRequestsStatus = "known",
  launchStatusChecking = false,
  onRetryLaunchStatus,
  onKeepMountedChange,
  triggerVariant = "default",
  showDecisionHistory = false,
}: ClassSlotRequestSectionProps) {
  const queryClient = useQueryClient();
  const slotsFieldId = useId();
  const slotsErrorId = useId();
  const reasonFieldId = useId();
  const reasonHintId = useId();
  const reasonErrorId = useId();

  const command = useClassCommand(gateway, userId);
  const [isOpen, setIsOpen] = useState(false);
  const [requestedSlots, setRequestedSlots] = useState("1");
  const [reason, setReason] = useState("");
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failedAttemptSeq, setFailedAttemptSeq] = useState(0);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [confirmedPending, setConfirmedPending] = useState<{
    id: string | undefined;
    requestedSlots: number;
    createdAt: string;
  } | null>(null);

  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const firstFieldRef = useRef<HTMLButtonElement>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const blockReasonRef = useRef<HTMLDivElement>(null);
  const serverErrorRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<"open" | "cancel" | null>(null);
  const prevShowFormRef = useRef(false);

  const state = resolveClassSlotRequestState({
    usedSlots,
    classAllowance,
    capacityRequests,
    capacityRequestsOpen,
    capacityRequestsStatus,
  });

  const localPendingStillUnreviewed =
    confirmedPending !== null &&
    (!confirmedPending.id ||
      !state.decisions.some((item) => item.id === confirmedPending.id));

  const effectivePending = state.pendingRequest
    ? {
        requestedSlots: state.pendingRequest.requested_slots,
        createdAt: state.pendingRequest.created_at,
      }
    : localPendingStillUnreviewed
      ? confirmedPending
      : null;

  const hasPending = effectivePending !== null;
  const showForm = isOpen && !hasPending;
  const keepMounted = showForm || localPendingStillUnreviewed;

  const isOfflineMessage = command.message.startsWith("Offline.");
  const isUncertainFailure = command.message.startsWith(
    "The action was not confirmed.",
  );
  const hasServerError =
    command.message.length > 0 &&
    !command.message.startsWith("Saved.") &&
    !isOfflineMessage;

  useEffect(() => {
    onKeepMountedChange?.(keepMounted);
  }, [keepMounted, onKeepMountedChange]);

  useEffect(() => {
    const wasShowingForm = prevShowFormRef.current;
    prevShowFormRef.current = showForm;
    if (wasShowingForm && !showForm) {
      pendingFocusRef.current = null;
      if (hasPending) {
        resultRef.current?.focus();
      } else {
        (triggerButtonRef.current ?? statusRef.current)?.focus();
      }
    } else if (!wasShowingForm && showForm && pendingFocusRef.current === "open") {
      pendingFocusRef.current = null;
      firstFieldRef.current?.focus();
    }
  }, [showForm, hasPending]);

  const openFormBlockReason =
    state.kind === "paused"
      ? "Requests for more class slots are paused right now."
      : state.kind === "at-max"
        ? "10 class slots is the maximum per manager."
        : state.kind === "below-limit"
          ? "A class slot is now free. You can create a class without requesting more slots."
          : state.kind === "status-error"
            ? "We could not check whether class slot requests are open right now."
            : state.kind === "status-loading"
              ? "Checking whether class slot requests are open…"
              : null;

  const showServerError =
    hasServerError &&
    !(openFormBlockReason && DRIFT_ERROR_MESSAGES.has(command.message));

  useEffect(() => {
    if (failedAttemptSeq === 0) return;
    if (DRIFT_ERROR_MESSAGES.has(command.message)) {
      void queryClient.invalidateQueries({ queryKey: ["classes", userId] });
      void queryClient.invalidateQueries({ queryKey: ["launch-status"] });
    }
    if (showForm && showServerError) {
      serverErrorRef.current?.focus();
    } else if (showForm && openFormBlockReason) {
      blockReasonRef.current?.focus();
    }
  }, [
    failedAttemptSeq,
    command.message,
    showServerError,
    openFormBlockReason,
    showForm,
    queryClient,
    userId,
  ]);

  if (state.kind === "unsupported") {
    return null;
  }

  const trimmedReason = reason.trim();
  const trimmedLength = [...trimmedReason].length;
  const parsedSlots = Number(requestedSlots);
  const maxOptions = state.maxAdditionalSlots;

  const slotOptions: number[] = [];
  for (let i = 1; i <= maxOptions; i += 1) {
    slotOptions.push(i);
  }
  if (
    Number.isInteger(parsedSlots) &&
    parsedSlots >= 1 &&
    !slotOptions.includes(parsedSlots)
  ) {
    slotOptions.push(parsedSlots);
    slotOptions.sort((a, b) => a - b);
  }

  const slotsProblem =
    !Number.isInteger(parsedSlots) ||
    parsedSlots < 1 ||
    parsedSlots > MAX_REQUEST_STEP
      ? "Request between 1 and 8 additional class slots."
      : classAllowance + parsedSlots > MAX_CLASS_ALLOWANCE
        ? "A manager can have up to 10 class slots."
        : "";

  const reasonProblem =
    trimmedLength < MIN_REASON_LENGTH || trimmedLength > MAX_REASON_LENGTH
      ? "Enter a reason between 10 and 500 characters."
      : "";

  const slotsError = submitAttempted ? slotsProblem : "";
  const reasonError =
    submitAttempted || trimmedLength > MAX_REASON_LENGTH ? reasonProblem : "";

  function handleOpenForm() {
    setSubmitAttempted(false);
    if (
      !Number.isInteger(parsedSlots) ||
      parsedSlots < 1 ||
      (maxOptions >= 1 && parsedSlots > maxOptions)
    ) {
      setRequestedSlots("1");
    }
    pendingFocusRef.current = "open";
    setIsOpen(true);
  }

  function handleCancelForm() {
    setSubmitAttempted(false);
    pendingFocusRef.current = "cancel";
    setIsOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || command.busy || state.kind !== "eligible") return;
    setSubmitAttempted(true);

    if (slotsProblem) {
      firstFieldRef.current?.focus();
      return;
    }

    if (reasonProblem) {
      reasonInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await command.run("request_class_capacity", {
        requested_slots: parsedSlots,
        reason: trimmedReason,
        notice_version: PRIVACY_NOTICE_VERSION,
      });
      if (result) {
        setConfirmedPending({
          id: result.id,
          requestedSlots: parsedSlots,
          createdAt: new Date().toISOString(),
        });
        setReason("");
        setRequestedSlots("1");
        setSubmitAttempted(false);
        setIsOpen(false);
      } else {
        setFailedAttemptSeq((seq) => seq + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const latestDecision = state.decisions[0] ?? null;
  const earlierDecisions = state.decisions.slice(1);

  const hasTopBlock =
    hasPending ||
    showForm ||
    state.kind === "eligible" ||
    state.kind === "paused" ||
    state.kind === "at-max" ||
    state.kind === "status-error";

  if (!hasTopBlock && !latestDecision) {
    return null;
  }

  return (
    <div className="grid min-w-0 gap-3">
      {effectivePending && (
        <div
          ref={resultRef}
          tabIndex={-1}
          className="flex min-w-0 items-start gap-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Clock
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-brand-text"
          />
          <p className="min-w-0 leading-relaxed tabular-nums [overflow-wrap:anywhere]">
            {formatPendingSentence(
              effectivePending.requestedSlots,
              effectivePending.createdAt,
            )}
          </p>
        </div>
      )}

      {!effectivePending && showForm && (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
          className="grid min-w-0 gap-3.5"
        >
          {openFormBlockReason && (
            <div
              ref={blockReasonRef}
              tabIndex={-1}
              role="status"
              className="grid min-w-0 gap-2 border-b border-border-subtle pb-3 text-xs leading-relaxed text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
            >
              <p className="flex items-start gap-2 text-foreground">
                {state.kind === "paused" ? (
                  <PauseCircle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  />
                ) : (
                  <Info
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-brand-text"
                  />
                )}
                <span>{openFormBlockReason}</span>
              </p>
              {state.kind === "status-error" && onRetryLaunchStatus && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={launchStatusChecking}
                    onClick={onRetryLaunchStatus}
                  >
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    <span>
                      {launchStatusChecking ? "Checking…" : "Check again"}
                    </span>
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={slotsFieldId}>How many more class slots?</Label>
            <Select
              value={requestedSlots}
              onValueChange={setRequestedSlots}
              disabled={submitting}
            >
              <SelectTrigger
                ref={firstFieldRef}
                id={slotsFieldId}
                aria-invalid={Boolean(slotsError)}
                aria-describedby={slotsError ? slotsErrorId : undefined}
                className="min-h-11 w-full bg-card tabular-nums data-[size=default]:h-11 sm:max-w-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {slotOptions.map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count} more {slotWord(count)} ({classAllowance + count}{" "}
                    total)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SlotFieldError id={slotsErrorId} message={slotsError} />
          </div>

          <div className="grid min-w-0 gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Label htmlFor={reasonFieldId}>Reason</Label>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  trimmedLength > MAX_REASON_LENGTH
                    ? "font-medium text-absent"
                    : "text-muted-foreground",
                )}
              >
                {trimmedLength}/{MAX_REASON_LENGTH}
              </span>
            </div>
            <Textarea
              ref={reasonInputRef}
              id={reasonFieldId}
              rows={3}
              disabled={submitting}
              placeholder="e.g. Assigned as beadle for another section this semester"
              value={reason}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={
                reasonError ? `${reasonHintId} ${reasonErrorId}` : reasonHintId
              }
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              onChange={(event) => setReason(event.target.value)}
            />
            <p
              id={reasonHintId}
              className="text-xs leading-relaxed text-muted-foreground"
            >
              {PRIVACY_REMINDER}
            </p>
            <SlotFieldError id={reasonErrorId} message={reasonError} />
          </div>

          {isOfflineMessage && (
            <Alert variant="warning" role="status">
              <AlertDescription>{command.message}</AlertDescription>
            </Alert>
          )}

          {showServerError && (
            <Alert
              ref={serverErrorRef}
              tabIndex={-1}
              variant="destructive"
              role="alert"
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <AlertDescription className="[overflow-wrap:anywhere]">
                {command.message}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {state.kind === "eligible" && (
              <Button
                type="submit"
                size="sm"
                disabled={command.busy || submitting}
                className="w-full sm:w-auto"
              >
                {isUncertainFailure && !submitting && (
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                )}
                <span>
                  {submitting
                    ? "Sending request…"
                    : isUncertainFailure
                      ? "Retry request"
                      : "Send request"}
                </span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={handleCancelForm}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {!effectivePending && !showForm && state.kind === "eligible" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            ref={triggerButtonRef}
            type="button"
            variant={triggerVariant}
            size="sm"
            onClick={handleOpenForm}
            className="w-full sm:w-auto"
          >
            <Plus aria-hidden="true" className="size-4" />
            <span>Request more class slots</span>
          </Button>
        </div>
      )}

      {!effectivePending && !showForm && state.kind === "paused" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
        >
          <PauseCircle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
          <span>Requests for more class slots are paused right now.</span>
        </div>
      )}

      {!effectivePending && !showForm && state.kind === "at-max" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
          <span>10 class slots is the maximum per manager.</span>
        </div>
      )}

      {!effectivePending && !showForm && state.kind === "status-error" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="grid min-w-0 gap-2 text-xs leading-relaxed text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
        >
          <p className="flex items-start gap-2">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <span>
              We could not check whether class slot requests are open right now.
            </span>
          </p>
          {onRetryLaunchStatus && (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={launchStatusChecking}
                onClick={onRetryLaunchStatus}
              >
                <RefreshCw aria-hidden="true" className="size-3.5" />
                <span>
                  {launchStatusChecking ? "Checking…" : "Check again"}
                </span>
              </Button>
            </div>
          )}
        </div>
      )}

      {latestDecision && (
        <div
          className={cn(
            "grid min-w-0 gap-2",
            hasTopBlock && "border-t border-border-subtle pt-3",
          )}
        >
          <p className="text-xs font-medium text-muted-foreground">
            Latest decision
          </p>
          <DecisionRow decision={latestDecision} />

          {showDecisionHistory && earlierDecisions.length > 0 && (
            <Collapsible
              open={earlierOpen}
              onOpenChange={setEarlierOpen}
              className="grid min-w-0 gap-1"
            >
              <CollapsibleTrigger
                type="button"
                className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-1.5 text-xs font-medium text-brand-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="tabular-nums">
                  {earlierOpen
                    ? "Hide earlier decisions"
                    : `Earlier decisions (${earlierDecisions.length})`}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-150",
                    earlierOpen && "rotate-180",
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="grid min-w-0 divide-y divide-border-subtle border-t border-border-subtle pt-2">
                {earlierDecisions.map((decision) => (
                  <DecisionRow key={decision.id} decision={decision} />
                ))}
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}
    </div>
  );
}
