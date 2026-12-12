import { useId, useState, type ReactNode, useEffect, useRef } from "react";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, FlaskConical } from "lucide-react";
import { AttendanceTour } from "@/app/attendance-tour";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/context";
import { useDemo, type DemoSession } from "./demo-context";

export const DEMO_ACKNOWLEDGMENT =
  "All names and attendance records here are fictional. Please use made-up details. Your class edits reset when you refresh or leave the demo. If you choose to send feedback, we save your response.";

/**
 * The existing onboarding tour, then an unchecked acknowledgment gate. At /demo it
 * continues to the classes; inline on a deep link it reveals that page in place.
 */
export function DemoEntry({ inline = false }: { inline?: boolean }) {
  const demo = useDemo() as DemoSession;
  const navigate = useNavigate();
  const [step, setStep] = useState<"tour" | "acknowledge">("tour");
  const [checked, setChecked] = useState(false);
  const checkId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step so keyboard and screen-reader users know where they are.
  useEffect(() => {
    if (step === "acknowledge") headingRef.current?.focus();
  }, [step]);

  if (demo.acknowledged && !inline) return <Navigate to="/classes" replace />;

  if (step === "tour") {
    return <AttendanceTour onFinish={() => setStep("acknowledge")} />;
  }

  return (
    <section
      aria-labelledby="demo-acknowledge-heading"
      className="mx-auto my-auto grid w-full max-w-lg gap-4 py-6"
    >
      <Card className="gap-4 py-5">
        <CardHeader className="gap-2">
          <Badge variant="brand" className="justify-self-start">
            <FlaskConical aria-hidden="true" className="size-3.5" />
            <span>Demo</span>
          </Badge>
          <h1
            id="demo-acknowledge-heading"
            ref={headingRef}
            tabIndex={-1}
            data-slot="card-title"
            className="text-xl leading-snug font-semibold tracking-tight outline-none"
          >
            Before you open the demo classes
          </h1>
          <CardDescription className="text-sm leading-relaxed">
            You&apos;ll be the beadle of CSMC 313 · Automata 1 and a student in
            CSMC 321 · Software Engineering.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex items-start gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3.5">
            <Checkbox
              id={checkId}
              checked={checked}
              onCheckedChange={(next) => setChecked(next === true)}
              className="mt-0.5"
            />
            <Label htmlFor={checkId} className="block text-sm leading-relaxed font-normal">
              {DEMO_ACKNOWLEDGMENT}
            </Label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStep("tour")}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              <span>Back to the tour</span>
            </Button>
            <Button
              type="button"
              disabled={!checked}
              onClick={() => {
                demo.acknowledge();
                if (!inline) void navigate({ to: "/classes", replace: true });
              }}
            >
              <span>Open the demo classes</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

/** Demo routes need the acknowledgment; a fresh load of a deep link shows onboarding first. */
export function RequireDemoEntry({
  children,
}: {
  children: (userId: string) => ReactNode;
}) {
  const demo = useDemo() as DemoSession;
  const { state } = useAuth();
  if (!demo.acknowledged) return <DemoEntry inline />;
  if (state.status !== "pending-access") {
    return (
      <p role="status" className="mx-auto my-auto text-sm text-muted-foreground">
        Loading the demo…
      </p>
    );
  }
  return <>{children(state.userId)}</>;
}

export function DemoNotFound() {
  return (
    <section
      role="alert"
      className="mx-auto my-auto grid w-full max-w-lg gap-3 rounded-[var(--radius-outer)] border border-border bg-surface-raised p-6 shadow-raised"
    >
      <h1 className="text-xl font-semibold tracking-tight">
        This demo page isn&apos;t available
      </h1>
      <p className="text-sm text-muted-foreground">
        The demo includes classes, meetings and reports. Pages created before a
        refresh reset with the rest of the demo.
      </p>
      <div>
        <Button asChild>
          <Link to="/classes">Back to demo classes</Link>
        </Button>
      </div>
    </section>
  );
}
