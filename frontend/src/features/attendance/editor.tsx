import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { AttendanceGateway } from "./gateway";
import { useAttendanceCommand } from "./use-command";
import { draftReducer, initialDraft } from "./reducer";
import { AttendanceTotals } from "./mark-display";
import {
  localTime,
  markLabels as labels,
  observedArrival,
  totals,
  type Draft,
  type Meeting,
} from "./model";

const inputStyle = "beadle-field";
export function AttendanceEditor({
  gateway,
  userId,
  meeting,
  draft,
  rosterRevision,
  onClose,
}: {
  gateway: AttendanceGateway;
  userId: string;
  meeting: Meeting;
  draft: Draft;
  rosterRevision: number;
  onClose?: () => void;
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
      if (action === "publish") setPublished(true);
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
      if (result.session?.state === "published") setPublished(true);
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
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Attendance editor">
      <header className="attendance-toolbar sticky top-0 z-10 grid gap-2 rounded-xl border border-border bg-card p-3 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:px-4">
        <div className="min-w-0">
          <h4 id="attendance-editor" tabIndex={-1} className="text-lg font-semibold tracking-tight">
            Mark attendance
          </h4>
          <p className="break-words text-sm font-medium text-muted-foreground" role="status">
            {status}
          </p>
          <p className="flex flex-wrap gap-x-3 text-sm tabular-nums">
            <span>Present {counts.P}</span>
            <span>Absent {counts.A}</span>
            <span>Late {counts.L}</span>
            <span className="text-muted-foreground">Eligible {state.confirmed.roster.length}</span>
          </p>
        </div>
        <Button
          className="justify-self-start"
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
          className="attendance-review grid gap-3 rounded-xl border-2 border-primary bg-card p-4"
        >
          <h4 className="text-lg font-semibold">Review before publishing</h4>
          <AttendanceTotals counts={counts} />
          <label className="min-h-11 flex items-center gap-3 rounded-md border border-border p-3">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            I checked every eligible roster member against observed attendance.
          </label>
          <Button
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
        </section>
      )}
      <p className="text-sm text-muted-foreground">
        Reopening restores the last server-confirmed draft. Unsaved edits made offline may disappear on closure or when you switch classes or meetings.
      </p>
      <details className="beadle-disclosure">
        <summary>Draft and marking guidance</summary>
        <p className="px-4 py-3 text-sm text-muted-foreground">
          Drafts are private. Check every eligible member, including those without an account. Present is the starting mark. Record Late for observed arrivals after 15 minutes.
        </p>
      </details>
      {command.error && <p role="alert">{command.error.message}</p>}
      {(command.uncertain || gate === "connection") && (
        <Button
          disabled={!command.online || command.busy}
          onClick={() => void retry()}
        >
          Retry connection / same operation
        </Button>
      )}
      {conflict && (
        <section
          aria-label="Resolve attendance conflict"
          className="border border-border p-3 flex flex-col gap-3"
        >
          <p>
            Your draft is kept below for comparison. Review it against the
            latest server copy before discarding. Added members start Present in
            the reconciled private draft and must be checked.
          </p>
          <Button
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
          {comparison && (
            <div aria-label="Server draft comparison">
              <p>
                Server draft revision {comparison.revision}, saved{" "}
                {localTime(comparison.saved_at)} Asia/Manila.{" "}
                {comparison.retired_at ? "Retired." : ""}
              </p>
              {comparison.roster.map((row) => (
                <p key={row.id}>
                  {row.name}: this page{" "}
                  {state.marks[row.id] ?? "Not in page roster"}, server{" "}
                  {comparison.marks[row.id] ?? "Unknown"}
                </p>
              ))}
              {state.confirmed.roster
                .filter((row) => !serverRosterIds.has(row.id))
                .map((row) => (
                  <p key={row.id}>
                    {row.name}: removed from server draft roster
                  </p>
                ))}
            </div>
          )}
          <Button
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
            onClick={() =>
              void cache.invalidateQueries({
                queryKey: ["attendance", userId, meeting.class_id],
              })
            }
          >
            Refresh meeting state
          </Button>
          {meeting.state !== "draft" && onClose && (
            <Button onClick={onClose}>
              Close retired draft and view committed meeting
            </Button>
          )}
        </section>
      )}
      <label className="font-medium">
        Search roster
        <input
          type="search"
          className={inputStyle}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div
        className="flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3"
        aria-label="Batch attendance selection"
      >
        <p className="basis-full text-sm font-semibold">{state.selected.length} selected</p>
        <Button
          variant="outline"
          disabled={!state.selected.length}
          onClick={() => dispatch({ type: "clear" })}
        >
          Clear selection
        </Button>
        <Button
          variant="outline"
          disabled={!canEdit || !state.undo.length}
          onClick={() => {
            setChecked(false);
            dispatch({ type: "undo" });
          }}
        >
          Undo
        </Button>
        <div className="grid w-full min-w-0 grid-cols-3 gap-1.5">
          {(["P", "A", "L"] as const).map((mark) => (
            <Button
              key={mark}
              variant="outline"
              className="min-w-0 px-1 [overflow-wrap:anywhere]"
              aria-label={`Set selected ${labels[mark]}`}
              disabled={!canEdit || !state.selected.length}
              onClick={() => {
                setChecked(false);
                dispatch({ type: "mark", ids: state.selected, mark });
              }}
            >
              {labels[mark]}
            </Button>
          ))}
        </div>
      </div>
      <details className="beadle-disclosure">
        <summary>Record observed arrival</summary>
        <form
          className="flex flex-col gap-2 p-4"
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
          <label>
            Observed arrival minutes for selected members
            <input
              className={inputStyle}
              type="number"
              min="0"
              step="any"
              value={arrival}
              onChange={(e) => setArrival(e.target.value)}
            />
          </label>
          <Button type="submit" variant="outline" className="self-start" disabled={!canEdit || !state.selected.length}>
            Apply observed arrival
          </Button>
          {arrivalError && <p role="alert">{arrivalError}</p>}
        </form>
      </details>
      <div className="flex flex-col gap-2">
        {state.confirmed.roster
          .filter((row) =>
            row.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
          )
          .map((row) => (
            <div
              key={row.id}
              className="attendance-row grid min-w-0 gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] sm:items-center has-[:checked[data-batch]]:border-primary has-[:checked[data-batch]]:bg-muted"
            >
              <label className="flex min-w-0 items-center gap-3 min-h-11 font-medium break-words">
                <input
                  type="checkbox"
                  data-batch
                  className="size-5 shrink-0 accent-primary"
                  checked={state.selected.includes(row.id)}
                  onChange={() => dispatch({ type: "select", id: row.id })}
                />
                {row.name}
              </label>
              <fieldset
                aria-label={`Attendance for ${row.name}`}
                className="grid min-w-0 grid-cols-3 gap-1.5"
                disabled={!canEdit}
              >
                {(["P", "A", "L"] as const).map((mark) => (
                  <label key={mark} data-mark={mark} className="relative min-w-0">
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
                    <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input px-1 py-1 text-center text-base font-semibold [overflow-wrap:anywhere] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:cursor-default peer-disabled:opacity-60">
                      {labels[mark]}
                    </span>
                  </label>
                ))}
              </fieldset>
            </div>
          ))}
      </div>
    </section>
  );
}
