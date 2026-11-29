import { useContext, useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Star,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useVerificationPaused } from "@/features/auth/context";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";
import { BackendClientContext } from "@/lib/backend-client-context";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

type FeedbackCategory = "bug" | "suggestion" | "general";

const CATEGORIES: ReadonlyArray<{
  value: FeedbackCategory;
  label: string;
  hint: string;
}> = [
  { value: "bug", label: "Bug report", hint: "Something broke or behaved unexpectedly" },
  { value: "suggestion", label: "Usability suggestion", hint: "A flow or layout improvement" },
  { value: "general", label: "General feedback", hint: "Overall experience or questions" },
];

const RATING_LABELS: Readonly<Record<number, string>> = {
  1: "Needs work",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Excellent",
};

const safeServerMessages = new Map<string, string>([
  ["Choose a feedback category.", "Choose a feedback category."],
  ["Choose a rating from 1 to 5 stars.", "Choose a star rating from 1 to 5."],
  [
    "Enter between 10 and 2,000 characters of feedback.",
    "Enter between 10 and 2,000 characters of feedback.",
  ],
  [
    "Keep the device or page note to 200 characters or fewer.",
    "Keep the device or page note to 200 characters or fewer.",
  ],
  [
    "Invalid privacy notice version.",
    "Privacy notice version could not be confirmed. Refresh and try again.",
  ],
  [
    "Daily feedback limit reached. Please try again tomorrow.",
    "You reached the daily feedback limit of 5 messages. Please try again tomorrow.",
  ],
  [
    "University Google access required.",
    "Sign in again with your @adnu.edu.ph Google account.",
  ],
  [
    "Operation ID already used for different input.",
    "This submission conflicted with a previous attempt. Try submitting again.",
  ],
]);

export function FeedbackPage({
  email,
}: {
  email: string;
}) {
  const client = useContext(BackendClientContext);
  const online = useOnline();
  const paused = useVerificationPaused();
  const canSubmitNetwork = Boolean(client) && online && !paused;

  const emailId = useId();
  const ratingErrorId = useId();
  const contextId = useId();
  const contextErrorId = useId();
  const messageId = useId();
  const messageErrorId = useId();

  const firstStarRef = useRef<HTMLButtonElement>(null);
  const contextInputRef = useRef<HTMLInputElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const attemptRef = useRef<{ signature: string; operationId: string } | null>(
    null,
  );
  const submittingRef = useRef(false);

  const [category, setCategory] = useState<FeedbackCategory>("general");
  const [rating, setRating] = useState<number | null>(null);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [contextNote, setContextNote] = useState("");
  const [message, setMessage] = useState("");
  const [messageTouched, setMessageTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [uncertainFailure, setUncertainFailure] = useState(false);
  const [sent, setSent] = useState(false);

  const trimmedContext = contextNote.trim();
  const trimmedMessage = message.trim();

  const ratingError =
    submitAttempted && rating === null
      ? "Choose a star rating from 1 to 5."
      : "";

  const contextError =
    trimmedContext.length > 200
      ? "Keep the device or page note to 200 characters or fewer."
      : "";

  const messageError =
    (messageTouched || submitAttempted) && trimmedMessage.length < 10
      ? "Enter at least 10 characters of feedback."
      : trimmedMessage.length > 2000
        ? "Keep your feedback to 2,000 characters or fewer."
        : "";

  function resetForm() {
    setCategory("general");
    setRating(null);
    setHoverRating(null);
    setContextNote("");
    setMessage("");
    setMessageTouched(false);
    setSubmitAttempted(false);
    setSubmitError("");
    setUncertainFailure(false);
    setSent(false);
    attemptRef.current = null;
  }

  async function submitFeedback() {
    if (submittingRef.current || !canSubmitNetwork || !client) return;
    setSubmitAttempted(true);

    if (rating === null) {
      firstStarRef.current?.focus();
      return;
    }
    if (trimmedContext.length > 200) {
      contextInputRef.current?.focus();
      return;
    }
    if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      messageInputRef.current?.focus();
      return;
    }

    const payload = {
      category,
      rating,
      context_note: trimmedContext.length > 0 ? trimmedContext : null,
      message: trimmedMessage,
      notice_version: PRIVACY_NOTICE_VERSION,
    };
    const signature = JSON.stringify(payload);
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = {
        signature,
        operationId: crypto.randomUUID(),
      };
    }

    submittingRef.current = true;
    setBusy(true);
    setSubmitError("");
    setUncertainFailure(false);

    try {
      const { data, error } = await client.rpc("submit_beta_feedback", {
        p_input: {
          ...payload,
          operation_id: attemptRef.current.operationId,
        },
      });
      if (error) {
        const known = safeServerMessages.get(error.message);
        if (known) {
          attemptRef.current = null;
          setSubmitError(known);
        } else {
          setUncertainFailure(true);
          setSubmitError(
            "Your feedback response was not confirmed. Retry the same submission to avoid losing or duplicating your message.",
          );
        }
        return;
      }
      if (!data || typeof data !== "object") {
        setUncertainFailure(true);
        setSubmitError(
          "Your feedback response was not confirmed. Retry the same submission to avoid losing or duplicating your message.",
        );
        return;
      }
      attemptRef.current = null;
      setSent(true);
    } catch {
      setUncertainFailure(true);
      setSubmitError(
        "Your feedback response was not confirmed. Retry the same submission to avoid losing or duplicating your message.",
      );
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="feedback-heading"
      className="mx-auto grid w-full max-w-xl min-w-0 gap-6 py-2 sm:py-4"
    >
      <header className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">Beta feedback</Badge>
        </div>
        <h1 id="feedback-heading">Send feedback</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Share bugs, rough edges, or suggestions directly with John Francis
          Espiritu. Both students and beadles can use this form.
        </p>
      </header>

      {sent ? (
        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1.5">
            <div className="flex items-center gap-2">
              <Badge variant="brand">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                <span>Feedback sent</span>
              </Badge>
            </div>
            <CardTitle className="text-xl">Thanks for your feedback</CardTitle>
            <CardDescription className="[overflow-wrap:anywhere]">
              Your message was saved and queued for John&apos;s inbox. If he
              needs to follow up, he can reply to{" "}
              <span className="font-medium text-foreground">{email}</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2.5">
            <Button asChild>
              <Link to="/classes">Back to classes</Link>
            </Button>
            <Button type="button" variant="outline" onClick={resetForm}>
              <MessageSquare aria-hidden="true" className="size-4" />
              <span>Send another message</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1">
            <CardTitle className="text-lg">Tell John what happened</CardTitle>
            <CardDescription>
              Short, specific notes help most. For attendance mark disputes,
              contact your class beadle from your class page instead.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid min-w-0 gap-4">
            {!client && (
              <Alert>
                <AlertTitle>Feedback unavailable</AlertTitle>
                <AlertDescription>
                  Feedback submission is unavailable in this environment.
                </AlertDescription>
              </Alert>
            )}

            <form
              className="grid min-w-0 gap-4"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submitFeedback();
              }}
            >
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={emailId}>Verified university email</Label>
                <Input
                  id={emailId}
                  type="email"
                  value={email}
                  readOnly
                  className="bg-secondary/50 text-muted-foreground"
                />
              </div>

              <fieldset className="grid min-w-0 gap-2" disabled={busy}>
                <legend className="text-sm font-medium text-foreground">
                  Category
                </legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {CATEGORIES.map((option) => {
                    const selected = category === option.value;
                    return (
                      <label
                        key={option.value}
                        className={cn(
                          "flex min-h-11 cursor-pointer flex-col justify-center gap-0.5 rounded-[var(--radius-inner)] border px-3 py-2 text-left transition-colors select-none",
                          selected
                            ? "border-primary bg-brand-tint/45 text-foreground"
                            : "border-border bg-card text-muted-foreground can-hover:hover:bg-secondary/60 can-hover:hover:text-foreground",
                        )}
                      >
                        <input
                          type="radio"
                          name="feedback_category"
                          value={option.value}
                          checked={selected}
                          onChange={() => {
                            setCategory(option.value);
                            if (submitError) setSubmitError("");
                          }}
                          className="sr-only"
                        />
                        <span className="text-sm font-semibold text-foreground">
                          {option.label}
                        </span>
                        <span className="text-[11px] leading-snug text-muted-foreground">
                          {option.hint}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="grid min-w-0 gap-2" disabled={busy}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <legend className="text-sm font-medium text-foreground">
                    Overall rating
                  </legend>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {(hoverRating ?? rating) !== null
                      ? `${hoverRating ?? rating} / 5 · ${RATING_LABELS[(hoverRating ?? rating) as number]}`
                      : "1 (lowest) to 5 (highest)"}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Overall rating from 1 to 5 stars"
                  aria-invalid={Boolean(ratingError)}
                  aria-describedby={ratingError ? ratingErrorId : undefined}
                  onMouseLeave={() => setHoverRating(null)}
                  className="grid w-full grid-cols-5 gap-2"
                >
                  {[1, 2, 3, 4, 5].map((value) => {
                    const active = (hoverRating ?? rating ?? 0) >= value;
                    const selected = rating === value;
                    return (
                      <button
                        key={value}
                        ref={value === 1 ? firstStarRef : undefined}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={`${value} ${value === 1 ? "star" : "stars"} — ${RATING_LABELS[value]}`}
                        disabled={busy}
                        onMouseEnter={() => setHoverRating(value)}
                        onClick={() => {
                          setRating(value);
                          if (submitError) setSubmitError("");
                        }}
                        className={cn(
                          "inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-[var(--radius-inner)] border transition-colors select-none motion-safe:active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          selected
                            ? "border-late/60 bg-late-surface/75 text-late"
                            : active
                              ? "border-late/35 bg-late-surface/40 text-late"
                              : "border-border bg-card text-muted-foreground can-hover:hover:border-late/35 can-hover:hover:bg-late-surface/30 can-hover:hover:text-late",
                        )}
                      >
                        <Star
                          aria-hidden="true"
                          className={cn(
                            "size-5 transition-transform duration-150 sm:size-6",
                            active && "fill-current",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
                {ratingError && (
                  <p
                    id={ratingErrorId}
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-absent"
                  >
                    <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>{ratingError}</span>
                  </p>
                )}
              </fieldset>

              <div className="grid min-w-0 gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Label htmlFor={contextId}>
                    Device, browser, or page{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </Label>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {contextNote.length}/200
                  </span>
                </div>
                <Input
                  ref={contextInputRef}
                  id={contextId}
                  name="context_note"
                  type="text"
                  maxLength={200}
                  disabled={busy}
                  placeholder="e.g. Chrome on Android, Take attendance page"
                  value={contextNote}
                  aria-invalid={Boolean(contextError)}
                  aria-describedby={contextError ? contextErrorId : undefined}
                  onChange={(event) => {
                    setContextNote(event.target.value);
                    if (submitError) setSubmitError("");
                  }}
                />
                {contextError && (
                  <p
                    id={contextErrorId}
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-absent"
                  >
                    <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>{contextError}</span>
                  </p>
                )}
              </div>

              <div className="grid min-w-0 gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Label htmlFor={messageId}>Feedback</Label>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {message.length}/2,000
                  </span>
                </div>
                <Textarea
                  ref={messageInputRef}
                  id={messageId}
                  name="feedback_message"
                  rows={5}
                  maxLength={2000}
                  disabled={busy}
                  placeholder="What worked well, where did you get stuck, or what would you change first?"
                  value={message}
                  aria-invalid={Boolean(messageError)}
                  aria-describedby={messageError ? messageErrorId : undefined}
                  onBlur={() => setMessageTouched(true)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  onChange={(event) => {
                    setMessage(event.target.value);
                    if (submitError) setSubmitError("");
                  }}
                />
                {messageError && (
                  <p
                    id={messageErrorId}
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-absent"
                  >
                    <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>{messageError}</span>
                  </p>
                )}
              </div>

              <div className="grid min-w-0 gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                    <Shield aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
                    <span>Feedback privacy notice</span>
                  </span>
                  <Badge variant="outline" className="tabular-nums">
                    Version {PRIVACY_NOTICE_VERSION}
                  </Badge>
                </div>
                <p className="leading-relaxed text-muted-foreground">
                  Sending feedback stores your verified @adnu.edu.ph email and
                  message privately and delivers them to John Francis Espiritu
                  through Resend with open and click tracking off. Do not
                  include student names, real attendance records, excuse
                  details, or class invite links.
                </p>
                <div>
                  <Link
                    to="/privacy"
                    className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-text underline"
                  >
                    Read full privacy notice
                  </Link>
                </div>
              </div>

              {!online || paused ? (
                <Alert variant="warning" role="status">
                  <AlertDescription>
                    Offline or session check paused. Reconnect before sending
                    feedback.
                  </AlertDescription>
                </Alert>
              ) : null}

              {submitError && (
                <Alert variant="destructive" role="alert" className="grid gap-2.5">
                  <AlertDescription className="[overflow-wrap:anywhere]">
                    {submitError}
                  </AlertDescription>
                  {uncertainFailure && (
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!canSubmitNetwork || busy}
                        onClick={() => void submitFeedback()}
                      >
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                        <span>Retry same submission</span>
                      </Button>
                    </div>
                  )}
                </Alert>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <Button variant="outline" size="sm" asChild>
                  <Link to="/classes">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    <span>Back to classes</span>
                  </Link>
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy || !canSubmitNetwork}
                  className="w-full sm:w-auto sm:min-w-44"
                >
                  <Send aria-hidden="true" className="size-4" />
                  <span>{busy ? "Sending..." : "Send feedback"}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
