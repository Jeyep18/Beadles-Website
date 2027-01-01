import { useCallback, useEffect, useReducer, useRef, useState, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Info,
  RefreshCw,
  Search,
  Undo2,
  WifiOff,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { modalityAllowsLate } from "@/features/classes/model";
import type { AttendanceGateway } from "./gateway";
import { useAttendanceCommand } from "./use-command";
import { draftReducer, initialDraft } from "./reducer";
import { AttendanceTotals, MarkBadge } from "./mark-display";
import {
  localClock,
  localTime,
  markLabels as labels,
  totals,
  type AttendanceData,
  type Draft,
  type Mark,
  type Meeting,
} from "./model";

/**
 * True once the element has scrolled up behind the sticky app header. Without
 * IntersectionObserver (old browsers, jsdom) it stays false and the full card
 * is the only toolbar.
 */
function useScrolledPast(ref: RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const headerHeight =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-header-h")) ||
      56;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const top = entry.rootBounds?.top ?? headerHeight;
        setPast(!entry.isIntersecting && entry.boundingClientRect.bottom <= top);
      },
      { rootMargin: `-${Math.round(headerHeight)}px 0px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return past;
}

export function AttendanceEditor({
  gateway,
  userId,
  meeting,
  draft,
  rosterRevision,
  onClose,
  onPublished,
}: {
  gateway: AttendanceGateway;
  userId: string;
  meeting: Meeting;
  draft: Draft;
  rosterRevision: number;
  onClose?: () => void;
  onPublished?: () => void;
}) {
  const [state, dispatch] = useReducer(draftReducer, draft, initialDraft);
  const command = useAttendanceCommand(gateway);
  const pending = command.pending;
  const cache = useQueryClient();
  const toolbarRef = useRef<HTMLElement>(null);
  const toolbarHidden = useScrolledPast(toolbarRef);
  const [search, setSearch] = useState("");
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [gate, setGate] = useState<
    "ready" | "checking" | "conflict" | "connection"
  >("checking");
  const [published, setPublished] = useState(false);
  const [comparison, setComparison] = useState<Draft | null>(null);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const alive = useRef(true);
  const verification = useRef(0);
  const dirty = state.edit !== state.savedEdit;
  const frozen =
    command.busy || command.uncertain || gate !== "ready" || published;
  const verify = useCallback(
    async (confirmed?: Draft) => {
      const check = ++verification.current;
      setGate("checking");
      try {
        let data: AttendanceData;
        let confirmedBeforeLoad: Draft;
        do {
          confirmedBeforeLoad = latest.current.confirmed;
          data = await gateway.load(meeting.class_id);
          if (!alive.current || check !== verification.current) return;
        } while (!confirmed && latest.current.confirmed !== confirmedBeforeLoad);
        const server = data.drafts.find((d) => d.session_id === meeting.id);
        const session = data.sessions.find((s) => s.id === meeting.id);
        const current = confirmed ?? latest.current.confirmed;
        // A pending lost response must be resolved by its receipt before comparing.
        if (pending.current) {
          setGate("ready");
          return;
        }
        setGate(
          !server ||
            !session ||
            session.state !== "draft" ||
            session.revision !== current.base_revision ||
            server.revision !== current.revision ||
            server.retired_at ||
            server.roster_revision !== data.rosterRevision
            ? "conflict"
            : "ready",
        );
      } catch {
        if (alive.current && check === verification.current)
          setGate("connection");
      }
    },
    [gateway, meeting.class_id, meeting.id, pending],
  );
  useEffect(() => {
    alive.current = true;
    const initialCheck = window.setTimeout(() => void verify(), 0);
    const focus = () => {
      void verify();
    };
    const offline = () => {
      ++verification.current;
      setGate("connection");
    };
    window.addEventListener("online", focus);
    window.addEventListener("focus", focus);
    window.addEventListener("offline", offline);
    return () => {
      alive.current = false;
      verification.current = -1;
      window.clearTimeout(initialCheck);
      window.removeEventListener("online", focus);
      window.removeEventListener("focus", focus);
      window.removeEventListener("offline", offline);
    };
  }, [verify]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty || command.uncertain || command.busy) event.preventDefault();
    };
    const navigate = (event: Event) => {
      if (
        (dirty || command.uncertain || command.busy) &&
        !window.confirm(
          "Leave this attendance page? Unsaved or unconfirmed changes may be lost.",
        )
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("beadle-attendance-navigation", navigate);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("beadle-attendance-navigation", navigate);
    };
  }, [dirty, command.uncertain, command.busy]);

  async function saveOrPublish(action: "save_draft" | "publish") {
    const submitted = latest.current;
    const input = {
      class_id: meeting.class_id,
      session_id: meeting.id,
      revision: submitted.confirmed.base_revision,
      draft_revision: submitted.confirmed.revision,
      roster_revision: submitted.confirmed.roster_revision,
      marks: submitted.marks,
      ...(action === "publish" ? { roster_checked: checked } : {}),
    };
    const result = await command.run(action, input);
    if (result) {
      if (result.draft) {
        dispatch({
          type: "confirmed",
          draft: result.draft,
          edit: submitted.edit,
        });
      }
      if (action === "publish" || result.session?.state === "published") {
        setReview(false);
        setChecked(false);
        setPublished(true);
        onPublished?.();
      }
      void cache.invalidateQueries({
        queryKey: ["attendance", userId, meeting.class_id],
      });
    }
  }
  useEffect(() => {
    if (!dirty || frozen || !command.online || command.error || review) return;
    const timer = window.setTimeout(() => {
      void saveOrPublish("save_draft");
    }, 2000);
    return () => window.clearTimeout(timer);
  });

  async function retry() {
    const attempt = command.pending.current;
    if (!attempt) {
      void verify();
      return;
    }
    const edit = latest.current.edit;
    const result = await command.run(attempt.action, attempt.input);
    if (result) {
      if (result.draft) {
        if (attempt.action === "reconcile_draft") {
          dispatch({ type: "restore", draft: result.draft });
          setReview(false);
          setChecked(false);
        } else dispatch({ type: "confirmed", draft: result.draft, edit });
      }
      if (
        attempt.action === "publish" ||
        result.session?.state === "published"
      ) {
        setReview(false);
        setChecked(false);
        setPublished(true);
        onPublished?.();
      } else if (result.draft) {
        await verify(result.draft);
      }
      void cache.invalidateQueries({
        queryKey: ["attendance", userId, meeting.class_id],
      });
    }
  }
  async function restore(reconcile: boolean) {
    const data = await gateway.load(meeting.class_id).catch(() => null);
    if (!data || !alive.current) {
      setGate("connection");
      return;
    }
    let server = data.drafts.find((d) => d.session_id === meeting.id);
    const session = data.sessions.find((s) => s.id === meeting.id);
    if (!server || session?.state !== "draft" || server.retired_at) {
      setGate("conflict");
      void cache.invalidateQueries({
        queryKey: ["attendance", userId, meeting.class_id],
      });
      return;
    }
    if (reconcile) {
      const result = await command.run("reconcile_draft", {
        class_id: meeting.class_id,
        session_id: meeting.id,
        revision: session.revision,
        draft_revision: server.revision,
      });
      if (!result?.draft) return;
      server = result.draft;
    }
    dispatch({ type: "restore", draft: server });
    command.clearError();
    setReview(false);
    setChecked(false);
    setGate(
      server.roster_revision === data.rosterRevision ? "ready" : "conflict",
    );
    void cache.invalidateQueries({
      queryKey: ["attendance", userId, meeting.class_id],
    });
  }
  const conflict =
    !published &&
    (meeting.state !== "draft" ||
      gate === "conflict" ||
      command.error?.kind === "conflict" ||
      rosterRevision > state.confirmed.roster_revision ||
      (draft.revision > state.confirmed.revision &&
        !command.busy &&
        !command.uncertain));
  const allowLate = modalityAllowsLate(meeting.modality);
  const counts = totals(state.marks);
  const serverRosterIds = new Set(comparison?.roster.map((row) => row.id));
  const status = published
    ? "Published"
    : command.busy
      ? review
        ? "Publishing"
        : "Saving"
      : conflict
        ? "Conflict"
        : !command.online || gate === "connection" || command.uncertain
          ? "Connection error. Changes are not confirmed."
          : command.error
            ? command.error.message
            : gate === "checking"
              ? "Checking server revisions"
              : dirty
                ? "Unsaved changes"
                : (
                    <>
                      Draft saved at{" "}
                      <span className="inline-block max-w-full tabular-nums">
                        {localClock(state.confirmed.saved_at)} (Manila time)
                      </span>
                    </>
                  );
  const canEdit =
    !command.busy &&
    !command.uncertain &&
    !conflict &&
    !published &&
    gate !== "checking";
  const canPublish =
    canEdit && checked && command.online && gate === "ready";
  const rejected = command.error?.kind === "rejected";
  const filteredRoster = state.confirmed.roster.filter((row) =>
    row.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const statusDotClass = published
    ? "bg-present"
    : command.busy
      ? "bg-primary motion-safe:animate-pulse"
      : conflict || Boolean(command.error)
        ? "bg-absent"
        : !command.online ||
            gate === "connection" ||
            command.uncertain ||
            gate === "checking" ||
            dirty
          ? "bg-late"
          : "bg-present";

  function toggleStudentMark(studentId: string, target: "A" | "L") {
    if (!canEdit) return;
    const current = state.marks[studentId] ?? "P";
    const next: Mark = current === target ? "P" : target;
    setChecked(false);
    dispatch({ type: "mark", ids: [studentId], mark: next });
  }

  return (
    <section
      className="flex min-w-0 flex-col gap-3.5"
      aria-label="Attendance editor"
    >
      {/* Compact pill that docks under the navbar once the full card scrolls away. */}
      <div className="sticky top-[calc(var(--app-header-h,3.5rem)+0.375rem)] z-20 -mb-3.5 h-0">
        {toolbarHidden && (
          <div className="attendance-pill app-header-pill flex min-h-14 items-center gap-2 rounded-full py-1.5 pr-1.5 pl-4">
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", statusDotClass)}
            />
            <span
              aria-hidden="true"
              className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground"
            >
              {status}
            </span>
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums"
            >
              <span data-mark="P" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                P {counts.P}
              </span>
              <span data-mark="A" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                A {counts.A}
              </span>
              {allowLate && (
                <span data-mark="L" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                  L {counts.L}
                </span>
              )}
            </span>
            {state.undo.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Undo"
                title="Undo"
                className="size-11 shrink-0 rounded-full"
                disabled={!canEdit}
                onClick={() => {
                  setChecked(false);
                  dispatch({ type: "undo" });
                }}
              >
                <Undo2 aria-hidden="true" className="size-4" />
              </Button>
            ) : (
              <span aria-hidden="true" className="w-1" />
            )}
          </div>
        )}
      </div>
      <header
        ref={toolbarRef}
        className="attendance-toolbar grid gap-2 rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-3 shadow-raised sm:px-5 sm:py-3.5"
      >
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-2">
          <div className="grid min-w-0 gap-0.5">
            <h2
              id="attendance-editor"
              tabIndex={-1}
              className="text-base font-semibold tracking-tight sm:text-lg"
            >
              Mark attendance
            </h2>
            <div className="flex min-w-0 items-start gap-1.5">
              <span
                aria-hidden="true"
                className={cn("mt-1 size-2 shrink-0 rounded-full", statusDotClass)}
              />
              <p
                className="min-w-0 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere] max-[360px]:min-h-[2lh]"
                role="status"
              >
                {status}
              </p>
            </div>
          </div>
          {state.undo.length > 0 && !toolbarHidden && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Undo"
              title="Undo"
              className="size-11 shrink-0"
              disabled={!canEdit}
              onClick={() => {
                setChecked(false);
                dispatch({ type: "undo" });
              }}
            >
              <Undo2 aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>

        <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums sm:text-xs">
          <span
            data-mark="P"
            className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
          >
            Present {counts.P}
          </span>
          <span
            data-mark="A"
            className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
          >
            Absent {counts.A}
          </span>
          {allowLate && (
            <span
              data-mark="L"
              className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
            >
              Late {counts.L}
            </span>
          )}
          <span className="ml-auto text-xs font-medium text-muted-foreground">
            {state.confirmed.roster.length} eligible
          </span>
        </p>
      </header>
      {!command.online && !command.uncertain && (
        <Alert
          role="status"
          variant="warning"
          className="grid min-w-0 gap-2 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <AlertTitle className="mb-0 text-sm font-semibold">
                Offline. Disconnected edits stay only in this open tab
              </AlertTitle>
              <AlertDescription className="grid gap-1 text-xs leading-relaxed">
                <p>
                  Last confirmed server save: revision {state.confirmed.revision}{" "}
                  at {localTime(state.confirmed.saved_at)} (Manila time).
                  Disconnected edits remain only in this open tab and may be
                  lost if closed.
                </p>
                <p>
                  Switch to your approved paper or restricted spreadsheet
                  fallback sheet now if offline continues, then reconcile marks
                  by enrollment once reconnected.
                </p>
              </AlertDescription>
            </div>
          </div>
        </Alert>
      )}
      {command.online &&
        gate === "connection" &&
        !command.uncertain &&
        (!command.error || rejected) && (
          <Alert
            role="status"
            variant="warning"
            className="grid min-w-0 gap-2.5 shadow-raised"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <div className="grid min-w-0 gap-1">
                <AlertTitle className="mb-0 text-sm font-semibold">
                  Server check unavailable
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  Beadles++ could not reach the server to verify the latest
                  meeting revision. Retry below, or use your approved paper or
                  spreadsheet fallback sheet (with the instructor substituting if
                  the beadle is unavailable) and reconcile by enrollment later.
                </AlertDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={!command.online || command.busy}
              onClick={() => void retry()}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry connection / same operation
            </Button>
          </Alert>
        )}
      {command.uncertain && (
        <Alert
          role="alert"
          variant="destructive"
          className="grid min-w-0 gap-3 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <AlertTitle className="mb-0 text-sm font-semibold">
                Unconfirmed {review ? "publication" : "save"}
              </AlertTitle>
              <AlertDescription className="grid gap-1 text-xs leading-relaxed">
                {command.error && (
                  <p className="font-medium [overflow-wrap:anywhere]">
                    {command.error.message}
                  </p>
                )}
                <p className="tabular-nums">
                  Last confirmed server save: revision {state.confirmed.revision}{" "}
                  at {localTime(state.confirmed.saved_at)} (Manila time).
                </p>
                <p>
                  Retry the same operation below to keep the original operation
                  ID and payload. Do not create a duplicate meeting. If service
                  stays unavailable, record on your paper or spreadsheet
                  fallback sheet and reconcile by enrollment once recovered.
                </p>
              </AlertDescription>
            </div>
          </div>
          <Button
            type="button"
            className="self-start"
            disabled={!command.online || command.busy}
            onClick={() => void retry()}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Retry connection / same operation
          </Button>
        </Alert>
      )}
      {command.error && !command.uncertain && (
        <Alert
          role="alert"
          variant="destructive"
          className="grid min-w-0 gap-2 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                {command.error.message}
              </span>
              {rejected && (
                <p className="text-xs leading-relaxed opacity-95">
                  Pause writes in Beadles++ and switch to your approved paper or
                  restricted spreadsheet fallback sheet. If the beadle is
                  unavailable, the instructor substitutes on the fallback sheet.
                  Reconcile marks by enrollment after recovery.
                </p>
              )}
            </div>
          </div>
          {rejected && dirty && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto sm:justify-self-start"
              disabled={!canEdit || gate !== "ready" || !command.online}
              onClick={() => void saveOrPublish("save_draft")}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Save draft again
            </Button>
          )}
        </Alert>
      )}
      {conflict && (
        <section
          aria-label="Resolve attendance conflict"
          className="grid gap-3.5 rounded-[var(--radius-outer)] border border-absent/30 bg-surface-raised p-4 shadow-raised sm:p-5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-absent"
            />
            <p className="text-sm leading-relaxed">
              Your draft is kept below for comparison. Review it against the
              latest server copy before discarding. Added members start Present in
              the reconciled private draft and must be checked.
            </p>
          </div>
          {comparison && (
            <div
              aria-label="Server draft comparison"
              className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-card p-3 sm:p-4"
            >
              <p className="text-xs font-medium text-muted-foreground tabular-nums">
                Server draft revision {comparison.revision}, saved{" "}
                {localTime(comparison.saved_at)} (Manila time).{" "}
                {comparison.retired_at ? "Retired." : ""}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                      <th scope="col" className="py-2 pr-3">
                        Student
                      </th>
                      <th scope="col" className="px-2 py-2">
                        This page
                      </th>
                      <th scope="col" className="py-2 pl-2">
                        Server
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {comparison.roster.map((row) => {
                      const pageMark = state.marks[row.id];
                      const serverMark = comparison.marks[row.id];
                      return (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-3 font-medium break-words">
                            <span aria-hidden="true">{row.name}</span>
                            <span className="sr-only">
                              {`${row.name}: this page ${pageMark ?? "Not in page roster"}, server ${serverMark ?? "Unknown"}`}
                            </span>
                          </td>
                          <td className="px-2 py-2.5" aria-hidden="true">
                            {pageMark ? (
                              <MarkBadge mark={pageMark} />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Not in page roster
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2" aria-hidden="true">
                            <MarkBadge mark={serverMark ?? "Unknown"} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {state.confirmed.roster
                .filter((row) => !serverRosterIds.has(row.id))
                .map((row) => (
                  <p key={row.id} className="min-w-0 text-sm font-medium text-absent [overflow-wrap:anywhere]">
                    {row.name}: removed from server draft roster
                  </p>
                ))}
            </div>
          )}
          {meeting.state !== "draft" ? (
            <div className="grid gap-2">
              {onClose && (
                <Button className="w-full sm:w-auto sm:justify-self-end" onClick={onClose}>
                  Close retired draft and view committed meeting
                </Button>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  disabled={!command.online || command.busy}
                  onClick={async () => {
                    try {
                      const data = await gateway.load(meeting.class_id);
                      if (alive.current)
                        setComparison(
                          data.drafts.find((d) => d.session_id === meeting.id) ??
                            null,
                        );
                    } catch {
                      setGate("connection");
                    }
                  }}
                >
                  Compare latest server draft
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() =>
                    void cache.invalidateQueries({
                      queryKey: ["attendance", userId, meeting.class_id],
                    })
                  }
                >
                  Refresh meeting state
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2.5">
              <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={!command.online || command.busy}
                  onClick={async () => {
                    try {
                      const data = await gateway.load(meeting.class_id);
                      if (alive.current)
                        setComparison(
                          data.drafts.find((d) => d.session_id === meeting.id) ??
                            null,
                        );
                    } catch {
                      setGate("connection");
                    }
                  }}
                >
                  Compare latest server draft
                </Button>
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={command.busy || command.uncertain || !command.online}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Discard this page's unsaved edits and restore the latest server draft?",
                      )
                    )
                      void restore(false);
                  }}
                >
                  Restore latest server draft
                </Button>
                <Button
                  className="w-full sm:w-auto"
                  disabled={command.busy || command.uncertain || !command.online}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Discard unsaved edits, reconcile the latest server draft with current eligibility, then recheck every member?",
                      )
                    )
                      void restore(true);
                  }}
                >
                  Reconcile changed roster
                </Button>
              </div>
              <div className="flex justify-end border-t border-border-subtle pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-xs text-muted-foreground sm:h-8 sm:min-h-0"
                  onClick={() =>
                    void cache.invalidateQueries({
                      queryKey: ["attendance", userId, meeting.class_id],
                    })
                  }
                >
                  Refresh meeting state
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p className="hidden text-xs font-medium text-muted-foreground tabular-nums md:block">
          {search.trim().length > 0
            ? `Showing ${filteredRoster.length} of ${state.confirmed.roster.length} students`
            : `${state.confirmed.roster.length} ${state.confirmed.roster.length === 1 ? "student" : "students"} on class list`}
        </p>
        <div className="relative min-w-0 md:ml-auto md:w-72 lg:w-80">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search roster"
            className="h-10 rounded-full pr-10 pl-10 text-base shadow-2xs [@media(pointer:fine)]:text-sm [&::-webkit-search-cancel-button]:hidden"
            placeholder="Search student..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search.length > 0 && (
            <button
              type="button"
              aria-label="Clear roster search"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-0.5 inline-flex size-9 min-h-0 -translate-y-1/2 cursor-pointer before:absolute before:-inset-1 before:content-[''] items-center justify-center rounded-full text-muted-foreground transition-colors can-hover:hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {/* One continuous register: flat rows with dividers inside a single surface. */}
        {filteredRoster.length > 0 && (
          <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-outer)] bg-surface-raised shadow-raised">
            {filteredRoster.map((row) => {
              const current = state.marks[row.id] ?? "P";
              const isAbsent = current === "A";
              const isLate = current === "L";
              return (
                <div
                  key={row.id}
                  data-mark={current}
                  className={cn(
                    "attendance-row flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 py-2 motion-safe:transition-colors motion-safe:duration-150 sm:flex-nowrap sm:px-4",
                    isAbsent
                      ? "bg-absent-surface/45"
                      : isLate
                        ? "bg-late-surface/45"
                        : undefined,
                  )}
                >
                  {/* An 8rem floor keeps names readable; below it the controls wrap under the name. */}
                  <div className="grid min-w-0 flex-1 basis-32 gap-0.5">
                    <span className="min-w-0 text-sm leading-snug font-medium text-foreground [overflow-wrap:anywhere] sm:text-[15px]">
                      {row.name}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        isAbsent
                          ? "text-absent"
                          : isLate
                            ? "text-late"
                            : "text-muted-foreground",
                      )}
                    >
                      {labels[current]}
                    </span>
                  </div>

                  <fieldset
                    aria-label={`Attendance for ${row.name}`}
                    className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5"
                    disabled={!canEdit}
                  >
                    <button
                      type="button"
                      data-mark="A"
                      aria-pressed={isAbsent}
                      onClick={() => toggleStudentMark(row.id, "A")}
                      className={cn(
                        "inline-flex min-h-11 w-[5.75rem] cursor-pointer items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold motion-safe:transition-[background-color,border-color,color] motion-safe:duration-100 select-none motion-safe:active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50",
                        isAbsent
                          ? "border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                          : "border-border bg-card text-muted-foreground can-hover:hover:border-absent/40 can-hover:hover:text-absent",
                      )}
                    >
                      <X aria-hidden="true" className="size-3.5 stroke-[2.5]" />
                      <span>{labels.A}</span>
                    </button>
                    {allowLate && (
                      <button
                        type="button"
                        data-mark="L"
                        aria-pressed={isLate}
                        onClick={() => toggleStudentMark(row.id, "L")}
                        className={cn(
                          "inline-flex min-h-11 w-[5.25rem] cursor-pointer items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold motion-safe:transition-[background-color,border-color,color] motion-safe:duration-100 select-none motion-safe:active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50",
                          isLate
                            ? "border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                            : "border-border bg-card text-muted-foreground can-hover:hover:border-late/40 can-hover:hover:text-late",
                        )}
                      >
                        <Clock aria-hidden="true" className="size-3.5 stroke-[2.25]" />
                        <span>{labels.L}</span>
                      </button>
                    )}
                  </fieldset>
                </div>
              );
            })}
          </div>
        )}
        {state.confirmed.roster.length > 0 && filteredRoster.length === 0 && (
          <p className="min-w-0 rounded-[var(--radius-outer)] bg-surface-raised p-4 text-sm text-muted-foreground shadow-raised [overflow-wrap:anywhere]">
            No roster members match &quot;{search}&quot;.
          </p>
        )}
      </div>

      <div className="grid gap-1.5 pt-1">
        <div className="flex items-start gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-surface-raised/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <p>
            {allowLate && "Mark Late for arrivals more than 15 minutes after the start. "}
            Reopening restores the last saved draft. Offline edits stay only in
            this tab and may disappear on closure.
          </p>
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <Button
          size="lg"
          className="h-12 w-full shadow-raised sm:h-11 sm:w-auto"
          disabled={!canEdit || review || gate !== "ready" || !command.online}
          onClick={() => {
            setReview(true);
            setChecked(false);
          }}
        >
          Review publication
        </Button>
      </div>

      <Sheet
        open={review}
        onOpenChange={(open) => {
          if (command.busy) return;
          setReview(open);
          if (!open) setChecked(false);
        }}
      >
        <SheetContent
          side="responsive-dialog"
          aria-label="Review publication"
          className="attendance-review gap-4"
        >
          <SheetHeader className="gap-1.5 text-left">
            <Badge variant="brand">Final review</Badge>
            <SheetTitle>Review before publishing</SheetTitle>
            <SheetDescription>
              Confirm every mark across the eligible class list before
              committing this meeting.
            </SheetDescription>
          </SheetHeader>

          {allowLate ? (
            <AttendanceTotals counts={counts} />
          ) : (
            <dl
              className="grid grid-cols-2 gap-2"
              aria-label="Attendance totals"
            >
              {(["P", "A"] as const).map((mark) => (
                <div
                  key={mark}
                  data-mark={mark}
                  className="grid min-w-0 content-start gap-1 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3 py-2.5 text-[var(--mark-ink)]"
                >
                  <dt className="text-xs font-semibold">{labels[mark]}</dt>
                  <dd className="text-2xl leading-tight font-bold tabular-nums">
                    {counts[mark]}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-border bg-card px-3.5 py-3 text-xs leading-snug font-medium select-none sm:text-sm has-[:checked]:border-primary has-[:checked]:bg-brand-tint/45">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary sm:size-5"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>
              I checked every eligible roster member against observed
              attendance.
            </span>
          </label>

          {command.uncertain && (
            <Alert role="alert" variant="destructive" className="grid gap-2">
              <AlertDescription className="text-xs leading-relaxed">
                {command.error?.message ??
                  "Connection error. Publication is unconfirmed."}
              </AlertDescription>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto sm:justify-self-start"
                disabled={!command.online || command.busy}
                onClick={() => void retry()}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                Retry connection / same operation
              </Button>
            </Alert>
          )}

          {command.error && !command.uncertain && (
            <Alert role="alert" variant="destructive" className="grid gap-2">
              <AlertDescription className="text-xs leading-relaxed [overflow-wrap:anywhere]">
                {command.error.message}
              </AlertDescription>
              {rejected && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto sm:justify-self-start"
                  disabled={!canPublish}
                  onClick={() => void saveOrPublish("publish")}
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  Try publishing again
                </Button>
              )}
            </Alert>
          )}

          <SheetFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              disabled={command.busy}
              onClick={() => {
                setReview(false);
                setChecked(false);
              }}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              className="w-full sm:w-auto"
              disabled={!canPublish || rejected}
              onClick={() => void saveOrPublish("publish")}
            >
              {command.busy ? "Publishing..." : "Publish attendance"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  );
}
