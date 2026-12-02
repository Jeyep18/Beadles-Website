import { useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClassesGateway, ClassRecord, JoinRequest } from "../gateway";
import { clearInviteIntent } from "../invite-intent";
import { composeRosterName } from "../model";
import { useClassCommand } from "../use-command";
import {
  normalizeClassCode,
  sanitizeClassCodeInput,
  validateJoinFields,
  type JoinFieldErrors,
} from "./join-helpers";

type TouchedFields = {
  code?: boolean | undefined;
  surname?: boolean | undefined;
  givenName?: boolean | undefined;
};

export function JoinClassForm({
  gateway,
  userId,
  inviteToken,
  onClearInvite,
  compact = false,
}: {
  gateway: ClassesGateway;
  userId: string;
  inviteToken?: string | null | undefined;
  onClearInvite?: (() => void) | undefined;
  compact?: boolean | undefined;
}) {
  const mode = inviteToken ? "token" : "code";
  const [code, setCode] = useState("");
  const [surname, setSurname] = useState("");
  const [givenName, setGivenName] = useState("");
  const [touched, setTouched] = useState<TouchedFields>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);

  const idPrefix = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const surnameRef = useRef<HTMLInputElement>(null);
  const givenNameRef = useRef<HTMLInputElement>(null);

  const command = useClassCommand(gateway, userId);

  const errors: JoinFieldErrors = validateJoinFields({
    mode,
    code,
    surname,
    givenName,
  });

  const codeError = (submittedAttempt || touched.code) ? errors.code : undefined;
  const surnameError =
    (submittedAttempt || touched.surname) ? errors.surname : undefined;
  const givenNameError =
    (submittedAttempt || touched.givenName) ? errors.givenName : undefined;

  function focusFirstInvalid(currentErrors: JoinFieldErrors) {
    if (mode === "code" && currentErrors.code) {
      codeRef.current?.focus();
      return;
    }
    if (currentErrors.surname) {
      surnameRef.current?.focus();
      return;
    }
    if (currentErrors.givenName) {
      givenNameRef.current?.focus();
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (command.busy) return;

    setSubmittedAttempt(true);
    const nextErrors = validateJoinFields({ mode, code, surname, givenName });
    if (nextErrors.code || nextErrors.surname || nextErrors.givenName) {
      focusFirstInvalid(nextErrors);
      return;
    }

    const rosterName = composeRosterName({
      surname,
      given_name: givenName,
    });

    const payload =
      mode === "token" && inviteToken
        ? { token: inviteToken, roster_name: rosterName }
        : { code: normalizeClassCode(code), roster_name: rosterName };

    void command.run("request_join", payload, () => {
      if (mode === "token") {
        clearInviteIntent();
        onClearInvite?.();
      }
      setCode("");
      setSurname("");
      setGivenName("");
      setTouched({});
      setSubmittedAttempt(false);
    });
  }

  const codeInputId = `${idPrefix}-code`;
  const codeErrorId = `${idPrefix}-code-error`;
  const surnameInputId = `${idPrefix}-surname`;
  const surnameErrorId = `${idPrefix}-surname-error`;
  const givenInputId = `${idPrefix}-given`;
  const givenErrorId = `${idPrefix}-given-error`;

  return (
    <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
      {mode === "code" && (
        <div className="grid gap-1.5">
          <Label htmlFor={codeInputId}>Class code</Label>
          <Input
            ref={codeRef}
            id={codeInputId}
            name="code"
            value={code}
            onChange={(event) =>
              setCode(sanitizeClassCodeInput(event.target.value))
            }
            onBlur={() =>
              setTouched((prev) => (prev.code ? prev : { ...prev, code: true }))
            }
            placeholder="K7P-3QX"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="next"
            maxLength={7}
            className={
              compact
                ? "font-mono tracking-wider uppercase sm:max-w-56"
                : "font-mono tracking-wider uppercase sm:max-w-64"
            }
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? codeErrorId : undefined}
          />
          {codeError && (
            <p
              id={codeErrorId}
              className="flex items-center gap-1.5 text-xs font-medium text-absent"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{codeError}</span>
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={surnameInputId}>Surname</Label>
          <Input
            ref={surnameRef}
            id={surnameInputId}
            name="surname"
            value={surname}
            onChange={(event) => setSurname(event.target.value)}
            onBlur={() =>
              setTouched((prev) =>
                prev.surname ? prev : { ...prev, surname: true },
              )
            }
            placeholder="Dela Cruz"
            autoComplete="family-name"
            enterKeyHint="next"
            maxLength={80}
            aria-invalid={Boolean(surnameError)}
            aria-describedby={surnameError ? surnameErrorId : undefined}
          />
          {surnameError && (
            <p
              id={surnameErrorId}
              className="flex items-center gap-1.5 text-xs font-medium text-absent"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{surnameError}</span>
            </p>
          )}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor={givenInputId}>Given name</Label>
          <Input
            ref={givenNameRef}
            id={givenInputId}
            name="given_name"
            value={givenName}
            onChange={(event) => setGivenName(event.target.value)}
            onBlur={() =>
              setTouched((prev) =>
                prev.givenName ? prev : { ...prev, givenName: true },
              )
            }
            placeholder="Juan"
            autoComplete="given-name"
            enterKeyHint="send"
            maxLength={80}
            aria-invalid={Boolean(givenNameError)}
            aria-describedby={givenNameError ? givenErrorId : undefined}
          />
          {givenNameError && (
            <p
              id={givenErrorId}
              className="flex items-center gap-1.5 text-xs font-medium text-absent"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{givenNameError}</span>
            </p>
          )}
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Requesting to join links your optional student account only after your
        beadle approves your match to an existing consented roster entry. Read
        the{" "}
        <Link to="/privacy" className="font-medium text-brand-text underline">
          privacy notice
        </Link>{" "}
        before continuing.
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {mode === "token" && onClearInvite && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={command.busy}
            onClick={() => {
              clearInviteIntent();
              onClearInvite();
            }}
          >
            Use a class code instead
          </Button>
        )}

        <Button type="submit" disabled={command.busy} className="min-w-36">
          {command.busy ? "Sending…" : "Request to join"}
        </Button>
      </div>

      <div aria-live="polite">
        {command.message && (
          <Alert
            variant={
              command.message.startsWith("Saved.") ? "success" : "default"
            }
            role={
              command.message.startsWith("Saved.") ? "status" : "alert"
            }
          >
            <AlertDescription>
              {command.message.startsWith("Saved.")
                ? "Join request sent. Your beadle will verify and link your name."
                : command.message}
            </AlertDescription>
          </Alert>
        )}
      </div>
    </form>
  );
}

export function OwnJoinRequestsList({
  requests,
  classes,
}: {
  requests: readonly JoinRequest[];
  classes: readonly ClassRecord[];
}) {
  const visible = requests.filter(
    (req) =>
      req.state === "pending" ||
      req.state === "denied" ||
      (req.state === "approved" && !classes.some((c) => c.id === req.class_id)),
  );

  if (visible.length === 0) return null;

  return (
    <section
      aria-label="Join requests"
      className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-outer)] bg-surface-raised p-5 text-foreground shadow-raised sm:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">
          Your join requests
        </h2>
        <Badge variant="secondary" className="tabular-nums">
          {visible.length}
        </Badge>
      </div>

      <ul className="divide-y divide-border-subtle">
        {visible.map((row) => {
          const matchedClass = classes.find((c) => c.id === row.class_id);
          return (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium [overflow-wrap:anywhere]">
                  {row.roster_name}
                </p>
                {matchedClass && (
                  <p className="text-xs text-muted-foreground">
                    <Link
                      to="/classes/$classId"
                      params={{ classId: matchedClass.id }}
                      className="underline decoration-border can-hover:hover:text-foreground"
                    >
                      {matchedClass.title} ({matchedClass.section})
                    </Link>
                  </p>
                )}
              </div>

              {row.state === "approved" ? (
                <Badge
                  variant="outline"
                  className="border-present/30 bg-present-surface text-present"
                >
                  <CheckCircle2 aria-hidden="true" />
                  Approved
                </Badge>
              ) : row.state === "denied" ? (
                <Badge variant="destructive">
                  <XCircle aria-hidden="true" />
                  Denied
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-late/35 bg-late-surface text-late"
                >
                  <Clock aria-hidden="true" />
                  Pending review
                </Badge>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
