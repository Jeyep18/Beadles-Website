import { ActionIcon } from "@/components/ui/action-icon";
import { useActionFeedback } from "@/lib/use-action-feedback";
import { useEffect, useRef, useState } from "react";
import { sceneTitles } from "./tour-scenes";
import { AttendanceTour } from "./lazy-pages";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  ExternalLink,
  Globe,
  Info,
  Mail,
  MessageSquare,
  Shield,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { APPLY_PATH } from "@/features/apply/apply-intent";
import { AF_REVIEW_DISCLAIMER } from "@/features/attendance/af-threshold";
import { useAuth } from "@/features/auth/context";
import { useLaunchStatus } from "@/features/classes/queries";
import { useDemo } from "@/features/demo/demo-context";
import {
  getPrivacyContact,
  PRE_ENTRY_CONSENT_MESSAGE,
  PRIVACY_NOTICE_VERSION,
} from "@/features/classes/model";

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

function PreEntryConsentBox() {
  const [copied, setCopied] = useActionFeedback();
  const [manualFallback, setManualFallback] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  async function handleCopy() {
    if (!navigator.clipboard?.writeText) {
      setCopied(false);
      setManualFallback(true);
      window.setTimeout(() => textareaRef.current?.select(), 0);
      return;
    }
    try {
      await navigator.clipboard.writeText(PRE_ENTRY_CONSENT_MESSAGE);
      setManualFallback(false);
      setCopied(true);
    } catch {
      setCopied(false);
      setManualFallback(true);
      window.setTimeout(() => textareaRef.current?.select(), 0);
    }
  }

  return (
    <div className="grid min-w-0 gap-2.5 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/40 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-foreground uppercase">
          Shareable pre-entry consent message
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopy()}
        >
          <ActionIcon active={copied} className={copied ? "text-present" : undefined} />
          <span>{copied ? "Copied" : "Copy message"}</span>
        </Button>
      </div>
      <textarea
        ref={textareaRef}
        readOnly
        aria-label="Shareable pre-entry consent message"
        rows={5}
        value={PRE_ENTRY_CONSENT_MESSAGE}
        onFocus={(event) => event.currentTarget.select()}
        className="w-full resize-none rounded-[var(--radius-sm)] border border-border-subtle bg-background/85 p-2.5 text-base leading-relaxed [@media(pointer:fine)]:text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {manualFallback && (
        <p role="status" className="text-xs text-muted-foreground">
          Automatic copy was blocked. Select and copy the message above manually.
        </p>
      )}
    </div>
  );
}

export function PrivacyPage() {
  const privacyContact = getPrivacyContact();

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
          This notice explains how Beadles++ collects, uses, stores, retains,
          and protects personal data under the Philippine Data Privacy Act of
          2012, Republic Act No. 10173, and National Privacy Commission
          guidance.
        </p>
      </div>

      <Card className="min-w-0 gap-5 py-5 sm:py-6">
        <CardContent className="grid min-w-0 gap-5 text-sm leading-relaxed text-foreground">
          <section aria-labelledby="privacy-operator" className="grid gap-1.5">
            <h2
              id="privacy-operator"
              className="text-base font-semibold tracking-tight"
            >
              Operator and independent status
            </h2>
            <p className="text-muted-foreground">
              John Francis Espiritu built and operates Beadles++ as an
              independent, optional attendance tool for ADNU beadles and
              students using @adnu.edu.ph accounts. Beadles++ is not an official
              information system of Ateneo de Naga University and claims no
              university endorsement.
            </p>
            <p className="text-muted-foreground">
              Beadles++ runs alongside the existing university attendance
              process. Your course professor remains the authority on attendance
              decisions and final grades.
            </p>
          </section>

          <section
            aria-labelledby="privacy-pre-entry"
            className="grid gap-2.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-pre-entry"
              className="text-base font-semibold tracking-tight"
            >
              Pre-entry classmate consent (RA 10173)
            </h2>
            <p className="text-muted-foreground">
              Education attendance records are sensitive personal information
              under RA 10173. Before creating a real class or adding classmates
              to an existing roster later, the beadle must share this privacy
              notice and obtain affirmative informed consent from each classmate
              whose name will be entered, then attest to that consent in
              Beadles++.
            </p>
            <PreEntryConsentBox />
            <p className="text-muted-foreground">
              Keep minimal outside documentation of pre-entry consent, such as
              the date you shared the notice, the class channel used, and which
              classmates gave affirmative consent, storing only the minimum
              information needed.
            </p>
            <p className="text-muted-foreground">
              A beadle&apos;s in-app attestation records the beadle&apos;s
              confirmation that pre-entry consent was collected. A signed-in
              student&apos;s notice acknowledgment serves a separate purpose: it
              records that the signed-in user received this notice before using
              the class flow.
            </p>
            <p className="text-muted-foreground">
              Student sign-in remains optional. Classmates who decline
              Beadles++, choose never to sign in, or later withdraw consent can
              use the existing university attendance process with no attendance
              penalty.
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
              1. Class management access and class slots
            </h2>
            <p className="text-muted-foreground">
              To manage classes, you sign in with your verified @adnu.edu.ph
              account and confirm the beadle responsibilities once. Beadles++
              stores your email address, the responsibilities and privacy notice
              versions you accepted, when you accepted them, your class slot
              limit, and whether your access is active or suspended. You do not
              need manual approval while self-service access is open.
            </p>
            <p className="text-muted-foreground">
              If you ask for more class slots, Beadles++ stores the number you
              asked for, your reason, the notice version, the decision, any note
              from John, and the dates. John Francis Espiritu reviews each
              request personally. You can see your own requests and their
              decisions. If John changes your limit, his reason is stored
              privately. Do not put classmates&apos; names, attendance or excuse
              details in your reason.
            </p>
            <p className="text-muted-foreground">
              When self-service access is closed, you can request beadle access
              at /apply instead. When you request beadle access at /apply,
              Beadles++ collects your verified @adnu.edu.ph email address, your
              full name, your optional referral note on how you heard about
              Beadles++, the privacy notice version you acknowledged, and
              submission and review timestamps. John Francis Espiritu reviews
              access requests manually to manage capacity and enable approved
              beadle accounts. Class rosters, attendance marks, and excuse
              details are never collected on the access request form. Automated
              alerts for new requests contain only a generic notice and a
              private review link, without applicant names or emails in the
              email body. You can check your application status at /apply. John
              may also email you directly at your @adnu.edu.ph address. When
              automated updates are enabled, Beadles++ uses Resend to send you a
              receipt or a decision (approved, paused or declined). These emails
              use your first name and university email address. Open and click
              tracking are off. Email alerts to John show only how many slot
              requests are waiting, not who sent them.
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
              2. In-app feedback (/feedback)
            </h2>
            <p className="text-muted-foreground">
              When a signed-in user submits feedback at /feedback, Beadles++
              stores their verified @adnu.edu.ph email address, selected
              category, optional 1-to-5 star rating, optional device or page
              note, feedback message, privacy notice version, and timestamp
              privately in Supabase, and delivers the message to John Francis
              Espiritu through Resend so he can read and reply directly by
              email.
            </p>
            <p className="text-muted-foreground">
              Open and click tracking are disabled for Resend deliveries. Never
              enter student names, attendance marks, excuse details, or class
              invite links in the feedback form.
            </p>
          </section>

          <section
            aria-labelledby="privacy-demo-feedback"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-demo-feedback"
              className="text-base font-semibold tracking-tight"
            >
              2a. Public demo feedback (/demo)
            </h2>
            <p className="text-muted-foreground">
              The public demo needs no sign-in. Its classes and attendance
              records are fictional and stay in your browser tab; your demo
              edits are never sent to Beadles++ and reset when you refresh or
              leave. Beadles++ saves only feedback you choose to send: an
              optional 1-to-5 rating, an optional comment of up to 500
              characters, the privacy notice version, and the time sent. It is
              not linked to any account.
            </p>
            <p className="text-muted-foreground">
              Each response counts toward the total shown on the Beadles++ home
              page; ratings and comments stay private. Responses may be
              emailed only to John Francis Espiritu through Resend, with open
              and click tracking off (up to 25 emails a day; later responses
              are stored but not emailed). To limit spam, a one-way hash of your network address
              and the date is kept for about two days; the address itself is
              not stored. The stored copy is deleted automatically after
              12 months. An emailed copy stays in John's private mailbox until
              he deletes it, and you can ask him to delete it through the
              contact route in this notice. Leave out names, email addresses, and class details.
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
              3. Class and attendance records
            </h2>
            <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
              <li>
                University Google account details when a beadle or student
                signs in: @adnu.edu.ph email address, display name, and account
                identifier.
              </li>
              <li>
                Class and roster records: subject code, section, weekly
                schedule, semester start and end months, roster names in
                Surname, Given name format, enrollment eligibility dates, and
                student join requests.
              </li>
              <li>
                Attendance records: meeting dates, session format, private
                beadle drafts, published Present, Absent, and Late marks, a
                reasonless boolean Excused status tag on verified absences, and
                timestamped post-publication mark correction reasons (retained
                until scheduled class deletion, not permanently).
              </li>
              <li>
                Excuse explanations and medical or supporting evidence are not
                stored in Beadles++. Those stay in private communication
                between the student, beadle, and course professor.
              </li>
              <li>
                Visible beadle contact channels, beadle pre-entry consent
                attestations, and privacy notice acknowledgment timestamps.
              </li>
            </ul>
          </section>

          <section
            aria-labelledby="privacy-retention"
            className="grid gap-1.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-retention"
              className="text-base font-semibold tracking-tight"
            >
              4. Retention, scheduled deletion, backups, and temporary copies
            </h2>
            <p className="text-muted-foreground tabular-nums">
              Real classes remain available through the semester and a 3-month
              post-semester recovery period, then are automatically deleted on
              the last day of the third calendar month following the semester
              end month in Asia/Manila time (for example, a semester ending in
              December 2026 is deleted on March 31, 2027).
            </p>
            <p className="text-muted-foreground">
              Scheduled deletion removes identifiable class records, including
              rosters, linking and join request data, private drafts, published
              snapshots and marks, correction reasons, and class-related logs or
              receipts that retain identifiable information, while preserving
              shared accounts and independent classes.
            </p>
            <p className="text-muted-foreground">
              GitHub runs the nightly backup and stores the encrypted copies for
              14 days. One encrypted copy a month is also kept in John&apos;s
              private storage and replaces the previous one. If the app fails,
              it sends a technical report with the error type, screen, app
              version and browser. Reports never include names, emails, class
              details, attendance or error text, and are deleted after 30 days.
            </p>
            <p className="text-muted-foreground">
              Any restore reapplies expired or deleted class tombstones before
              returning records to service. Downloaded PDF attendance sheets and
              paper or spreadsheet fallback sheets leave Beadles++ access
              controls: share exported PDFs exclusively between the assigned
              beadle and the course professor over a private channel, and delete
              temporary copies from shared or temporary devices after delivery.
            </p>
            <p className="text-muted-foreground">
              Beadle access requests are deleted 12 months after submission,
              except while that account still has active beadle access. Requests
              for more class slots, including their reasons and notes, are
              deleted 12 months after they are sent. Your class management
              status, limit and the reasons for changes John makes are kept
              until your account is deleted. In-app feedback is deleted 12
              months after it is sent. On request through the privacy contact
              below, your account details, applications, feedback and class
              links are removed; the bare sign-in record that past class history
              points to is deleted when that class history is deleted under the
              schedule above. If your class management access is suspended when
              you ask us to delete your account, we keep your sign-in record
              (account identifier, email address and Google account name) and
              the suspended status while the suspension applies, so that
              deleting an account cannot be used to undo it. Everything else is
              removed as described above.
            </p>
            <p className="text-muted-foreground">
              Existing beta practice classes remain explicitly on their
              synthetic path and are not silently converted into real classes.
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
              5. Access isolation and service providers
            </h2>
            <p className="text-muted-foreground">
              Only the beadle who manages a class can view the full class list
              and unpublished drafts. Linked students can view only their own
              published marks, their own review-only AF candidate indicator if
              they have 4 or more published absences in a class, and the
              beadle&apos;s visible contact channels. John can see each class
              manager&apos;s email address, name if they applied for access,
              status, activation date, slot limit and number of active classes.
              Google provides OAuth sign-in, Supabase hosts
              authentication and the database, Cloudflare serves the web
              application, GitHub runs the encrypted nightly backups, and Resend
              delivers operator notifications, in-app and demo feedback emails,
              and automated applicant updates when enabled. Resend tracking is
              disabled. Personal data is never sold or used for advertising.
            </p>
            <p className="text-muted-foreground">
              Data is stored with Supabase in Singapore and processed by
              Cloudflare, GitHub, and Resend outside the Philippines. Database
              row-level security limits each account to its own classes and
              records. Suspected personal data breaches are handled and reported
              as required by NPC Circular 16-03.
            </p>
          </section>

          <section
            aria-labelledby="privacy-rights"
            className="grid gap-2.5 border-t border-border-subtle pt-4"
          >
            <h2
              id="privacy-rights"
              className="text-base font-semibold tracking-tight"
            >
              6. Your rights and private privacy contact
            </h2>
            <p className="text-muted-foreground">
              Under RA 10173, you have the right to be informed, access your
              personal data, request correction of inaccurate roster or
              attendance entries, object to or withdraw consent for optional
              processing, request erasure or blocking where applicable, and
              file a complaint with the National Privacy Commission at
              privacy.gov.ph. Requests are answered within 15 days; John first
              verifies the request, for example from your @adnu.edu.ph
              address.
            </p>
            <div className="grid gap-1.5 rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/30 p-3.5 sm:p-4">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <Mail aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
                <span>Private operator privacy contact (no account needed)</span>
              </div>
              <p className="text-muted-foreground">
                Any classmate, including a classmate without a Beadles++
                account, can privately request consent withdrawal, access,
                correction, or erasure directly from John Francis Espiritu:
              </p>
              {privacyContact.value ? (
                privacyContact.isEmail ? (
                  <p>
                    <a
                      href={`mailto:${privacyContact.value}`}
                      className="inline-flex min-h-11 items-center font-semibold text-brand-text underline [overflow-wrap:anywhere]"
                    >
                      {privacyContact.value}
                    </a>
                  </p>
                ) : (
                  <p className="font-semibold text-foreground [overflow-wrap:anywhere]">
                    {privacyContact.value}
                  </p>
                )
              ) : (
                <p className="text-muted-foreground">
                  Reach John Francis Espiritu through your class beadle or the
                  contact links on{" "}
                  <Link to="/about" className="font-medium text-brand-text underline">
                    About Beadles++
                  </Link>
                  .
                </p>
              )}
            </div>
            <p className="text-muted-foreground">
              For join requests, roster spelling fixes, or routine attendance
              mark corrections, you can also contact your class beadle through
              their listed class channel.
            </p>
          </section>
        </CardContent>
      </Card>

      <InfoPageFooter current="privacy" />
    </section>
  );
}

const walkthroughs = [
  ["Beadle access", "Class beadle", "Sign in with @adnu.edu.ph", "Confirm responsibilities once", "Sign in with your verified @adnu.edu.ph account and confirm the beadle responsibilities once. Applications on the beadle access page apply while self-service is closed."],
  ["Class slots", "Class beadle", "2 active classes by default", "Archive a class or request more slots", "You can manage up to 2 active classes by default. Archive a finished class to free a slot, or request more slots up to 10. John reviews each request."],
  ["Pre-entry consent", "Class beadle", "Before adding names", "Consent collected and attested", "Share the /privacy notice and consent message first, record minimal outside proof, and keep the existing attendance process open for anyone who declines or withdraws."],
  ["AF indicator", "Class beadle & Student", "Published attendance", "Review-only AF flag at 4+ absences", AF_REVIEW_DISCLAIMER],
  ["Semester retention", "Class beadle", "Set start and end months", "Deleted 3 months after end month", "Class records stay available through a 3-month post-semester recovery period and are automatically deleted on the last day of the third calendar month following the end month (Asia/Manila)."],
  ["Class and roster edits", "Class beadle", "Roster → Rivera, Miya", "Save roster name → Rivera, Mia", "Edit class details or correct the existing roster entry so its attendance history stays linked."],
  ["Make-up meetings", "Class beadle", "No scheduled class today", "Custom time → 10:00–11:00", "Choose a schedule slot or enter start and end times for the make-up meeting."],
  ["Unconfirmed save or publish", "Class beadle", "Confirmation missing", "Retry the same operation", "Keep the tab open, use your fallback sheet, and reconcile the confirmed draft by enrollment."],
  ["Contact visibility", "Class beadle", "Account → Class email shared", "Linked student → Class email visible", "Choose which channels students can see when they need to ask about their own record."],
  ["Cancel a meeting", "Class beadle", "Meeting details", "Cancelled meeting", "Cancelled attendance is excluded from student totals."],
  ["Archive a class", "Class beadle", "Publish or cancel remaining drafts", "Archived → Read-only history", "Archiving frees a class slot and closes invitations and requests while preserving published attendance until scheduled deletion."],
  ["Attendance reports", "Class beadle", "Review attendance sheet", "PDF → Professor copy only", "Share the exported file exclusively between the assigned beadle and course professor over a private channel, and delete temporary copies after delivery."],
  ["Send feedback", "Signed-in user", "Profile → Send feedback", "Feedback sent", "Send app issues and suggestions to the operator. For a mark correction, contact your beadle."],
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
            <CardDescription className="tabular-nums">
              Sign in with your @adnu.edu.ph account and confirm responsibilities
              once. Up to 2 active classes by default.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              <li className="grid gap-0.5">
                <span className="font-semibold text-foreground tabular-nums">
                  1. Sign in, confirm responsibilities, and set up your class
                </span>
                <span className="text-muted-foreground">
                  Sign in with your verified @adnu.edu.ph account and confirm
                  the beadle responsibilities once. You start with 2 active
                  class slots. Archive a class to free a slot, or request more
                  slots up to 10; John reviews each request. Applications on the
                  beadle access page apply while self-service is closed. Before
                  creating a real class or adding names later, share the
                  /privacy notice, get each classmate&apos;s affirmative
                  consent, and enter semester months, weekly schedule patterns,
                  and Surname, Given name rows.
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
            Operating rules for consent, the AF indicator, retention, outages, and PDFs
          </h2>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4 text-sm text-muted-foreground">
          <div className="grid gap-1">
            <h3 className="font-semibold text-foreground">
              Pre-entry consent, refusals, and withdrawals
            </h3>
            <p>
              Before creating a real class or adding classmates later, share the{" "}
              <Link to="/privacy" className="font-medium text-brand-text underline">
                Privacy notice
              </Link>{" "}
              and consent message, obtain affirmative informed consent from each
              classmate whose name will be entered, and attest to it in
              Beadles++. Keep minimal outside records (date, channel, and
              affirmative responses).
            </p>
            <p>
              Student sign-in is optional. Any classmate who declines, chooses
              never to sign in, or withdraws consent uses the existing
              university attendance process with no attendance penalty.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              Observed arrival, reasonless Excused marks, and the AF indicator
            </h3>
            <p className="tabular-nums">
              Arrival up to 15 minutes from the scheduled start is marked
              Present, and arrival after 15 minutes is marked Late. When a
              beadle verifies an excused absence, Beadles++ stores only the
              reasonless Excused tag on the Absent mark. Keep excuse letters,
              medical notes, and explanations in your existing private
              conversation with the student and professor.
            </p>
            <p className="tabular-nums">
              {AF_REVIEW_DISCLAIMER} Future meetings, drafts, cancelled
              meetings, and dates outside enrollment eligibility are excluded.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              Semester retention and 3-month scheduled deletion
            </h3>
            <p className="tabular-nums">
              Real classes record semester start and end months. Identifiable
              class records stay accessible through a 3-month post-semester
              recovery window, then are automatically deleted on the last day of
              the third calendar month following the semester end month in
              Asia/Manila time (for example, December 2026 ends lead to
              deletion on March 31, 2027).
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
              Instructor-only PDF sharing and copy cleanup
            </h3>
            <p>
              Downloaded PDF attendance sheets leave Beadles++ access controls.
              Share exported PDFs exclusively between the assigned beadle and
              the course professor over an agreed private channel, and delete
              temporary copies from shared or temporary devices after delivery.
            </p>
          </div>

          <div className="grid gap-1 border-t border-border-subtle pt-3">
            <h3 className="font-semibold text-foreground">
              2-meeting parallel check with your existing sheet
            </h3>
            <p className="tabular-nums">
              Run your first 2 held meetings in Beadles++ alongside your
              existing attendance sheet and reconcile both lists before relying
              on the app. Beadles++ always runs alongside the existing
              university attendance process.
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
  const demo = useDemo();
  const launch = useLaunchStatus({ enabled: !demo });
  const activationOpen = !demo && launch.data?.activationOpen === true;
  const appHold = !demo && launch.data?.appHold === true;
  const applyLabel =
    activationOpen && !appHold
      ? "Start managing classes"
      : !activationOpen && !demo && launch.data?.applicationsOpen
        ? "Apply for early access"
        : "Beadle applications & status";

  return (
    <section
      aria-labelledby="about-heading"
      className="mx-auto grid w-full max-w-2xl min-w-0 gap-6"
    >
      <div className="grid min-w-0 gap-2">
        <h1 id="about-heading">About Beadles++</h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          An independent, optional attendance tool for ADNU beadles and students
          that runs alongside the existing university attendance process.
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
              improves how that workflow handles consent-backed class lists,
              private roll-call drafts, audited mark corrections, instructor-only
              PDFs, and each student&apos;s private view of their own attendance.
              Your course professor remains the authority on attendance
              decisions and final grades.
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
                  <span className="sr-only"> (opens in a new tab)</span>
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
                  <span className="sr-only"> (opens in a new tab)</span>
                  <ExternalLink aria-hidden="true" className="size-3.5 text-muted-foreground" />
                </a>
              </Button>
            </div>
          </div>

          <div className="grid gap-3 border-t border-border-subtle pt-4">
            <div className="grid gap-1.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Contact John
              </h2>
              <p>
                {isSignedIn ? (
                  <>
                    Use <strong className="font-medium text-foreground">Send feedback</strong>{" "}
                    to report a bug or ask a question. John can reply to your
                    @adnu.edu.ph email.
                  </>
                ) : (
                  <>
                    Sign in and choose{" "}
                    <strong className="font-medium text-foreground">Send feedback</strong>{" "}
                    in the account menu, or use the portfolio or GitHub links above.
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                For mark corrections or excuse verification, use the beadle
                contact details on your class page.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {demo ? (
                <Button variant="secondary" size="sm" onClick={demo.openFeedback}>
                  <MessageSquare aria-hidden="true" className="size-4 text-brand-text" />
                  <span>Send demo feedback</span>
                </Button>
              ) : (
                isSignedIn && (
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/feedback">
                      <MessageSquare aria-hidden="true" className="size-4 text-brand-text" />
                      <span>Send feedback</span>
                    </Link>
                  </Button>
                )
              )}
              <Button asChild size="sm">
                {demo ? (
                  // Leaves the demo router for the real application page.
                  <a href={APPLY_PATH}>
                    <span>{applyLabel}</span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </a>
                ) : (
                  <Link to={APPLY_PATH}>
                    <span>{applyLabel}</span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <InfoPageFooter current="about" />
    </section>
  );
}
