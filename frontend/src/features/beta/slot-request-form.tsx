import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OperatorCapacityRequest } from "./operator-api";
import { MAX_CLASS_SLOTS, MAX_NOTE_LENGTH, maxPartialGrant, parsePositiveInt, slotWord } from "./operator-rules";
import type { SlotConfirm } from "./use-operator-confirmations";
import type { OperatorDesk } from "./use-operator-desk";

export function SlotRequestForm({
  desk,
  req,
  confirm,
}: {
  desk: OperatorDesk;
  req: OperatorCapacityRequest;
  confirm: SlotConfirm;
}) {
  const { slotCountRef, slotNoteRef, cancelConfirmation } = desk.focus;
  const { canAct, recording, submitSlotDecision } = desk.decisions;
  const { editSlotConfirm } = desk.confirmations;
  const who = req.name || req.email;
  const maxPartial = maxPartialGrant(req);
  const parsedCount = parsePositiveInt(confirm.count);
  const validCount = confirm.mode !== "partial" || (parsedCount >= 1 && parsedCount <= maxPartial);
  const countId = `slot-count-${req.id}`;
  const noteId = `slot-note-${req.id}`;

  return (
    <div
      role="group"
      aria-labelledby={`slot-question-${req.id}`}
      className="grid gap-3 rounded-[var(--radius-inner)] bg-muted/45 p-3"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          cancelConfirmation();
        }
      }}
    >
      <p id={`slot-question-${req.id}`} className="text-sm font-medium">
        {confirm.mode === "full"
          ? `Approve +${req.requested_slots} ${slotWord(req.requested_slots)} for ${who} (new limit ${req.class_allowance + req.requested_slots})?`
          : confirm.mode === "partial"
            ? `Approve fewer class slots for ${who}?`
            : `Decline class slot request from ${who}?`}
      </p>
      {confirm.mode === "partial" ? (
        <div className="grid gap-1.5">
          <Label htmlFor={countId}>
            Additional class slots (1 to {maxPartial})
          </Label>
          <Input
            id={countId}
            ref={slotCountRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={maxPartial}
            step={1}
            value={confirm.count}
            aria-invalid={!validCount}
            aria-describedby={`${countId}-hint`}
            className="max-w-36 tabular-nums"
            onChange={(e) => editSlotConfirm({ count: e.target.value })}
          />
          <p id={`${countId}-hint`} className="text-xs text-muted-foreground tabular-nums">
            {validCount
              ? `New limit: ${req.class_allowance + parsedCount} of ${MAX_CLASS_SLOTS} class slots.`
              : `Enter a whole number from 1 to ${maxPartial}.`}
          </p>
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Label htmlFor={noteId}>Note (optional, visible to the requester)</Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {confirm.note.length}/{MAX_NOTE_LENGTH}
          </span>
        </div>
        <Textarea
          id={noteId}
          ref={slotNoteRef}
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={confirm.note}
          onChange={(e) => editSlotConfirm({ note: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={confirm.mode === "decline" ? "destructive" : "default"}
          disabled={!canAct || !validCount || confirm.note.length > MAX_NOTE_LENGTH}
          onClick={() => submitSlotDecision(req, confirm)}
        >
          {recording
            ? "Recording…"
            : confirm.mode === "decline"
              ? "Yes, decline"
              : "Yes, approve"}
        </Button>
        <Button size="sm" variant="ghost" disabled={recording} onClick={cancelConfirmation}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
