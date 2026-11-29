import { useEffect, useRef, useState } from "react";
import { sceneTitles } from "./tour-scenes";
import { AttendanceTour } from "./attendance-tour";
import { Link, useLocation } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  ExternalLink,
  Globe,
  Info,
  MessageSquare,
  Shield,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { APPLY_PATH } from "@/features/apply/apply-intent";
import { useAuth } from "@/features/auth/context";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";

function InfoPageFooter({
  current,
}: {
  current: "privacy" | "guide" | "about";
}) {
  const { state } = useAuth();
  const isSignedIn = state.status === "pending-access";

  return (
    <div className="flex flex-col items-center gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
      <Button asChild variant="outline" size="sm">
        <Link to={isSignedIn ? "/classes" : "/"}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>{isSignedIn ? "Back to classes" : "Back to Beadles++"}</span>
        </Link>
      </Button>

      <nav
        aria-label="Information pages"
        className="flex flex-wrap items-center justify-center gap-1"
      >
        {current !== "privacy" && (
          <Link
            to="/privacy"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <Shield aria-hidden="true" className="size-4" />
            <span>Privacy notice</span>
          </Link>
        )}
        {current !== "guide" && (
          <Link
            to="/guide"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <BookOpen aria-hidden="true" className="size-4" />
            <span>Feature guide</span>
          </Link>
        )}
        {current !== "about" && (
          <Link
            to="/about"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <Info aria-hidden="true" className="size-4" />
            <span>About Beadles++</span>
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
      className="mx-auto grid w-full max-w-2xl min-w-0 scroll-mt-20 gap-6"
    >
      <div className="grid min-w-0 gap-2">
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
          This notice explains how Beadles++ collects, uses, stores, and
          protects personal data under the Philippine Data Privacy Act of 2012,
          Republic Act No. 10173, and National Privacy Commission guidance.
        </p>
      </div>

      <Alert
        variant="warning"
        role="region"
        aria-labelledby="privacy-pending-decisions"
        className="grid min-w-0 gap-2.5 p-4 sm:p-5"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="grid min-w-0 gap-1">
            <AlertTitle id="privacy-pending-decisions" className="text-base">
              Closed beta uses fictional attendance records
            </AlertTitle>
            <AlertDescription className="grid gap-2 text-sm">
              <p>
                Approved testers must use fictional names, rosters, and
                attendance. John will consult an authorized university
                representative before real roster or attendance entry.
              </p>
              <ul className="grid list-disc gap-1.5 pl-5">
                <li>
                  <strong>Authorization and responsibility.</strong> Confirm who
                  can authorize the roster transfer and who will control and
                  operate the proposed pilot.
                </li>
                <li>
                  <strong>Processing basis.</strong> Final confirmation of the
                  applicable lawful basis under Sections 12 and 13 of RA 10173
                  for identifiable education attendance records.
                </li>
                <li>
                  <strong>Notice to classmates who never sign in.</strong> How
                  each participating class shares this privacy notice in its
                  existing class channel and reaches students who choose not to
                  register in Beadles++.
                </li>
                <li>
                  <strong>Access and correction.</strong> John Francis Espiritu
                  is the proposed first contact. Confirm the private contact
                  channel and the professor's role in verifying disputed marks.
                </li>
                <li>
                  <strong>Incident response.</strong> John is the proposed
                  technical contact. Confirm who receives escalations and who
                  is responsible for any required notifications.
                </li>
                <li>
                  <strong>Proposed retention.</strong> Remove live pilot
                  attendance data within 30 days of first entry. Confirm backup
                  expiry and the cleanup of temporary PDFs and fallback sheets
                  before accepting real records.
                </li>
                <li>
                  <strong>Approved PDF recipients and channels.</strong> Which
                  instructors or authorized recipients may receive exported PDF
                  sheets and which private delivery channels are approved.
                </li>
              </ul>
            </AlertDescription>
          </div>
        </div>
      </Alert>

      <Card className="min-w-0 gap-5 py-5 sm:py-6">
        <CardContent className="grid min-w-0 gap-5 text-sm leading-relaxed text-foreground">
          <section aria-labelledby="privacy-operator" className="grid gap-1.5">
            <h2
              id="privacy-operator"
              className="text-base font-semibold tracking-tight"
            >
              Operator and project status
            </h2>
            <p className="text-muted-foreground">
              John Francis Espiritu built and operates Beadles++ as an
              independent student project for classes using @adnu.edu.ph
              accounts. Beadles++ is not an official institutional information
              system of Ateneo de Naga University and claims no university
              endorsement.
            </p>
          </section>

          <section
            aria-labelledby="privacy-application"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-application"
              className="text-base font-semibold tracking-tight"
            >
              1. Application privacy for beadle beta applicants
            </h2>
            <p className="text-muted-foreground">
              When you apply for class manager access at /apply, Beadles++
              collects your verified @adnu.edu.ph email address, your full
              name, your optional note on how you heard about Beadles++, the
              privacy notice version you acknowledged, and submission and
              review timestamps.
            </p>
            <p className="text-muted-foreground">
              John Francis Espiritu reviews application records privately to
              manage beta capacity and enable approved beadle accounts. Class
              rosters, attendance marks, and student excuse details are never
              collected on the application form. Automated alerts for new
              applications contain only a generic notice and a private review
              link, without applicant names or emails in the email body.
            </p>
          </section>

          <section
            aria-labelledby="privacy-feedback"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-feedback"
              className="text-base font-semibold tracking-tight"
            >
              2. In-app feedback from students and beadles
            </h2>
            <p className="text-muted-foreground">
              When a signed-in user submits feedback at /feedback, Beadles++
              stores their verified @adnu.edu.ph email address, selected
              category, optional device or page note, feedback message, notice
              version, and timestamp privately in Supabase, and delivers the
              message to John Francis Espiritu through Resend so he can read
              and reply directly by email.
            </p>
            <p className="text-muted-foreground">
              Open and click tracking are disabled for Resend deliveries. Do
              not enter student names, real attendance records, excuse details,
              or class invite links in the feedback form.
            </p>
          </section>

          <section
            aria-labelledby="privacy-student"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-student"
              className="text-base font-semibold tracking-tight"
            >
              3. Student attendance privacy
            </h2>
            <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
              <li>
                University Google account details when a beadle or student
                signs in: @adnu.edu.ph email address, display name, and account
                identifier.
              </li>
              <li>
                Class and roster records: subject code, section, weekly
                schedule, roster name in Surname, Given name format, enrollment
                dates, and student join requests.
              </li>
              <li>
                Attendance records: meeting dates, session format, private
                beadle drafts, published Present, Absent, and Late marks, a
                boolean Excused status tag on verified absences, and
                timestamped post-publication mark correction reasons.
              </li>
              <li>
                Excuse explanations and medical or supporting documents are not
                stored in Beadles++. Those stay in private communication
                between the student, beadle, and instructor.
              </li>
              <li>
                Visible beadle contact channels and privacy notice acceptance
                timestamps.
              </li>
            </ul>
          </section>

          <section
            aria-labelledby="privacy-optional"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-optional"
              className="text-base font-semibold tracking-tight"
            >
              Purpose and optional student sign-in
            </h2>
            <p className="text-muted-foreground">
              Beadles++ processes class records only so approved beadles can
              record, review, publish, correct, and export class attendance,
              and so linked students can check their own published marks and
              contact their beadle about mistakes. Student sign-in is optional.
              Declining to register does not count as an absence, and the
              class&apos;s existing attendance process remains available.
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
              Access isolation, hosting, and PDF exports
            </h2>
            <p className="text-muted-foreground">
              Only the approved beadle of a class can view the full class list
              and unpublished drafts. Linked students can view only their own
              published marks and the beadle&apos;s visible contact channels.
              Google provides OAuth sign-in, Supabase hosts authentication and
              the database, Cloudflare serves the web application, and Resend
              delivers operator notifications and in-app feedback emails with
              tracking disabled. Personal data is never sold or used for
              advertising.
            </p>
            <p className="text-muted-foreground">
              Downloaded PDF attendance sheets are separate copies outside the
              app&apos;s access controls. Beadles must share exported PDFs only
              with their course instructor or another explicitly authorized
              recipient over an agreed private channel.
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
              Your rights and how to reach us
            </h2>
            <p className="text-muted-foreground">
              Under RA 10173, you have the right to be informed, access your
              personal data, request correction of inaccurate roster or
              attendance entries, object to or withdraw consent for optional
              processing, request erasure or blocking where applicable, and
              file a complaint with the National Privacy Commission at
              privacy.gov.ph.
            </p>
            <p className="text-muted-foreground">
              For join requests, roster spelling fixes, or attendance mark
              corrections, contact your class beadle through their listed class
              channel. For beta application removal, account deletion, or
              privacy questions about Beadles++, contact the operator, John
              Francis Espiritu, through your class beadle or agreed campus
              contact channel.
            </p>
          </section>
        </CardContent>
      </Card>

      <InfoPageFooter current="privacy" />
    </section>
  );
}

const walkthroughs = [
  ["Manager access", "Applicant", "Application submitted", "Decision available on the beta page", "Class creation requires an approved account and active manager access."],
  ["Application review", "Beta operator", "Pending review", "Approved or declined", "The applicant can see the decision on the beta page. Approved access may still be paused."],
  ["Class and roster edits", "Class beadle", "Roster → Rivera, Miya", "Save roster name → Rivera, Mia", "Edit class details or correct the existing roster entry so its attendance history stays linked."],
  ["Make-up meetings", "Class beadle", "No scheduled class today", "Custom time → 10:00–11:00", "Choose a schedule slot or enter start and end times for the make-up meeting."],
  ["Unconfirmed save or publish", "Class beadle", "Confirmation missing", "Retry the same operation", "Keep the tab open, use your fallback sheet, and reconcile the confirmed draft by enrollment."],
  ["Contact visibility", "Class beadle", "Account → Class email shared", "Linked student → Class email visible", "Choose which channels students can see when they need to ask about their own record."],
  ["Cancel a meeting", "Class beadle", "Meeting details", "Cancelled meeting", "Cancelled attendance is excluded from student totals."],
  ["Archive a class", "Class beadle", "Publish or cancel remaining drafts", "Archived → Read-only history", "Archiving closes invitations and requests while preserving published attendance."],
  ["Attendance reports", "Class beadle", "Review attendance sheet", "PDF → Instructor copy", "Share the exported file privately with the instructor or another explicitly authorized recipient."],
  ["Send feedback", "Signed-in user", "Profile → Send feedback", "Suggestion → Feedback sent", "Send app issues and suggestions to the operator. For a mark correction, contact your beadle."],
] as const;

export function GuidePage() {
  const search = useLocation({ select: (location) => location.searchStr });
  const [scene, setScene] = useState<number | null>(() =>
    new URLSearchParams(search).get("tour") === "1" ? 0 : null
  );
  const replayButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (scene === null && restoreFocus.current) {
      replayButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [scene]);
  if (scene !== null) {
    return <AttendanceTour initialScene={scene} onFinish={() => {
      restoreFocus.current = true;
      setScene(null);
    }} />;
  }
  return (
    <section
      aria-labelledby="guide-heading"
      className="mx-auto grid w-full max-w-3xl min-w-0 gap-6"
    >
      <div className="grid min-w-0 gap-2">
        <h1 id="guide-heading">Feature guide</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Practical workflows, fallback procedures, and sharing rules for
          Beadles++ beadles and students.
        </p>
      </div>

      <section aria-label="Attendance walkthroughs" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid gap-0.5">
            <h2 className="text-base font-semibold tracking-tight">
              Interactive tour
            </h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Replay the full 6-scene intro or jump straight to a specific step.
            </p>
          </div>
          <Button ref={replayButton} onClick={() => setScene(0)}>
            <span>Replay the tour</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {sceneTitles.map((title, index) => (
            <Button
              key={title}
              variant="outline"
              className="h-auto min-h-11 justify-start whitespace-normal text-left"
              onClick={() => setScene(index)}
            >
              <span className="font-semibold text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <span>{title}</span>
            </Button>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1">
            <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
              Class management
            </p>
            <h2 className="text-lg leading-snug font-semibold tracking-tight">
              For beadles
            </h2>
            <CardDescription>
              Requires approved Beadles++ beta access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  1. Apply and set up your class
                </span>
                <span className="text-muted-foreground">
                  Request access on the beadle beta page, then enter course
                  details, weekly schedule patterns, and your official class
                  list in Surname, Given name order.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  2. Share the class code or link
                </span>
                <span className="text-muted-foreground">
                  Generate a 6-character code or invite link and verify each
                  student join request before linking it to a roster row.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  3. Draft and publish meetings
                </span>
                <span className="text-muted-foreground">
                  Mark Present, Late, or Absent in a private draft. Async
                  meetings use Present and Absent only. Check the full eligible
                  roster before publishing.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  4. Log corrections and contacts
                </span>
                <span className="text-muted-foreground">
                  Changing a published mark records a short audit reason and
                  timestamp. Publish your class contact channels in Account so
                  classmates can reach you.
                </span>
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1">
            <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
              Own attendance
            </p>
            <h2 className="text-lg leading-snug font-semibold tracking-tight">
              For students
            </h2>
            <CardDescription>
              Optional access with your @adnu.edu.ph Google account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  1. Sign in with Google
                </span>
                <span className="text-muted-foreground">
                  Use your @adnu.edu.ph Google account. Choosing not to sign up
                  never counts as an absence.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  2. Request to join
                </span>
                <span className="text-muted-foreground">
                  Open your beadle&apos;s invite link or enter the 6-character
                  class code, then submit your roster name.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  3. Check your published marks
                </span>
                <span className="text-muted-foreground">
                  Once linked, review your Present, Late, and Absent totals and
                  calendar history. Classmates&apos; marks remain hidden.
                </span>
              </li>
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  4. Send excuses or report mistakes privately
                </span>
                <span className="text-muted-foreground">
                  Copy a meeting&apos;s details from your history and message
                  your beadle directly through their listed contact channel.
                </span>
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>

      <section className="grid gap-3" aria-labelledby="guide-more">
        <div className="grid gap-1">
          <h2 id="guide-more" className="text-base font-semibold tracking-tight">
            How to handle specific tasks
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Quick step-by-step references for actions outside the 6-scene intro
            tour, such as make-up meetings, roster edits, and retry recovery.
          </p>
        </div>
        <div className="grid gap-2">
          {walkthroughs.map(([title, role, start, result, description]) => (
            <details key={title} className="beadle-disclosure">
              <summary className="flex items-center justify-between gap-3 text-sm">
                <span>{title}</span>
                <Badge variant="secondary" className="font-medium">
                  {role}
                </Badge>
              </summary>
              <div className="grid gap-3 px-4 pt-3 pb-4 text-sm">
                <ol className="grid items-center gap-2 sm:grid-cols-2">
                  <li className="rounded-[var(--radius-inner)] border border-border-subtle bg-background/70 px-3 py-2 text-xs font-medium text-foreground">
                    {start}
                  </li>
                  <li className="flex items-center gap-2 rounded-[var(--radius-inner)] bg-secondary/70 px-3 py-2 text-xs font-semibold text-foreground">
                    <ArrowRight
                      aria-hidden="true"
                      className="size-3.5 shrink-0 rotate-90 text-brand-text sm:rotate-0"
                    />
                    <span>{result}</span>
                  </li>
                </ol>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {description}
                </p>
              </div>
            </details>
          ))}
        </div>
      </section>

      <Card className="min-w-0 gap-4 py-5">
        <CardHeader className="gap-1">
          <h2 className="text-base font-semibold tracking-tight">
            Operating rules for excuses, outages, PDFs, and pilot classes
          </h2>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4 text-sm text-muted-foreground">
          <div className="grid gap-1">
            <h3 className="font-semibold text-foreground">
              Observed arrival and reasonless excused absences
            </h3>
            <p className="tabular-nums">
              Arrival up to 15 minutes from the scheduled start is marked
              Present, and arrival after 15 minutes is marked Late. Beadles++
              records observed marks only and does not compute grade cuts.
            </p>
            <p>
              When a beadle verifies an excused absence, Beadles++ stores only
              the Excused tag on the Absent mark. Keep excuse letters, medical
              notes, and explanations in your existing private conversation
              with the student and instructor.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              Outage fallback and reconciliation by enrollment
            </h3>
            <p>
              Drafts reopen at the last server-confirmed save. Unsaved edits
              made while offline stay only in the open browser tab and are lost
              if that tab closes.
            </p>
            <p>
              If your connection drops, a write is refused, or Beadles++ is
              unavailable, switch immediately to your beadle-owned paper sheet
              or restricted spreadsheet fallback. If the beadle is absent or
              unavailable, the instructor substitutes on the fallback sheet. Do
              not create a duplicate meeting while a save or publish is
              unconfirmed. Once service returns, retry the same operation or
              reopen the confirmed draft and reconcile every student mark by
              enrollment row.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              PDF report sharing rule
            </h3>
            <p>
              Share downloaded PDF attendance sheets only with your course
              instructor or another explicitly authorized recipient through an
              agreed private channel. Downloaded PDFs are separate files outside
              Beadles++ permissions.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              2-meeting parallel run and 6-meeting pilot evaluation
            </h3>
            <p className="tabular-nums">
              Run your first 2 held meetings in Beadles++ alongside your
              existing attendance sheet and reconcile both lists before relying
              on the app. Continue checking accuracy, effort, and recovery
              across your first 6 held class meetings.
            </p>
          </div>
        </CardContent>
      </Card>

      <InfoPageFooter current="guide" />
    </section>
  );
}

export function AboutPage() {
  const { state } = useAuth();
  const isSignedIn = state.status === "pending-access";

  return (
    <section
      aria-labelledby="about-heading"
      className="mx-auto grid w-full max-w-2xl min-w-0 gap-6"
    >
      <div className="grid min-w-0 gap-2">
        <h1 id="about-heading">About Beadles++</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          A student-built upgrade to campus roll call for @adnu.edu.ph class
          beadles and students.
        </p>
      </div>

      <Card className="min-w-0 gap-4 py-5 sm:py-6">
        <CardContent className="grid min-w-0 gap-5 text-sm leading-relaxed text-muted-foreground">
          <div className="grid gap-1.5">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Why Beadles++
            </h2>
            <p>
              The name borrows the ++ increment operator from C to C++. Campus
              classes already rely on student beadles to check roll; Beadles++
              improves how that system handles class lists, private roll-call
              drafts, audited mark corrections, clean instructor PDFs, and each
              student&apos;s private view of their own attendance.
            </p>
          </div>

          <div className="grid gap-3 border-t border-border-subtle pt-4">
            <div className="grid gap-1.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Independent student project
              </h2>
              <p>
                Beadles++ is built and operated independently by student
                developer{" "}
                <span className="font-medium text-foreground">
                  John Francis Espiritu
                </span>
                . It is not an official university system, and it does not claim
                endorsement or institutional adoption from Ateneo de Naga
                University.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a
                  href="https://johnfrancisespiritu.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Globe aria-hidden="true" className="size-4 text-brand-text" />
                  <span>Web portfolio</span>
                  <ExternalLink aria-hidden="true" className="size-3.5 text-muted-foreground" />
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a
                  href="https://github.com/Jeyep18"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Code2 aria-hidden="true" className="size-4 text-brand-text" />
                  <span>GitHub (@Jeyep18)</span>
                  <ExternalLink aria-hidden="true" className="size-3.5 text-muted-foreground" />
                </a>
              </Button>
            </div>
          </div>

          <div className="grid gap-3 border-t border-border-subtle pt-4">
            <div className="grid gap-1.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Issues, questions, and contact
              </h2>
              <p>
                Found a bug, have a suggestion, or have questions about the
                Beadles++ closed beta?{" "}
                {isSignedIn ? (
                  <>
                    Use <strong className="font-medium text-foreground">Send feedback</strong>{" "}
                    inside the app to message John directly — your note goes
                    straight to his inbox so he can reply to your @adnu.edu.ph
                    email.
                  </>
                ) : (
                  <>
                    Signed-in users can reach John directly via{" "}
                    <strong className="font-medium text-foreground">Send feedback</strong>{" "}
                    in the account menu, or contact him anytime through his web
                    portfolio or GitHub profile above.
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                For attendance mark corrections or excuse verification, contact
                your class beadle directly through the channel listed on your
                class page.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSignedIn && (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/feedback">
                    <MessageSquare aria-hidden="true" className="size-4 text-brand-text" />
                    <span>Send feedback</span>
                  </Link>
                </Button>
              )}
              <Button asChild size="sm">
                <Link to={APPLY_PATH}>
                  <span>Apply for the beadle beta</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <InfoPageFooter current="about" />
    </section>
  );
}
