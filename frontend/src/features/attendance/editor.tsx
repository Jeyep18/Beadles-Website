import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  Info,
  RefreshCw,
  Search,
  Undo2,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { modalityAllowsLate } from "@/features/classes/model";
import type { AttendanceGateway } from "./gateway";
import { useAttendanceCommand } from "./use-command";
import { draftReducer, initialDraft } from "./reducer";
import { AttendanceTotals, MarkBadge } from "./mark-display";
import {
  localTime,
  markLabels as labels,
  observedArrival,
  totals,
  type Draft,
  type Mark,
  type Meeting,
} from "./model";

const inputStyle = "beadle-field";
const markIcons: Record<Mark, typeof Check> = {
  P: Check,
  A: X,
  L: Clock,
};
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
  const [search, setSearch] = useState("");
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [gate, setGate] = useState<
    "ready" | "checking" | "conflict" | "connection"
  >("checking");
  const [published, setPublished] = useState(false);
  const [arrival, setArrival] = useState("");
  const [arrivalError, setArrivalError] = useState("");
  const [comparison, setComparison] = useState<Draft | null>(null);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const alive = useRef(true);
  const verification = useRef(0);
  const reviewRef = useRef<HTMLElement>(null);
  const dirty = state.edit !== state.savedEdit;
  const frozen =
    command.busy || command.uncertain || gate !== "ready" || published;
  const verify = useCallback(
    async (confirmed?: Draft) => {
      const check = ++verification.current;
      setGate("checking");
      try {
        const data = await gateway.load(meeting.class_id);
        if (!alive.current || check !== verification.current) return;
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
  useEffect(() => {
    if (review) reviewRef.current?.focus();
  }, [review]);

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
    if (result?.draft) {
      dispatch({
        type: "confirmed",
        draft: result.draft,
        edit: submitted.edit,
      });
      if (action === "publish") {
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
    if (result?.draft) {
      if (attempt.action === "reconcile_draft") {
        dispatch({ type: "restore", draft: result.draft });
        setReview(false);
        setChecked(false);
      } else dispatch({ type: "confirmed", draft: result.draft, edit });
      if (result.session?.state === "published") {
        setPublished(true);
        onPublished?.();
      }
      await verify(result.draft);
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
  const availableMarks: readonly Mark[] = allowLate ? ["P", "A", "L"] : ["P", "A"];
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
                : `Draft saved at ${localTime(state.confirmed.saved_at)} Asia/Manila`;
  const canEdit =
    !command.busy &&
    !command.uncertain &&
    !conflict &&
    !published &&
    gate !== "checking";
  const hasSelection = state.selected.length > 0;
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
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Attendance editor">
      <header className="attendance-toolbar sticky top-16 z-20 grid gap-3 rounded-[var(--radius-outer)] bg-surface-raised p-3.5 shadow-sticky sm:grid-cols-[1fr_auto] sm:items-center sm:px-5 sm:py-4">
        <div className="grid min-w-0 gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h4 id="attendance-editor" tabIndex={-1} className="text-base font-semibold tracking-tight sm:text-lg">
              Mark attendance
            </h4>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", statusDotClass)}
            />
            <p className="min-w-0 break-words text-sm font-medium text-muted-foreground" role="status">
              {status}
            </p>
          </div>
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums">
            <span
              data-mark="P"
              className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
            >
              Present {counts.P}
            </span>
            <span
              data-mark="A"
              className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
            >
              Absent {counts.A}
            </span>
            {allowLate && (
              <span
                data-mark="L"
                className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
              >
                Late {counts.L}
              </span>
            )}
            <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-secondary px-2.5 py-0.5 text-muted-foreground">
              Eligible {state.confirmed.roster.length}
            </span>
          </p>
        </div>
        <Button
          className="w-full sm:w-auto sm:justify-self-end"
          disabled={!canEdit || review || gate !== "ready" || !command.online}
          onClick={() => {
            setReview(true);
            setChecked(false);
          }}
        >
          Review publication
        </Button>
      </header>
      {review && (
        <section
          ref={reviewRef}
          tabIndex={-1}
          aria-label="Review publication"
          className="attendance-review grid gap-4 rounded-[var(--radius-outer)] bg-surface-raised p-4 shadow-modal ring-2 ring-primary sm:p-5"
        >
          <div className="grid gap-1.5">
            <Badge variant="brand">Final review</Badge>
            <h4 className="text-lg font-semibold tracking-tight">
              Review before publishing
            </h4>
            <p className="text-sm text-muted-foreground">
              Confirm every mark across the eligible class list before committing
              this meeting.
            </p>
          </div>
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
                  <dt className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--mark-ink)] text-[10px] font-bold text-[var(--mark-solid-ink)]"
                    >
                      {mark}
                    </span>
                    <span>{labels[mark]}</span>
                  </dt>
                  <dd className="text-2xl leading-tight font-bold tabular-nums">
                    {counts[mark]}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-border bg-card p-3.5 text-sm leading-snug font-medium select-none has-[:checked]:border-primary has-[:checked]:bg-brand-tint/45">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            I checked every eligible roster member against observed attendance.
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="flex-1 sm:flex-initial"
              disabled={
                !canEdit || !checked || !command.online || gate !== "ready"
              }
              onClick={() => void saveOrPublish("publish")}
            >
              Publish attendance
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setReview(false);
                setChecked(false);
              }}
            >
              Keep editing
            </Button>
          </div>
        </section>
      )}
      {command.error && (
        <Alert
          role="alert"
          variant="destructive"
          className="flex items-start gap-2.5 shadow-raised"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 font-medium">{command.error.message}</span>
        </Alert>
      )}
      {(command.uncertain || gate === "connection") && (
        <Button
          className="self-start"
          disabled={!command.online || command.busy}
          onClick={() => void retry()}
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Retry connection / same operation
        </Button>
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
                {localTime(comparison.saved_at)} Asia/Manila.{" "}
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
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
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
              disabled={command.busy || command.uncertain || !command.online}
              onClick={() => {
                if (
                  window.confirm(
                    "Discard this page’s unsaved edits and restore the latest server draft?",
                  )
                )
                  void restore(false);
              }}
            >
              Restore latest server draft
            </Button>
            <Button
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
            <Button
              variant="ghost"
              onClick={() =>
                void cache.invalidateQueries({
                  queryKey: ["attendance", userId, meeting.class_id],
                })
              }
            >
              Refresh meeting state
            </Button>
            {meeting.state !== "draft" && onClose && (
              <Button variant="outline" onClick={onClose}>
                Close retired draft and view committed meeting
              </Button>
            )}
          </div>
        </section>
      )}
      <div className="grid gap-2.5">
        <label className="grid gap-1.5 text-sm font-medium">
          <span>Search roster</span>
          <span className="relative block">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              className="pl-10"
              placeholder="Filter by student name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </span>
        </label>
        <div
          className={cn(
            "flex flex-col gap-2.5 rounded-[var(--radius-outer)] p-3 shadow-raised sm:p-4",
            hasSelection
              ? "bg-brand-tint/60 ring-2 ring-primary/50"
              : "bg-surface-raised",
          )}
          aria-label="Batch attendance selection"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold tabular-nums">
              {state.selected.length} selected
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!hasSelection}
                onClick={() => dispatch({ type: "clear" })}
              >
                Clear selection
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit || !state.undo.length}
                onClick={() => {
                  setChecked(false);
                  dispatch({ type: "undo" });
                }}
              >
                <Undo2 aria-hidden="true" className="size-3.5" />
                Undo
              </Button>
            </div>
          </div>
          <div
            className={cn(
              "grid w-full min-w-0 gap-1.5",
              allowLate ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            {availableMarks.map((mark) => {
              const MarkIcon = markIcons[mark];
              return (
                <Button
                  key={mark}
                  variant="outline"
                  data-mark={mark}
                  className={cn(
                    "min-w-0 px-1.5 [overflow-wrap:anywhere]",
                    hasSelection && canEdit
                      ? "border-[var(--mark-ink)]/35 bg-[var(--mark-fill)] text-[var(--mark-ink)] can-hover:hover:bg-[var(--mark-ink)] can-hover:hover:text-[var(--mark-solid-ink)]"
                      : "",
                  )}
                  aria-label={`Set selected ${labels[mark]}`}
                  disabled={!canEdit || !hasSelection}
                  onClick={() => {
                    setChecked(false);
                    dispatch({ type: "mark", ids: state.selected, mark });
                  }}
                >
                  <MarkIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 stroke-[2.5]"
                  />
                  {labels[mark]}
                </Button>
              );
            })}
          </div>
        </div>
        {allowLate && (
          <details className="beadle-disclosure">
            <summary className="flex items-center gap-2 text-sm">
              <Clock
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              Record observed arrival
            </summary>
            <form
              className="flex flex-col gap-3 p-4"
              onSubmit={(event) => {
                event.preventDefault();
                try {
                  if (!arrival.trim()) throw new Error("Enter observed minutes.");
                  const mark = observedArrival(Number(arrival));
                  dispatch({ type: "mark", ids: state.selected, mark });
                  setChecked(false);
                  setArrivalError("");
                } catch {
                  setArrivalError("Enter nonnegative observed arrival minutes.");
                }
              }}
            >
              <label className="grid gap-1 text-sm font-medium">
                Observed arrival minutes for selected students
                <input
                  className={inputStyle}
                  type="number"
                  min="0"
                  step="any"
                  value={arrival}
                  onChange={(e) => setArrival(e.target.value)}
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                className="self-start"
                disabled={!canEdit || !hasSelection}
              >
                Apply observed arrival
              </Button>
              {arrivalError && (
                <Alert role="alert" variant="destructive">
                  {arrivalError}
                </Alert>
              )}
            </form>
          </details>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {filteredRoster.map((row) => {
          const isSelected = state.selected.includes(row.id);
          return (
            <div
              key={row.id}
              className={cn(
                "attendance-row grid min-w-0 gap-2.5 rounded-[var(--radius-outer)] bg-surface-raised p-3 shadow-raised sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] sm:items-center sm:px-4",
                isSelected && "bg-brand-tint/45 ring-2 ring-primary",
              )}
            >
              <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 font-medium break-words select-none">
                <input
                  type="checkbox"
                  data-batch
                  className="size-5 shrink-0 accent-primary"
                  checked={isSelected}
                  onChange={() => dispatch({ type: "select", id: row.id })}
                />
                <span className="min-w-0 leading-snug break-words">
                  {row.name}
                </span>
              </label>
              <fieldset
                aria-label={`Attendance for ${row.name}`}
                className={cn(
                  "grid min-w-0 gap-1.5",
                  allowLate ? "grid-cols-3" : "grid-cols-2",
                )}
                disabled={!canEdit}
              >
                {availableMarks.map((mark) => {
                  const MarkIcon = markIcons[mark];
                  return (
                    <label
                      key={mark}
                      data-mark={mark}
                      className="relative min-w-0"
                    >
                      <input
                        type="radio"
                        name={`attendance-${row.id}`}
                        value={mark}
                        checked={state.marks[row.id] === mark}
                        className="mark-option peer sr-only"
                        onChange={() => {
                          setChecked(false);
                          dispatch({ type: "mark", ids: [row.id], mark });
                        }}
                      />
                      <span className="flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-1 rounded-[var(--radius-inner)] border border-border bg-card px-1.5 py-1 text-center text-base font-semibold text-foreground [overflow-wrap:anywhere] select-none can-hover:hover:bg-secondary peer-checked:border-[var(--mark-ink)] peer-checked:bg-[var(--mark-ink)] peer-checked:text-[var(--mark-solid-ink)] peer-checked:can-hover:hover:bg-[var(--mark-ink)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:cursor-default peer-disabled:opacity-55">
                        <MarkIcon
                          aria-hidden="true"
                          className="size-3.5 shrink-0 stroke-[2.5]"
                        />
                        {labels[mark]}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            </div>
          );
        })}
        {state.confirmed.roster.length > 0 && filteredRoster.length === 0 && (
          <p className="min-w-0 rounded-[var(--radius-outer)] bg-surface-raised p-4 text-sm text-muted-foreground shadow-raised [overflow-wrap:anywhere]">
            No roster members match &ldquo;{search}&rdquo;.
          </p>
        )}
      </div>
      <div className="grid gap-2.5 pt-1">
        <Alert className="flex items-start gap-2.5 bg-surface-raised text-muted-foreground shadow-raised">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="text-sm leading-relaxed">
            Reopening restores the last server-confirmed draft. Unsaved edits
            made offline may disappear on closure or when you switch classes or
            meetings.
          </p>
        </Alert>
        <details className="beadle-disclosure">
          <summary className="text-sm">Draft and marking guidance</summary>
          <p className="px-4 py-3 text-sm text-muted-foreground">
            Drafts are private. Check every eligible student, including those
            without an account. Present is the starting mark.
            {allowLate
              ? " Record Late for observed arrivals after 15 minutes."
              : " Async meetings record Present and Absent only."}
          </p>
        </details>
      </div>
    </section>
  );
}
