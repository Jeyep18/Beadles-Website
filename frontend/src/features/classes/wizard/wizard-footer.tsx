import { Button } from "@/components/ui/button";
import { CardFooter } from "@/components/ui/card";
import type { WizardStep } from "./wizard-helpers";

export function WizardFooter({
  step,
  busy,
  saving,
  onBack,
}: {
  step: WizardStep;
  busy: boolean;
  saving: boolean;
  onBack: () => void;
}) {
  return (
    <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
      {step > 1 ? (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onBack}
        >
          Back
        </Button>
      ) : (
        <span />
      )}

      <Button type="submit" disabled={busy} className="min-w-36">
        {step < 4
          ? "Continue"
          : saving
            ? "Creating…"
            : "Create class"}
      </Button>
    </CardFooter>
  );
}
