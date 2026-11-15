import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { AttendanceGateway } from "./gateway";
import { useAttendanceCommand } from "./use-command";
import { draftReducer, initialDraft } from "./reducer";
import {
  localTime,
  observedArrival,
  totals,
  type Draft,
  type Meeting,
  type Mark,
} from "./model";

const labels = { P: "Present", A: "Absent", L: "Late" };
const inputStyle =
  "min-h-11 rounded-md border border-input bg-background p-2 w-full";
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
    <section className="flex flex-col gap-4" aria-label="Attendance editor">
      <p>
        Draft, not shared. Present is a starting value only. Mark observed
        attendance and check every eligible roster member, including
        unregistered members.
      </p>
      <p>
        Observed arrival at or before 15 minutes is Present; after 15 minutes is
        Late. No AF policy or late-to-absence conversion is applied.
      </p>
      <p role="status" aria-live="polite">
        {status}
      </p>
      <p>
        Reopening restores only the latest confirmed server draft. Unsaved
        disconnected edits stay in this open page and may disappear on closure
        or class/meeting switching.
      </p>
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
      <label>
        Search roster
        <input
          type="search"
          className={inputStyle}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div
        className="flex flex-wrap items-center gap-2"
        aria-label="Batch attendance selection"
      >
        <p>{state.selected.length} selected</p>
        <Button
          disabled={!state.selected.length}
          onClick={() => dispatch({ type: "clear" })}
        >
          Clear selection
        </Button>
        {(["P", "A", "L"] as const).map((mark) => (
          <Button
            key={mark}
            disabled={!canEdit || !state.selected.length}
            onClick={() => {
              setChecked(false);
              dispatch({ type: "mark", ids: state.selected, mark });
            }}
          >
            Set selected {labels[mark]}
          </Button>
        ))}
        <Button
          disabled={!canEdit || !state.undo.length}
          onClick={() => {
            setChecked(false);
            dispatch({ type: "undo" });
          }}
        >
          Undo
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        {state.confirmed.roster
          .filter((row) =>
            row.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
          )
          .map((row) => (
            <div
              key={row.id}
              className="rounded-md border border-border p-3 flex flex-col gap-2"
            >
              <label className="flex items-center gap-3 min-h-11">
                <input
                  type="checkbox"
                  checked={state.selected.includes(row.id)}
                  onChange={() => dispatch({ type: "select", id: row.id })}
                />
                {row.name}
              </label>
              <label>
                Attendance for {row.name}
                <select
                  className={inputStyle}
                  value={state.marks[row.id]}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setChecked(false);
                    dispatch({
                      type: "mark",
                      ids: [row.id],
                      mark: e.target.value as Mark,
                    });
                  }}
                >
                  {(["P", "A", "L"] as const).map((mark) => (
                    <option key={mark} value={mark}>
                      {labels[mark]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
      </div>
      <form
        className="flex flex-col gap-2"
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
        <Button type="submit" disabled={!canEdit || !state.selected.length}>
          Apply observed arrival
        </Button>
        {arrivalError && <p role="alert">{arrivalError}</p>}
      </form>
      <section
        className="sticky bottom-0 border border-border bg-background p-3 flex flex-col gap-2"
        aria-label="Attendance summary"
      >
        <p>
          Present {counts.P} · Absent {counts.A} · Late {counts.L} · Eligible{" "}
          {state.confirmed.roster.length}
        </p>
        <Button
          disabled={!canEdit || review || gate !== "ready" || !command.online}
          onClick={() => {
            setReview(true);
            setChecked(false);
          }}
        >
          Review publication
        </Button>
      </section>
      {review && (
        <section
          ref={reviewRef}
          tabIndex={-1}
          aria-label="Review publication"
          className="border border-border p-4 flex flex-col gap-3"
        >
          <h4>Review before publishing</h4>
          <p>
            Present {counts.P}, Absent {counts.A}, Late {counts.L}. Check names
            as well as totals.
          </p>
          <label className="min-h-11 flex items-center gap-3">
            <input
              type="checkbox"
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
            onClick={() => {
              setReview(false);
              setChecked(false);
            }}
          >
            Keep editing
          </Button>
        </section>
      )}
    </section>
  );
}
