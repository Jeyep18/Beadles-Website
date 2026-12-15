import type { ClassRecord, SchedulePattern } from "@/features/classes/gateway";
import {
  formatPattern,
  formatSchoolYear,
  semesterLabels,
  type Modality,
} from "@/features/classes/model";
import {
  formatMeetingDate,
  formatMeetingTime,
} from "./mark-display";
import type { AttendanceData, Mark, Meeting } from "./model";

export {
  dismissPdfNotice,
  hasDismissedPdfNotice,
  pdfNoticeStorageKey,
  resetPdfNoticeDismissal,
} from "@/lib/pdf-notice";

export interface ReportStudentRow {
  enrollmentId: string;
  name: string;
  marks: Record<string, Mark | null>;
  excused: Record<string, boolean>;
  present: number;
  absent: number;
  late: number;
  excusedCount: number;
}

export interface AttendanceReportData {
  classTitle: string;
  classSubtitle: string;
  scheduleSummary: string;
  generatedAt: string;
  appUrl: string;
  sessions: Meeting[];
  students: ReportStudentRow[];
  totals: { P: number; A: number; L: number };
  /** Printed on every page, e.g. "Demo · synthetic records" for the public demo. */
  watermark?: string;
}

const shortModality: Record<Modality, string> = {
  f2f: "F2F",
  online_sync: "Online",
  async: "Async",
};

function shortDateHeader(localDate: string): string {
  const parts = localDate.split("-");
  const m = Number(parts[1] ?? 1);
  const d = Number(parts[2] ?? 1);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[m - 1] ?? ""} ${d}`;
}

export function buildAttendanceReport({
  cls,
  patterns,
  attendance,
  selectedSessionIds,
  appUrl,
  watermark,
}: {
  cls: ClassRecord;
  patterns: readonly SchedulePattern[];
  attendance: AttendanceData;
  selectedSessionIds: readonly string[];
  appUrl: string;
  watermark?: string | undefined;
}): AttendanceReportData {
  const idSet = new Set(selectedSessionIds);
  const sessions = attendance.sessions
    .filter((s) => s.state === "published" && idSet.has(s.id))
    .sort((a, b) =>
      `${a.local_date}T${a.scheduled_time}`.localeCompare(
        `${b.local_date}T${b.scheduled_time}`,
      ),
    );

  // Build report roster strictly from selected published sessions:
  // 1. Use historical session snapshots (chronological order so latest selected snapshot name wins).
  // 2. Explicit legacy fallback ONLY when a selected published session has zero snapshot rows:
  //    include enrollments that actually have a published record for that session.
  const enrollmentNameById = new Map<string, string>();
  for (const enr of attendance.enrollments) {
    if (enr.roster_name.trim().length > 0) {
      enrollmentNameById.set(enr.id, enr.roster_name);
    }
  }

  const nameById = new Map<string, string>();
  for (const s of sessions) {
    const sessionSnapshots = attendance.snapshots.filter(
      (snap) => snap.session_id === s.id,
    );
    if (sessionSnapshots.length > 0) {
      for (const snap of sessionSnapshots) {
        nameById.set(snap.enrollment_id, snap.roster_name);
      }
    } else {
      for (const rec of attendance.records) {
        if (rec.session_id === s.id && !nameById.has(rec.enrollment_id)) {
          nameById.set(
            rec.enrollment_id,
            enrollmentNameById.get(rec.enrollment_id) ?? "Former student",
          );
        }
      }
    }
  }

  const publishedSessionIds = new Set(sessions.map((s) => s.id));
  const recordMap = new Map<string, { mark: Mark; excused: boolean }>();
  for (const rec of attendance.records) {
    if (publishedSessionIds.has(rec.session_id)) {
      recordMap.set(`${rec.session_id}:${rec.enrollment_id}`, {
        mark: rec.mark,
        excused: Boolean(rec.excused && rec.mark === "A"),
      });
    }
  }

  const totals = { P: 0, A: 0, L: 0 };
  const students: ReportStudentRow[] = [...nameById.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "en", { sensitivity: "base" }))
    .map(([enrollmentId, name]) => {
      const marks: Record<string, Mark | null> = {};
      const excused: Record<string, boolean> = {};
      let present = 0;
      let absent = 0;
      let late = 0;
      let excusedCount = 0;
      for (const s of sessions) {
        const entry = recordMap.get(`${s.id}:${enrollmentId}`);
        const mark = entry?.mark ?? null;
        const isExcused = Boolean(entry?.excused);
        marks[s.id] = mark;
        excused[s.id] = isExcused;
        if (mark === "P") {
          present += 1;
          totals.P += 1;
        } else if (mark === "A") {
          absent += 1;
          totals.A += 1;
          if (isExcused) excusedCount += 1;
        } else if (mark === "L") {
          late += 1;
          totals.L += 1;
        }
      }
      return {
        enrollmentId,
        name,
        marks,
        excused,
        present,
        absent,
        late,
        excusedCount,
      };
    });

  const termPart = cls.semester
    ? `${semesterLabels[cls.semester]}${cls.school_year ? ` ${formatSchoolYear(cls.school_year)}` : ""}`
    : cls.term;
  const unitsPart =
    typeof cls.units === "number"
      ? `${cls.units} ${cls.units === 1 ? "unit" : "units"}`
      : null;
  const classSubtitle = [cls.code, cls.section, termPart, unitsPart]
    .filter(Boolean)
    .join(" · ");

  const scheduleSummary =
    patterns.length > 0
      ? patterns.map((p) => formatPattern(p)).join("  |  ")
      : "No fixed schedule recorded";

  const generatedAt = new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  return {
    classTitle: cls.title,
    classSubtitle,
    scheduleSummary,
    generatedAt: `${generatedAt} (Asia/Manila)`,
    appUrl,
    sessions,
    students,
    totals,
    ...(watermark ? { watermark } : {}),
  };
}

/** Encodes a string into PDF WinAnsi (Latin-1) literal syntax, preserving Ñ/ñ and escaping parens. */
function pdfStr(input: string, keepMiddleDot = false): string {
  const normalized = input
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("·", keepMiddleDot ? "·" : " - ")
    .replaceAll("’", "'")
    .replaceAll("“", '"')
    .replaceAll("”", '"');
  let out = "(";
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 0x28 || code === 0x29 || code === 0x5c) {
      out += `\\${normalized[i]}`;
    } else if (code >= 0x20 && code <= 0x7e) {
      out += normalized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      // Outside Latin-1: keep the base letter (for example Ā -> A) rather than "?".
      const base = normalized[i]!.normalize("NFD").charCodeAt(0);
      out += base >= 0x20 && base <= 0x7e ? String.fromCharCode(base) : "?";
    }
  }
  return `${out})`;
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}.`;
}

function splitAtWord(text: string, capacity: number): [string, string] {
  if (text.length <= capacity) return [text, ""];
  const cut = text.lastIndexOf(" ", capacity);
  const at = cut > capacity / 3 ? cut : capacity;
  return [text.slice(0, at).trimEnd(), text.slice(at).trimStart()];
}

/**
 * Fits a roster name into its cell without cutting it: one line at the normal
 * size, otherwise two smaller lines. Only names longer than two lines at the
 * smallest size are shortened.
 */
export function fitNameCell(
  name: string,
  maxChars: number,
): { size: number; lines: string[] } {
  if (name.length <= maxChars) return { size: 8.5, lines: [name] };
  for (const size of [7, 6]) {
    const capacity = Math.floor((maxChars * 8.5) / size);
    const [first, rest] = splitAtWord(name, capacity);
    if (rest.length <= capacity) return { size, lines: [first, rest] };
  }
  const capacity = Math.floor((maxChars * 8.5) / 6);
  const [first, rest] = splitAtWord(name, capacity);
  return { size: 6, lines: [first, truncateText(rest, capacity)] };
}

/**
 * Generates a clean, multi-page PDF 1.4 binary Blob (no external dependencies)
 * formatted as a professor-ready attendance sheet.
 */
export function generateAttendancePdfBlob(report: AttendanceReportData): Blob {
  const isSingle = report.sessions.length <= 1;
  const pageW = isSingle ? 612 : 792;
  const pageH = isSingle ? 792 : 612;
  const marginX = 36;
  const marginTop = 36;
  const marginBottom = 42;
  const contentW = pageW - marginX * 2;

  const numColW = 24;
  const totalsW = isSingle ? 80 : 78; // P / A / L (or Status on single)
  const nameColW = isSingle ? contentW - numColW - totalsW - 110 : 168;
  const dateAreaW = contentW - numColW - nameColW - totalsW;
  const maxDatesPerPage = isSingle ? 1 : Math.max(1, Math.floor(dateAreaW / 44));

  // Chunk sessions horizontally if there are many dates
  const sessionChunks: Meeting[][] = [];
  if (report.sessions.length === 0) {
    sessionChunks.push([]);
  } else {
    for (let i = 0; i < report.sessions.length; i += maxDatesPerPage) {
      sessionChunks.push(report.sessions.slice(i, i + maxDatesPerPage));
    }
  }

  const rowH = 19;
  const headerBlockH = 92;
  const tableHeaderH = 26;
  const usableRowsPerPage = Math.max(
    1,
    Math.floor((pageH - marginTop - marginBottom - headerBlockH - tableHeaderH - 18) / rowH),
  );

  const pageStreams: string[] = [];

  for (const chunk of sessionChunks) {
    const colW = chunk.length > 0 ? dateAreaW / chunk.length : dateAreaW;
    const totalStudentPages = Math.max(
      1,
      Math.ceil(report.students.length / usableRowsPerPage),
    );

    for (let sp = 0; sp < totalStudentPages; sp++) {
      const slice = report.students.slice(
        sp * usableRowsPerPage,
        (sp + 1) * usableRowsPerPage,
      );
      const cmds: string[] = [];

      // Header band
      let y = pageH - marginTop;
      cmds.push("0.12 0.14 0.18 rg");
      cmds.push(`BT /F2 15 Tf ${marginX} ${y - 14} Td ${pdfStr(report.classTitle)} Tj ET`);
      cmds.push("0.35 0.39 0.45 rg");
      cmds.push(`BT /F1 9 Tf ${marginX} ${y - 29} Td ${pdfStr(report.classSubtitle)} Tj ET`);
      cmds.push(`BT /F1 8.5 Tf ${marginX} ${y - 42} Td ${pdfStr(`Schedule: ${report.scheduleSummary}`)} Tj ET`);

      const scopeLabel =
        report.sessions.length === 1 && report.sessions[0]
          ? `Meeting: ${formatMeetingDate(report.sessions[0].local_date)} · ${formatMeetingTime(report.sessions[0].scheduled_time)} · ${report.sessions[0].modality ? shortModality[report.sessions[0].modality] : "Class"}`
          : `Meetings included: ${report.sessions.length} published`;
      cmds.push(`BT /F2 8.5 Tf ${marginX} ${y - 56} Td ${pdfStr(scopeLabel)} Tj ET`);

      if (report.watermark) {
        // Demo copies also print the meeting revision so corrections are visible.
        const mark =
          report.sessions.length === 1 && report.sessions[0]
            ? `${report.watermark} · Revision ${report.sessions[0].revision}`
            : report.watermark;
        const markX = Math.max(marginX, pageW - marginX - mark.length * 4.9);
        cmds.push("0.72 0.18 0.16 rg");
        cmds.push(`BT /F2 9 Tf ${markX} ${y - 14} Td ${pdfStr(mark, true)} Tj ET`);
        cmds.push("0.35 0.39 0.45 rg");
      }

      const summaryLine = `Generated: ${report.generatedAt}   |   Totals: P ${report.totals.P}   A ${report.totals.A}   L ${report.totals.L}`;
      cmds.push(`BT /F1 8 Tf ${marginX} ${y - 70} Td ${pdfStr(summaryLine)} Tj ET`);

      // Subtle divider
      y -= headerBlockH - 10;
      cmds.push("0.82 0.85 0.90 RG 0.6 w");
      cmds.push(`${marginX} ${y} m ${marginX + contentW} ${y} l S`);
      y -= 10;

      // Table Header background
      cmds.push("0.94 0.95 0.97 rg");
      cmds.push(`${marginX} ${y - tableHeaderH} ${contentW} ${tableHeaderH} re f`);
      cmds.push("0.78 0.81 0.86 RG 0.5 w");
      cmds.push(`${marginX} ${y - tableHeaderH} ${contentW} ${tableHeaderH} re S`);

      cmds.push("0.12 0.14 0.18 rg");
      cmds.push(`BT /F2 8 Tf ${marginX + 6} ${y - 16} Td (#) Tj ET`);
      cmds.push(`BT /F2 8 Tf ${marginX + numColW + 6} ${y - 16} Td (Student Name) Tj ET`);

      let cx = marginX + numColW + nameColW;
      for (const s of chunk) {
        cmds.push("0.82 0.85 0.90 RG 0.5 w");
        cmds.push(`${cx} ${y} m ${cx} ${y - tableHeaderH} l S`);
        cmds.push("0.12 0.14 0.18 rg");
        cmds.push(
          `BT /F2 7.5 Tf ${cx + 4} ${y - 11} Td ${pdfStr(shortDateHeader(s.local_date))} Tj ET`,
        );
        const modText = s.modality ? shortModality[s.modality] : "Class";
        cmds.push("0.42 0.46 0.52 rg");
        cmds.push(
          `BT /F1 6.8 Tf ${cx + 4} ${y - 21} Td ${pdfStr(modText)} Tj ET`,
        );
        cx += colW;
      }

      const totalsX = marginX + numColW + nameColW + dateAreaW;
      cmds.push("0.82 0.85 0.90 RG 0.5 w");
      cmds.push(`${totalsX} ${y} m ${totalsX} ${y - tableHeaderH} l S`);
      cmds.push("0.12 0.14 0.18 rg");
      if (isSingle) {
        cmds.push(`BT /F2 8 Tf ${totalsX + 8} ${y - 16} Td (Status) Tj ET`);
      } else {
        cmds.push(`BT /F2 8 Tf ${totalsX + 8} ${y - 16} Td (P) Tj ET`);
        cmds.push(`BT /F2 8 Tf ${totalsX + 34} ${y - 16} Td (A) Tj ET`);
        cmds.push(`BT /F2 8 Tf ${totalsX + 58} ${y - 16} Td (L) Tj ET`);
      }

      y -= tableHeaderH;

      // Student rows
      slice.forEach((student, idx) => {
        const globalIdx = sp * usableRowsPerPage + idx + 1;
        if (idx % 2 === 1) {
          cmds.push("0.98 0.985 0.992 rg");
          cmds.push(`${marginX} ${y - rowH} ${contentW} ${rowH} re f`);
        }
        cmds.push("0.86 0.88 0.92 RG 0.4 w");
        cmds.push(`${marginX} ${y - rowH} ${contentW} ${rowH} re S`);

        const textY = y - 13;
        cmds.push("0.42 0.46 0.52 rg");
        cmds.push(`BT /F1 8 Tf ${marginX + 6} ${textY} Td (${globalIdx}) Tj ET`);
        cmds.push("0.10 0.12 0.16 rg");
        const nameCell = fitNameCell(student.name, isSingle ? 46 : 28);
        if (nameCell.lines.length === 1) {
          cmds.push(
            `BT /F1 8.5 Tf ${marginX + numColW + 6} ${textY} Td ${pdfStr(nameCell.lines[0]!)} Tj ET`,
          );
        } else {
          nameCell.lines.forEach((line, lineIdx) => {
            cmds.push(
              `BT /F1 ${nameCell.size} Tf ${marginX + numColW + 6} ${y - 8 - lineIdx * (nameCell.size + 0.5)} Td ${pdfStr(line)} Tj ET`,
            );
          });
        }

        let rx = marginX + numColW + nameColW;
        for (const s of chunk) {
          const mark = student.marks[s.id] ?? null;
          const isExcused = Boolean(student.excused[s.id]);
          cmds.push("0.88 0.90 0.93 RG 0.4 w");
          cmds.push(`${rx} ${y} m ${rx} ${y - rowH} l S`);
          if (mark === "P") cmds.push("0.09 0.48 0.25 rg");
          else if (mark === "A") cmds.push("0.72 0.16 0.16 rg");
          else if (mark === "L") cmds.push("0.68 0.43 0.04 rg");
          else cmds.push("0.55 0.58 0.64 rg");
          const cellText = mark === "A" && isExcused ? "A*" : (mark ?? "-");
          cmds.push(`BT /F2 8.5 Tf ${rx + 10} ${textY} Td ${pdfStr(cellText)} Tj ET`);
          rx += colW;
        }

        cmds.push("0.86 0.88 0.92 RG 0.4 w");
        cmds.push(`${totalsX} ${y} m ${totalsX} ${y - rowH} l S`);
        if (isSingle && chunk[0]) {
          const m = student.marks[chunk[0].id] ?? null;
          const isExcused = Boolean(student.excused[chunk[0].id]);
          const full =
            m === "P"
              ? "Present"
              : m === "A"
                ? isExcused
                  ? "Absent (Exc.)"
                  : "Absent"
                : m === "L"
                  ? "Late"
                  : "Unknown";
          if (m === "P") cmds.push("0.09 0.48 0.25 rg");
          else if (m === "A") cmds.push("0.72 0.16 0.16 rg");
          else if (m === "L") cmds.push("0.68 0.43 0.04 rg");
          else cmds.push("0.50 0.54 0.60 rg");
          cmds.push(`BT /F2 8.5 Tf ${totalsX + 8} ${textY} Td ${pdfStr(full)} Tj ET`);
        } else {
          cmds.push("0.09 0.48 0.25 rg");
          cmds.push(`BT /F2 8.5 Tf ${totalsX + 8} ${textY} Td (${student.present}) Tj ET`);
          cmds.push(student.absent > 0 ? "0.72 0.16 0.16 rg" : "0.45 0.49 0.55 rg");
          cmds.push(`BT /F2 8.5 Tf ${totalsX + 34} ${textY} Td (${student.absent}) Tj ET`);
          cmds.push(student.late > 0 ? "0.68 0.43 0.04 rg" : "0.45 0.49 0.55 rg");
          cmds.push(`BT /F2 8.5 Tf ${totalsX + 58} ${textY} Td (${student.late}) Tj ET`);
        }

        y -= rowH;
      });

      pageStreams.push(cmds.join("\n"));
    }
  }

  // Stamp verification footer + page numbers onto every page
  const totalPages = pageStreams.length;
  const finalizedStreams = pageStreams.map((stream, index) => {
    const footerY = 20;
    const footer = [
      "0.84 0.86 0.90 RG 0.5 w",
      `${marginX} ${footerY + 12} m ${marginX + contentW} ${footerY + 12} l S`,
      "0.35 0.39 0.45 rg",
      `BT /F1 7.5 Tf ${marginX} ${footerY} Td ${pdfStr(`For course professor use only · Generated with Beadles++ (${report.appUrl})`)} Tj ET`,
      `BT /F1 7.5 Tf ${pageW - marginX - 54} ${footerY} Td ${pdfStr(`Page ${index + 1} of ${totalPages}`)} Tj ET`,
    ].join("\n");
    return `${stream}\n${footer}`;
  });

  // Assemble PDF 1.4 objects
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica (WinAnsi), Obj 4: Helvetica-Bold (WinAnsi)
  // Then for each page i: Content obj (5 + i*2), Page obj (6 + i*2)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // placeholder for Pages obj 2
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
  );

  finalizedStreams.forEach((stream, i) => {
    const contentId = 5 + i * 2;
    const pageId = 6 + i * 2;
    pageObjIds.push(pageId);
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
  });

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadAttendancePdf(
  report: AttendanceReportData,
  filenameSlug: string,
) {
  const blob = generateAttendancePdfBlob(report);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filenameSlug}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
