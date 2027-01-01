import { Progress } from "@/components/ui/progress";
import { STEP_TITLES, type WizardStep } from "./wizard-helpers";

export function WizardProgressHeader({
  step,
  progressValue,
}: {
  step: WizardStep;
  progressValue: number;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-semibold text-foreground tabular-nums">
          {step} of 4 · {STEP_TITLES[step]}
        </span>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {progressValue}% complete
        </span>
      </div>
      <Progress
        value={progressValue}
        aria-label="Class setup progress"
        className="h-2 [&>[data-slot=progress-indicator]]:transition-transform [&>[data-slot=progress-indicator]]:duration-200 [&>[data-slot=progress-indicator]]:ease-out [&>[data-slot=progress-indicator]]:motion-reduce:transition-none"
      />
    </div>
  );
}
