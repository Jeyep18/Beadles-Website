import { useEffect, useReducer, useRef, useState, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AttendanceGateway } from "./gateway";
import type { Draft, Mark, Meeting } from "./model";
import { draftReducer, initialDraft } from "./reducer";
import { useAttendanceCommand } from "./use-command";
import { useDraftCheck } from "./use-draft-check";
import { useLeaveWarning } from "./use-leave-warning";

const AUTOSAVE_DELAY_MS = 2000;

export interface AttendanceDraftOptions {
  gateway: AttendanceGateway;
  userId: string;
  meeting: Meeting;
  draft: Draft;
  rosterRevision: number;
  onPublished?: (() => void) | undefined;
}

function usePublicationReview() {
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  function show(open: boolean) {
    setReview(open);
    setChecked(false);
  }
  return {
    review,
    checked,
    setChecked,
    openReview: () => show(true),
    closeReview: () => show(false),
  };
}

function useServerComparison(
  gateway: AttendanceGateway,
  meeting: Meeting,
  alive: RefObject<boolean>,
  onUnreachable: () => void,
) {
  const [comparison, setComparison] = useState<Draft | null>(null);
  async function compare() {
    try {
      const data = await gateway.load(meeting.class_id);
      if (alive.current)
        setComparison(
          data.drafts.find((d) => d.session_id === meeting.id) ?? null,
        );
    } catch {
      onUnreachable();
    }
  }
  return { comparison, compare };
}

/** Owns one open draft: its marks, every save and publish, retries and conflicts. */
export function useAttendanceDraft({
  gateway,
  userId,
  meeting,
  draft,
  rosterRevision,
  onPublished,
}: AttendanceDraftOptions) {
  const [state, dispatch] = useReducer(draftReducer, draft, initialDraft);
  const command = useAttendanceCommand(gateway);
  const cache = useQueryClient();
  const { review, checked, setChecked, openReview, closeReview } = usePublicationReview();
  const [published, setPublished] = useState(false);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const { gate, setGate, verify, alive } = useDraftCheck(gateway, meeting, latest, command.pending);
  const { comparison, compare } = useServerComparison(gateway, meeting, alive, () => setGate("connection"));
  const dirty = state.edit !== state.savedEdit;
  const frozen =
    command.busy || command.uncertain || gate !== "ready" || published;
  useLeaveWarning(dirty || command.uncertain || command.busy);

  function refresh() {
    void cache.invalidateQueries({
      queryKey: ["attendance", userId, meeting.class_id],
    });
  }
  function showPublished() {
    closeReview();
    setPublished(true);
    onPublished?.();
  }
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
        showPublished();
      }
      refresh();
    }
  }
  useEffect(() => {
    if (!dirty || frozen || !command.online || command.error || review) return;
    const timer = window.setTimeout(() => {
      void saveOrPublish("save_draft");
    }, AUTOSAVE_DELAY_MS);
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
          closeReview();
        } else dispatch({ type: "confirmed", draft: result.draft, edit });
      }
      if (
        attempt.action === "publish" ||
        result.session?.state === "published"
      ) {
        showPublished();
      } else if (result.draft) {
        await verify(result.draft);
      }
      refresh();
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
      refresh();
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
    closeReview();
    setGate(
      server.roster_revision === data.rosterRevision ? "ready" : "conflict",
    );
    refresh();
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
  const canEdit =
    !command.busy &&
    !command.uncertain &&
    !conflict &&
    !published &&
    gate !== "checking";
  const canPublish =
    canEdit && checked && command.online && gate === "ready";

  function toggleMark(studentId: string, target: "A" | "L") {
    if (!canEdit) return;
    const current = state.marks[studentId] ?? "P";
    const next: Mark = current === target ? "P" : target;
    setChecked(false);
    dispatch({ type: "mark", ids: [studentId], mark: next });
  }
  function undo() {
    setChecked(false);
    dispatch({ type: "undo" });
  }

  return {
    confirmed: state.confirmed,
    marks: state.marks,
    canUndo: state.undo.length > 0,
    command,
    gate,
    dirty,
    conflict,
    rejected: command.error?.kind === "rejected",
    published,
    comparison,
    review,
    checked,
    canEdit,
    canPublish,
    setChecked,
    openReview,
    closeReview,
    toggleMark,
    undo,
    saveDraft: () => void saveOrPublish("save_draft"),
    publish: () => void saveOrPublish("publish"),
    retry: () => void retry(),
    restore: () => void restore(false),
    reconcile: () => void restore(true),
    compare: () => void compare(),
    refresh,
  };
}

export type AttendanceDraft = ReturnType<typeof useAttendanceDraft>;
