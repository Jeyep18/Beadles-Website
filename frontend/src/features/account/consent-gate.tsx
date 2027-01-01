import { type ReactNode, useContext, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogOut, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { ClassesContext } from "@/features/classes/context";
import type { ClassesGateway } from "@/features/classes/gateway";
import {
  getPrivacyContact,
  PRIVACY_NOTICE_VERSION,
} from "@/features/classes/model";
import { useClassesData } from "@/features/classes/queries";
import { useClassCommand } from "@/features/classes/use-command";

function ConsentPrompt({
  gateway,
  userId,
  onAccepted,
}: {
  gateway: ClassesGateway;
  userId: string;
  onAccepted: (acceptedUserId: string) => void;
}) {
  const { controller } = useAuth();
  const cmd = useClassCommand(gateway, userId);
  const privacyContact = getPrivacyContact();

  function handleAccept() {
    void cmd.run(
      "accept_privacy",
      { notice_version: PRIVACY_NOTICE_VERSION },
      () => {
        onAccepted(userId);
      },
    );
  }

  function handleSignOut() {
    if (!allowAttendanceNavigation()) return;
    void controller.signOut();
  }

  return (
    <section
      aria-labelledby="consent-gate-heading"
      className="mx-auto my-auto grid w-full max-w-xl py-4"
    >
      <Card className="gap-5 py-6">
        <CardHeader className="gap-2">
          <div className="inline-flex size-9 items-center justify-center rounded-[var(--radius-inner)] bg-brand-tint text-brand-text">
            <Shield aria-hidden="true" className="size-4" />
          </div>
          <h1
            id="consent-gate-heading"
            className="text-2xl leading-snug font-semibold tracking-tight"
          >
            Review privacy notice
          </h1>
          <CardDescription className="tabular-nums">
            Notice version {PRIVACY_NOTICE_VERSION} · Philippine Data Privacy Act
            (RA 10173)
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-5 text-sm leading-relaxed">
          <ul className="grid list-disc gap-2 pl-5 text-muted-foreground">
            <li>
              Beadles++ is an independent, optional attendance tool operated by{" "}
              <span className="font-medium text-foreground">
                John Francis Espiritu
              </span>{" "}
              for @adnu.edu.ph classes alongside the existing university
              attendance process.
            </li>
            <li>
              This acknowledgment applies to your signed-in account and is
              separate from your beadle&apos;s pre-entry informed consent
              collection before adding names to a class list.
            </li>
            <li>
              It stores your verified university email and name, class
              membership, attendance marks (Present, Late, Absent), reasonless
              Excused flags, and timestamped corrections using Google, Supabase,
              and Cloudflare, with encrypted nightly backups on GitHub and
              technical error reports without personal data. Emails about your
              account go through Resend.
            </li>
            <li>
              Class records remain available during the 3-month post-semester
              recovery window and expire 3 months after the semester ends.
            </li>
            <li>
              Student account linking is optional. Declining does not count as
              an absence; you may sign out and use your class&apos;s existing
              attendance process, or send private withdrawal, access, or
              correction requests without an account to{" "}
              {privacyContact.isEmail ? (
                <a
                  href={`mailto:${privacyContact.value}`}
                  className="font-medium text-brand-text underline"
                >
                  {privacyContact.value}
                </a>
              ) : (
                <span className="font-medium text-foreground">
                  {privacyContact.value}
                </span>
              )}
              .
            </li>
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4">
            <Link
              to="/privacy"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-text underline"
            >
              Read full privacy notice
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span>Sign out</span>
            </Button>
          </div>

          <Button
            type="button"
            disabled={cmd.busy}
            onClick={handleAccept}
            className="w-full"
          >
            I understand and agree
          </Button>

          {cmd.message && (
            <p role="status" className="text-xs text-muted-foreground">
              {cmd.message}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export function ConsentGate({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const gateway = useContext(ClassesContext);
  const { data, fetchStatus } = useClassesData(userId);
  const [acceptedUserId, setAcceptedUserId] = useState<string | null>(null);

  if (!gateway) {
    return <>{children}</>;
  }

  if (!data) {
    if (fetchStatus === "fetching") {
      return (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading workspace"
          className="mx-auto grid w-full max-w-xl py-6"
        >
          <Card className="gap-4 py-6">
            <CardHeader className="gap-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="grid gap-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-11 w-full" />
            </CardContent>
          </Card>
        </div>
      );
    }
    return <>{children}</>;
  }

  if (
    data.consentVersion === undefined ||
    data.consentVersion === PRIVACY_NOTICE_VERSION ||
    acceptedUserId === userId
  ) {
    return <>{children}</>;
  }

  return (
    <ConsentPrompt
      gateway={gateway}
      userId={userId}
      onAccepted={setAcceptedUserId}
    />
  );
}
