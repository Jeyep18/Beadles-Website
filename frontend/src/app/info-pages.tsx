import { Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Info, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { useAuth } from "@/features/auth/context";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";

function InfoPageFooter({ current }: { current: "privacy" | "guide" | "about" }) {
  const { state } = useAuth();
  const isSignedIn = state.status === "pending-access";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
      <Button asChild variant="outline" size="sm">
        <Link to={isSignedIn ? "/classes" : "/"}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{isSignedIn ? "Back to classes" : "Back to sign-in"}</span>
        </Link>
      </Button>

      <nav aria-label="Information pages" className="flex flex-wrap items-center gap-1">
        {current !== "privacy" && (
          <Link
            to="/privacy"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-inner)] px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <Shield aria-hidden="true" className="size-4" />
            <span>Privacy notice</span>
          </Link>
        )}
        {current !== "guide" && (
          <Link
            to="/guide"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-inner)] px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <BookOpen aria-hidden="true" className="size-4" />
            <span>Feature guide</span>
          </Link>
        )}
        {current !== "about" && (
          <Link
            to="/about"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-inner)] px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <Info aria-hidden="true" className="size-4" />
            <span>About</span>
          </Link>
        )}
      </nav>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <section
      id="privacy"
      aria-labelledby="privacy-heading"
      className="mx-auto grid w-full max-w-2xl scroll-mt-20 gap-6"
    >
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="tabular-nums">
            Notice version {PRIVACY_NOTICE_VERSION}
          </Badge>
          <span className="text-xs text-muted-foreground">
            RA 10173 · Right to be informed
          </span>
        </div>
        <h1 id="privacy-heading">Privacy and data use</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          This notice explains how Beadle collects, uses, stores, and protects
          personal data under the Philippine Data Privacy Act of 2012 (Republic
          Act No. 10173) and National Privacy Commission guidance.
        </p>
      </div>

      <Card className="gap-5 py-5 sm:py-6">
        <CardContent className="grid gap-5 text-sm leading-relaxed text-foreground">
          <section aria-labelledby="privacy-operator" className="grid gap-1.5">
            <h2
              id="privacy-operator"
              className="text-base font-semibold tracking-tight"
            >
              Operator
            </h2>
            <p className="text-muted-foreground">
              John Francis Espiritu operates Beadle as an independent student
              project for classes using @adnu.edu.ph accounts. Beadle is not an
              official institutional information system of Ateneo de Naga
              University.
            </p>
          </section>

          <section
            aria-labelledby="privacy-data"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-data"
              className="text-base font-semibold tracking-tight"
            >
              Personal data collected
            </h2>
            <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
              <li>
                University Google account details when you sign in: @adnu.edu.ph
                email address, display name, and account identifier.
              </li>
              <li>
                Class membership records: course code, section, schedule, roster
                name (Surname, Given name), enrollment dates, and join requests.
              </li>
              <li>
                Attendance records: meeting dates, session modality, Present,
                Absent, and Late marks, private beadle drafts, and timestamped
                post-publication correction reasons.
              </li>
              <li>
                Approved beadle contact channels (such as Facebook, Messenger,
                mobile number, email, or other class contact info) and privacy
                notice acceptance timestamps.
              </li>
            </ul>
          </section>

          <section
            aria-labelledby="privacy-purpose"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-purpose"
              className="text-base font-semibold tracking-tight"
            >
              Purpose and optional student sign-in
            </h2>
            <p className="text-muted-foreground">
              Beadle processes these records solely so approved class beadles
              can record, review, publish, and correct class attendance, and so
              linked students can check their own published marks and contact
              their beadle about discrepancies. Student sign-in is optional.
              Declining it does not count as an absence, and the class&apos;s
              existing attendance process remains available.
            </p>
          </section>

          <section
            aria-labelledby="privacy-basis"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-basis"
              className="text-base font-semibold tracking-tight"
            >
              Lawful basis for sensitive educational records
            </h2>
            <p className="text-muted-foreground">
              Section 3(l) of RA 10173 classifies education records as sensitive
              personal information. Beadle processes identifiable class
              attendance under Section 13(a) on the basis of specific, prior
              informed consent for the declared class attendance purpose, after
              this notice is shared with the class.
            </p>
          </section>

          <section
            aria-labelledby="privacy-recipients"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-recipients"
              className="text-base font-semibold tracking-tight"
            >
              Access rules, recipients, and hosting
            </h2>
            <p className="text-muted-foreground">
              Only the approved beadle of a class can view the full class list
              and unpublished drafts. Linked students can view only their own
              published marks and the beadle&apos;s visible contact channels.
              Google provides OAuth sign-in, Supabase hosts the database and
              authentication service, and Cloudflare serves the web application.
              Personal data is never sold or used for advertising.
            </p>
          </section>

          <section
            aria-labelledby="privacy-retention"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-retention"
              className="text-base font-semibold tracking-tight"
            >
              Retention and disposal
            </h2>
            <p className="text-muted-foreground">
              Planned retention is the active semester plus one (1) academic
              year, including database backups.{" "}
              <span className="font-medium text-foreground">
                Placeholder pending final operator confirmation before live
                real-record use:
              </span>{" "}
              John Francis Espiritu will confirm the exact retention and backup
              deletion schedule before identifiable class attendance is entered.
            </p>
          </section>

          <section
            aria-labelledby="privacy-rights"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-rights"
              className="text-base font-semibold tracking-tight"
            >
              Your data privacy rights
            </h2>
            <p className="text-muted-foreground">
              Under RA 10173, you have the right to be informed, access your
              personal data, request correction of inaccurate roster or
              attendance entries, object to or withdraw consent for optional
              processing, request erasure or blocking where applicable, and
              file a complaint with the National Privacy Commission
              (privacy.gov.ph).
            </p>
          </section>

          <section
            aria-labelledby="privacy-contact"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-contact"
              className="text-base font-semibold tracking-tight"
            >
              How to contact your beadle or the operator
            </h2>
            <p className="text-muted-foreground">
              For class join requests, roster spelling updates, or attendance
              mark corrections, message your class beadle through their listed
              class contact channel. For account removal, data access requests,
              or privacy questions about Beadle, contact the operator, John
              Francis Espiritu, directly on Facebook or ask your class beadle to
              connect you privately.
            </p>
          </section>
        </CardContent>
      </Card>

      <InfoPageFooter current="privacy" />
    </section>
  );
}

export function GuidePage() {
  return (
    <section
      aria-labelledby="guide-heading"
      className="mx-auto grid w-full max-w-3xl gap-6"
    >
      <div className="grid gap-2">
        <h1 id="guide-heading">Feature guide</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Quick workflows for class beadles and students.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="gap-4 py-5">
          <CardHeader className="gap-1">
            <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
              Class management
            </p>
            <h2 className="text-lg leading-snug font-semibold tracking-tight">
              For beadles
            </h2>
            <CardDescription>
              Requires operator-approved beadle access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  1. Create your class
                </span>
                <span className="text-muted-foreground">
                  Enter course details, weekly schedule patterns, and your class
                  list (Surname, Given name).
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  2. Share the class code or link
                </span>
                <span className="text-muted-foreground">
                  Generate an invite code or link, then verify student requests
                  before linking them to roster entries.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  3. Draft and publish meetings
                </span>
                <span className="text-muted-foreground">
                  Mark Present, Late, or Absent in a private draft (Async
                  meetings use Present and Absent only). Review the full
                  eligible roster to publish.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  4. Record corrections and contacts
                </span>
                <span className="text-muted-foreground">
                  Post-publication updates require a short reason. Set your
                  contact channels in Account so students can reach you.
                </span>
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader className="gap-1">
            <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
              Own attendance
            </p>
            <h2 className="text-lg leading-snug font-semibold tracking-tight">
              For students
            </h2>
            <CardDescription>
              Optional access with your @adnu.edu.ph account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  1. Sign in with Google
                </span>
                <span className="text-muted-foreground">
                  Use your @adnu.edu.ph Google account. Not signing up never
                  counts as an absence.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  2. Request to join
                </span>
                <span className="text-muted-foreground">
                  Open your beadle&apos;s invite link or enter the 6-character
                  class code on Join a class, then enter your roster name.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  3. View your published marks
                </span>
                <span className="text-muted-foreground">
                  Once approved, view your Present, Late, and Absent totals and
                  meeting log. Classmates&apos; marks stay private.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  4. Ask about a mark
                </span>
                <span className="text-muted-foreground">
                  Copy a meeting&apos;s details from your dashboard and message
                  your beadle through their listed contact channel.
                </span>
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-3 py-5">
        <CardHeader className="gap-1">
          <h2 className="text-base font-semibold tracking-tight">
            Marking and connection notes
          </h2>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm text-muted-foreground">
          <p className="tabular-nums">
            Arrival up to 15 minutes from the scheduled start is marked Present;
            arrival after 15 minutes is marked Late. Beadle records observed
            attendance only and does not calculate grade deductions.
          </p>
          <p>
            Drafts reopen at the last server-confirmed save. Unsaved edits made
            while disconnected stay only in the open browser tab and are lost if
            the tab closes before reconnecting.
          </p>
        </CardContent>
      </Card>

      <InfoPageFooter current="guide" />
    </section>
  );
}

export function AboutPage() {
  return (
    <section
      aria-labelledby="about-heading"
      className="mx-auto grid w-full max-w-2xl gap-6"
    >
      <div className="grid gap-2">
        <h1 id="about-heading">About Beadle</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Focused attendance tracking for @adnu.edu.ph class beadles and
          students.
        </p>
      </div>

      <Card className="gap-4 py-5 sm:py-6">
        <CardContent className="grid gap-4 text-sm leading-relaxed text-muted-foreground">
          <p className="text-foreground">
            Beadle gives class beadles one place to manage their class list,
            record private roll-call drafts, publish complete session marks, and
            log audited corrections, while giving linked students direct access
            to their own published attendance history.
          </p>
          <p>
            Built and operated independently by{" "}
            <span className="font-medium text-foreground">
              John Francis Espiritu
            </span>
            . To request beadle access for a class or ask an account question,
            reach out to John Francis Espiritu directly on Facebook.
          </p>
        </CardContent>
      </Card>

      <InfoPageFooter current="about" />
    </section>
  );
}
