import { ActionIcon } from "@/components/ui/action-icon";
import { useActionFeedback } from "@/lib/use-action-feedback";
import { useId, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Shield,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ClassRecord, SchedulePattern } from "@/features/classes/gateway";
import { modalityLabels } from "@/features/classes/model";
import { cn } from "@/lib/utils";
import { formatMeetingDate, formatMeetingTime } from "./mark-display";
import { localToday, type AttendanceData } from "./model";
import {
  buildAttendanceReport,
  dismissPdfNotice,
  downloadAttendancePdf,
  hasDismissedPdfNotice,
  resetPdfNoticeDismissal,
} from "./report-pdf";
import { DEMO_REPORT_WATERMARK, useDemo } from "@/features/demo/demo-context";

function shortColDate(localDate: string): string {
  const parts = localDate.split("-");
  const m = Number(parts[1] ?? 1);
  const d = Number(parts[2] ?? 1);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[m - 1] ?? ""} ${d}`;
}

export function AttendanceReportDialog({
  open,
  onOpenChange,
  userId,
  cls,
  patterns,
  attendance,
  singleSessionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId?: string | undefined;
  cls: ClassRecord;
  patterns: readonly SchedulePattern[];
  attendance: AttendanceData;
  /** When set, skips date selection and opens straight to the single-meeting report preview. */
  singleSessionId?: string | undefined;
}) {
  const effectiveUserId = userId?.trim() || "default";
  const demo = useDemo();
  const noticeDismissed = () =>
    demo ? demo.pdfNotice.dismissed() : hasDismissedPdfNotice(effectiveUserId);
  const dismissCheckId = useId();
  const [downloadStarted, setDownloadStarted] = useActionFeedback();

  const publishedSessions = useMemo(
    () =>
      attendance.sessions
        .filter((s) => s.state === "published")
        .sort((a, b) =>
          `${b.local_date}T${b.scheduled_time}`.localeCompare(
            `${a.local_date}T${a.scheduled_time}`,
          ),
        ),
    [attendance.sessions],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    singleSessionId
      ? [singleSessionId]
      : publishedSessions.map((s) => s.id),
  );
  const [step, setStep] = useState<"select" | "preview" | "notice">(
    singleSessionId ? "preview" : "select",
  );
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(noticeDismissed);

  const appUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://beadle-app.pages.dev";

  const report = useMemo(
    () =>
      buildAttendanceReport({
        cls,
        patterns,
        attendance,
        selectedSessionIds: singleSessionId ? [singleSessionId] : selectedIds,
        appUrl,
        watermark: demo ? DEMO_REPORT_WATERMARK : undefined,
      }),
    [cls, patterns, attendance, singleSessionId, selectedIds, appUrl, demo],
  );

  function toggleSession(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function triggerPdfDownload() {
    const safeCode = `${cls.code}-${cls.section}`
      .replace(/[^a-zA-Z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "");
    const suffix =
      singleSessionId && report.sessions[0]
        ? report.sessions[0].local_date
        : localToday();
    downloadAttendancePdf(report, `${safeCode}-attendance-${suffix}`);
    setDownloadStarted(true);
  }

  function handleDownloadClick() {
    if (noticeDismissed()) {
      triggerPdfDownload();
      return;
    }
    setDontShowAgain(false);
    setStep("notice");
  }

  function handleOpenNotice() {
    setDontShowAgain(noticeDismissed());
    setStep("notice");
  }

  function handleConfirmNoticeAndDownload() {
    if (demo) {
      demo.pdfNotice.setDismissed(dontShowAgain);
    } else if (dontShowAgain) {
      dismissPdfNotice(effectiveUserId);
    } else {
      resetPdfNoticeDismissal(effectiveUserId);
    }
    triggerPdfDownload();
    setStep("preview");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90dvh] min-w-0 flex-col gap-3.5 overflow-hidden p-3.5 sm:gap-4 sm:p-6",
          step === "preview"
            ? "w-[min(940px,calc(100vw-1rem))] max-w-none sm:w-[min(940px,calc(100vw-1.5rem))]"
            : "w-[min(520px,calc(100vw-1rem))] max-w-none sm:w-[min(520px,calc(100vw-1.5rem))]",
        )}
      >
        <DialogHeader className="min-w-0">
          <DialogTitle className="flex min-w-0 items-center gap-2">
            <FileText aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {step === "select"
                ? "Create attendance report"
                : step === "notice"
                  ? "Sharing and temporary copies"
                  : "Attendance report preview"}
            </span>
          </DialogTitle>
          <DialogDescription>
            {step === "select"
              ? "Choose which published meetings to include in the PDF sheet."
              : step === "notice"
                ? "Review these sharing and copy rules before downloading the PDF."
                : "Check the attendance sheet before downloading the PDF."}
          </DialogDescription>
        </DialogHeader>

        {step === "select" ? (
          <div className="grid min-h-0 min-w-0 flex-1 gap-3 overflow-y-auto pr-1">
            {publishedSessions.length === 0 ? (
              <p className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/40 px-4 py-6 text-center text-sm text-muted-foreground">
                No published meetings yet. Publish a meeting before creating a
                report.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {selectedIds.length} of {publishedSessions.length} meetings
                    selected
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds(publishedSessions.map((s) => s.id))
                      }
                      className="inline-flex min-h-11 cursor-pointer items-center px-1 font-medium text-brand-text can-hover:hover:underline"
                    >
                      Select all
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="inline-flex min-h-11 cursor-pointer items-center px-1 font-medium text-muted-foreground can-hover:hover:text-foreground can-hover:hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <ul className="grid min-w-0 gap-1.5">
                  {publishedSessions.map((session) => {
                    const checked = selectedIds.includes(session.id);
                    const checkId = `report-session-${session.id}`;
                    return (
                      <li key={session.id} className="min-w-0">
                        <label
                          htmlFor={checkId}
                          className={cn(
                            "flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border px-3 py-2 transition-colors",
                            checked
                              ? "border-primary/40 bg-brand-tint/35"
                              : "border-border-subtle bg-card can-hover:hover:bg-secondary/50",
                          )}
                        >
                          <Checkbox
                            id={checkId}
                            checked={checked}
                            onCheckedChange={() => toggleSession(session.id)}
                          />
                          <div className="grid min-w-0 flex-1 gap-0.5">
                            <span className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                              {formatMeetingDate(session.local_date)}
                            </span>
                            <span className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                              {formatMeetingTime(session.scheduled_time)}
                              {session.modality
                                ? ` · ${modalityLabels[session.modality]}`
                                : ""}
                            </span>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        ) : step === "notice" ? (
          <div className="grid min-h-0 min-w-0 flex-1 gap-3.5 overflow-y-auto pr-1">
            <div className="grid gap-2.5 rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/30 p-3.5 text-sm leading-relaxed text-foreground">
              <div className="flex items-start gap-2.5">
                <Shield
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <div className="grid min-w-0 gap-2 text-xs sm:text-sm">
                  <p>
                    Exported attendance PDFs are strictly between you, as the
                    assigned class beadle, and your course professor over an
                    agreed private channel. Do not post sheets in class group
                    chats or shared folders.
                  </p>
                  <p className="text-muted-foreground">
                    Downloaded files leave Beadles++ access controls and
                    scheduled post-semester deletion. Delete temporary copies
                    from shared or borrowed devices after your professor
                    receives the report.
                  </p>
                </div>
              </div>
            </div>

            <label
              htmlFor={dismissCheckId}
              className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-card px-3.5 py-2.5 text-sm select-none"
            >
              <Checkbox
                id={dismissCheckId}
                checked={dontShowAgain}
                onCheckedChange={(checked) =>
                  setDontShowAgain(checked === true)
                }
                className="mt-0.5"
              />
              <span className="min-w-0 leading-snug text-foreground">
                I understand. Don&apos;t show this notice again for future
                downloads.
              </span>
            </label>
          </div>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <Alert
              role="status"
              className="flex min-w-0 flex-wrap items-start justify-between gap-2.5 border-primary/25 bg-brand-tint/35 px-3 py-2.5 text-xs sm:flex-nowrap sm:items-center sm:px-3.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Shield
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <AlertDescription className="min-w-0 text-xs leading-relaxed text-foreground">
                  Share this PDF exclusively between you and your course
                  professor through an agreed private channel. Downloaded files
                  are separate copies.
                </AlertDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 shrink-0 px-3 text-xs sm:h-9 sm:min-h-0"
                onClick={handleOpenNotice}
              >
                Sharing notice
              </Button>
            </Alert>

            <div className="beadle-scroll min-h-0 min-w-0 max-w-full flex-1 overflow-auto rounded-[var(--radius-inner)] border border-border bg-secondary/45 p-2.5 sm:p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground sm:hidden">
                Swipe horizontally to view all meeting columns.
              </p>
              <div className="grid min-w-[36rem] gap-4 rounded-md bg-white p-4 text-neutral-900 shadow-sm sm:min-w-0 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-3">
                  <div className="grid gap-0.5">
                    <h3 className="text-lg font-bold tracking-tight text-neutral-950">
                      {report.classTitle}
                    </h3>
                    <p className="text-xs font-medium text-neutral-600">
                      {report.classSubtitle}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Schedule: {report.scheduleSummary}
                    </p>
                  </div>
                  <div className="grid justify-items-end gap-0.5 text-right text-[11px] text-neutral-500 tabular-nums">
                    <span className="font-semibold text-neutral-800">
                      {report.sessions.length}{" "}
                      {report.sessions.length === 1 ? "meeting" : "meetings"}
                    </span>
                    <span>Generated {report.generatedAt}</span>
                    <span>
                      P {report.totals.P} · A {report.totals.A} · L{" "}
                      {report.totals.L}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-y border-neutral-300 bg-neutral-100 text-neutral-700">
                        <th className="w-8 px-2 py-2 text-left font-semibold">
                          #
                        </th>
                        <th className="min-w-40 px-2 py-2 text-left font-semibold">
                          Student name
                        </th>
                        {report.sessions.map((s) => (
                          <th
                            key={s.id}
                            className="px-2 py-2 text-center font-semibold whitespace-nowrap tabular-nums"
                          >
                            <div>{shortColDate(s.local_date)}</div>
                            {s.modality && (
                              <div className="text-[10px] font-normal text-neutral-500">
                                {modalityLabels[s.modality]}
                              </div>
                            )}
                          </th>
                        ))}
                        {report.sessions.length === 1 ? (
                          <th className="px-2 py-2 text-right font-semibold">
                            Status
                          </th>
                        ) : (
                          <>
                            <th className="w-9 px-1.5 py-2 text-center font-semibold">
                              P
                            </th>
                            <th className="w-9 px-1.5 py-2 text-center font-semibold">
                              A
                            </th>
                            <th className="w-9 px-1.5 py-2 text-center font-semibold">
                              L
                            </th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {report.students.map((student, index) => (
                        <tr
                          key={student.enrollmentId}
                          className={index % 2 === 1 ? "bg-neutral-50/70" : ""}
                        >
                          <td className="px-2 py-1.5 text-neutral-500 tabular-nums">
                            {index + 1}
                          </td>
                          <td className="px-2 py-1.5 font-medium text-neutral-900">
                            {student.name}
                          </td>
                          {report.sessions.map((s) => {
                            const mark = student.marks[s.id];
                            const isExcused = Boolean(student.excused[s.id]);
                            return (
                              <td
                                key={s.id}
                                className={cn(
                                  "px-2 py-1.5 text-center font-semibold tabular-nums",
                                  mark === "P" && "text-emerald-700",
                                  mark === "A" && "text-red-700",
                                  mark === "L" && "text-amber-700",
                                  !mark && "text-neutral-500",
                                )}
                              >
                                <span>{mark ?? "-"}</span>
                                {mark === "A" && isExcused && (
                                  <span className="ml-1 inline-block rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-semibold text-indigo-700">
                                    Exc
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          {report.sessions.length === 1 && report.sessions[0] ? (
                            <td className="px-2 py-1.5 text-right font-semibold">
                              {student.marks[report.sessions[0].id] === "P"
                                ? "Present"
                                : student.marks[report.sessions[0].id] === "A"
                                  ? student.excused[report.sessions[0].id]
                                    ? "Absent (Excused)"
                                    : "Absent"
                                  : student.marks[report.sessions[0].id] === "L"
                                    ? "Late"
                                    : "Unknown"}
                            </td>
                          ) : (
                            <>
                              <td className="px-1.5 py-1.5 text-center font-semibold text-emerald-700 tabular-nums">
                                {student.present}
                              </td>
                              <td
                                className={cn(
                                  "px-1.5 py-1.5 text-center font-semibold tabular-nums",
                                  student.absent > 0
                                    ? "text-red-700"
                                    : "text-neutral-500",
                                )}
                              >
                                {student.absent}
                              </td>
                              <td
                                className={cn(
                                  "px-1.5 py-1.5 text-center font-semibold tabular-nums",
                                  student.late > 0
                                    ? "text-amber-700"
                                    : "text-neutral-500",
                                )}
                              >
                                {student.late}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">
                  <span className="inline-flex items-center gap-1.5 font-medium text-neutral-700">
                    <CheckCircle2
                      aria-hidden="true"
                      className="size-3.5 text-indigo-600"
                    />
                    Generated with Beadles++
                  </span>
                  <a
                    href={report.appUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-600 underline"
                  >
                    <span>{report.appUrl}</span>
                    <ExternalLink aria-hidden="true" className="size-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3 sm:flex sm:flex-row sm:items-center sm:justify-between">
          {step === "notice" ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="order-2 col-span-2 w-full sm:order-1 sm:w-auto"
                onClick={() => setStep("preview")}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="order-1 col-span-2 w-full sm:order-2 sm:ml-auto sm:w-auto"
                disabled={report.sessions.length === 0}
                onClick={handleConfirmNoticeAndDownload}
              >
                <Download aria-hidden="true" className="size-4" />
                Confirm and download PDF
              </Button>
            </>
          ) : (
            <>
              {step === "preview" && !singleSessionId ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="order-2 w-full sm:order-1 sm:w-auto"
                  onClick={() => setStep("select")}
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Choose dates
                </Button>
              ) : (
                <Badge
                  variant="secondary"
                  className="order-2 h-9 justify-center self-center tabular-nums sm:order-1 sm:h-auto"
                >
                  {report.students.length}{" "}
                  {report.students.length === 1 ? "student" : "students"}
                </Badge>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="order-3 w-full sm:order-2 sm:ml-auto sm:w-auto"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>

              {step === "select" ? (
                <Button
                  type="button"
                  className="order-1 col-span-2 w-full sm:order-3 sm:w-auto"
                  disabled={selectedIds.length === 0}
                  onClick={() => setStep("preview")}
                >
                  Preview report
                </Button>
              ) : (
                <Button
                  type="button"
                  className="order-1 col-span-2 w-full sm:order-3 sm:w-auto"
                  disabled={report.sessions.length === 0}
                  aria-label="Download PDF"
                  onClick={handleDownloadClick}
                >
                  <ActionIcon icon={Download} active={downloadStarted} className="size-4" />
                  <span className="min-w-[9em]" role="status">
                    {downloadStarted ? "Download started" : "Download PDF"}
                  </span>
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
