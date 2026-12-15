import { SelectionIndicator } from "@/components/ui/selection-indicator";
import { useContext, useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Calendar, Clock, RefreshCw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AttendanceContext } from "@/features/attendance/gateway";
import { localToday } from "@/features/attendance/model";
import { useAttendanceCommand } from "@/features/attendance/use-command";
import type { SchedulePattern } from "@/features/classes/gateway";
import {
  formatPattern,
  formatTime,
  isoWeekday,
  minutesOf,
  modalityLabels,
  patternForDate,
  weekdayShort,
  type Modality,
} from "@/features/classes/model";
import { cn } from "@/lib/utils";

const MODALITIES: readonly Modality[] = ["f2f", "online_sync", "async"];
const CUSTOM_TIME_VALUE = "__custom__";

function shortTime(value: string): string {
  return value.slice(0, 5);
}

export function TakeAttendanceSheet({
  userId,
  classId,
  patterns,
  open,
  onOpenChange,
}: {
  userId: string;
  classId: string;
  patterns: SchedulePattern[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const gateway = useContext(AttendanceContext);
  if (!gateway) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="responsive-dialog">
        <TakeAttendanceForm
          key={open ? "open" : "closed"}
          gateway={gateway}
          userId={userId}
          classId={classId}
          patterns={patterns}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

function TakeAttendanceForm({
  gateway,
  userId,
  classId,
  patterns,
  onClose,
}: {
  gateway: NonNullable<React.ContextType<typeof AttendanceContext>>;
  userId: string;
  classId: string;
  patterns: SchedulePattern[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const cmd = useAttendanceCommand(gateway);
  const fieldId = useId();

  const today = localToday();
  const [date, setDate] = useState(today);
  const [modality, setModality] = useState<Modality>("f2f");
  const [makeupChoice, setMakeupChoice] = useState<string>(
    patterns[0]?.id ?? CUSTOM_TIME_VALUE,
  );
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [validationError, setValidationError] = useState("");

  const matchedPattern = date ? patternForDate(patterns, date) : undefined;
  const isMakeup = !matchedPattern;
  const useCustomTime =
    isMakeup && (patterns.length === 0 || makeupChoice === CUSTOM_TIME_VALUE);

  async function submitInput(input: Record<string, unknown>) {
    const result = await cmd.run("create_session", input);
    if (result?.id) {
      await cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
      onClose();
      await navigate({
        to: "/classes/$classId/meetings/$sessionId",
        params: { classId, sessionId: result.id },
      });
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!date) {
      setValidationError("Choose a meeting date.");
      return;
    }
    if (date > today) {
      setValidationError("Future meeting dates are not allowed.");
      return;
    }

    let schedulePayload: Record<string, unknown>;
    if (matchedPattern) {
      schedulePayload = { pattern_id: matchedPattern.id };
    } else if (!useCustomTime && makeupChoice) {
      schedulePayload = { pattern_id: makeupChoice };
    } else {
      if (!startTime || !endTime) {
        setValidationError("Enter both start and end times.");
        return;
      }
      if (minutesOf(endTime) <= minutesOf(startTime)) {
        setValidationError("End time must be after start time.");
        return;
      }
      schedulePayload = {
        start_time: shortTime(startTime),
        end_time: shortTime(endTime),
      };
    }

    setValidationError("");
    void submitInput({
      class_id: classId,
      local_date: date,
      modality,
      ...schedulePayload,
    });
  }

  return (
    <form className="flex flex-1 flex-col gap-5" onSubmit={handleSubmit}>
      <SheetHeader>
        <SheetTitle>Take attendance</SheetTitle>
        <SheetDescription>
          Start a meeting draft for today or an earlier class date.
        </SheetDescription>
      </SheetHeader>

      <fieldset
        disabled={cmd.busy || cmd.uncertain}
        className="grid gap-4"
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`${fieldId}-date`}>
            <Calendar
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
            Date
          </Label>
          <Input
            id={`${fieldId}-date`}
            type="date"
            max={today}
            value={date}
            required
            className="tabular-nums"
            onChange={(event) => {
              setDate(event.target.value);
              setValidationError("");
            }}
          />
        </div>

        <div className="grid gap-1.5">
          <span
            id={`${fieldId}-mode-label`}
            className="text-sm leading-snug font-medium text-foreground"
          >
            Mode
          </span>
          <div
            role="group"
            aria-labelledby={`${fieldId}-mode-label`}
            className="grid grid-cols-3 gap-1 rounded-[var(--radius-inner)] bg-secondary p-1"
          >
            {MODALITIES.map((option) => {
              const selected = modality === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setModality(option)}
                  className={cn(
                    "relative isolate inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[calc(var(--radius-inner)-3px)] px-2 py-1.5 text-center text-xs font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm",
                    selected
                      ? "text-foreground"
                      : "text-muted-foreground can-hover:hover:text-foreground",
                  )}
                >
                  {selected && <SelectionIndicator group="meeting-mode" />}
                  {modalityLabels[option]}
                </button>
              );
            })}
          </div>
          {modality === "async" && (
            <p className="text-xs text-muted-foreground">
              Async meetings record Present and Absent only.
            </p>
          )}
        </div>

        {matchedPattern ? (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 px-3.5 py-2.5 text-sm">
            <Clock
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="font-medium text-foreground tabular-nums">
              {weekdayShort[isoWeekday(date)]} ·{" "}
              {formatTime(matchedPattern.start_time)}–
              {formatTime(matchedPattern.end_time)}
            </span>
          </div>
        ) : (
          <div className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-3.5">
            <div className="grid gap-0.5">
              <p className="text-sm font-semibold text-foreground">
                Make-up meeting
              </p>
              <p className="text-xs text-muted-foreground">
                No scheduled class on {date ? weekdayShort[isoWeekday(date)] : "this day"}.
                Choose a schedule slot or set custom times.
              </p>
            </div>

            {patterns.length > 0 && (
              <div className="grid gap-1.5">
                <Label htmlFor={`${fieldId}-pattern`}>Time slot</Label>
                <Select value={makeupChoice} onValueChange={setMakeupChoice}>
                  <SelectTrigger
                    id={`${fieldId}-pattern`}
                    className="min-h-11 w-full rounded-[var(--radius-inner)] bg-card"
                  >
                    <SelectValue placeholder="Choose time slot…" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {patterns.map((pattern) => (
                      <SelectItem key={pattern.id} value={pattern.id}>
                        {formatPattern(pattern)}
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM_TIME_VALUE}>
                      Custom start and end time
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {useCustomTime && (
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={`${fieldId}-start`}>Start time</Label>
                  <Input
                    id={`${fieldId}-start`}
                    type="time"
                    value={startTime}
                    required
                    className="tabular-nums"
                    onChange={(event) => {
                      setStartTime(event.target.value);
                      setValidationError("");
                    }}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${fieldId}-end`}>End time</Label>
                  <Input
                    id={`${fieldId}-end`}
                    type="time"
                    value={endTime}
                    required
                    className="tabular-nums"
                    onChange={(event) => {
                      setEndTime(event.target.value);
                      setValidationError("");
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </fieldset>

      {!cmd.online && (
        <Alert variant="warning" role="status">
          Offline. Connect before starting a meeting.
        </Alert>
      )}
      {validationError && (
        <Alert variant="destructive" role="alert">
          {validationError}
        </Alert>
      )}
      {cmd.error && (
        <Alert variant="destructive" role="alert">
          {cmd.error.message}
        </Alert>
      )}
      {cmd.uncertain && (
        <Button
          type="button"
          variant="outline"
          disabled={!cmd.online || cmd.busy}
          onClick={() => {
            if (cmd.pending.current) {
              void submitInput(cmd.pending.current.input);
            }
          }}
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Retry same operation
        </Button>
      )}

      <SheetFooter>
        <Button
          type="button"
          variant="outline"
          disabled={cmd.busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={!cmd.online || cmd.busy || cmd.uncertain}
        >
          {cmd.busy ? "Starting…" : "Start meeting"}
        </Button>
      </SheetFooter>
    </form>
  );
}
