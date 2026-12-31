import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { formatClassSlotUsage } from "./create-class-state";

export type AtLimitPanelProps =
  | {
      variant?: "inline";
      usedSlots: number;
      classAllowance: number;
      requestAction?: ReactNode;
    }
  | {
      variant: "page";
      usedSlots: number;
      classAllowance: number;
      headingLevel?: "h1" | "h2";
      requestAction?: ReactNode;
      hasPrimaryRequestAction?: boolean;
      onBackClick?: () => void;
      secondaryAction?: ReactNode;
    };

function archiveGuidance(
  usedSlots: number,
  classAllowance: number,
  variant: "inline" | "page",
): string {
  if (usedSlots < classAllowance) {
    return "You have room to create another class now.";
  }
  const archiveNeeded = usedSlots - classAllowance + 1;
  if (archiveNeeded > 1) {
    return `You currently have ${usedSlots} active classes, above your ${classAllowance}-slot allowance. Archive ${archiveNeeded} finished classes before creating another.`;
  }
  if (variant === "page") {
    const slotWord = classAllowance === 1 ? "slot" : "slots";
    return `You are using all ${classAllowance} of your active class ${slotWord}. Archiving a finished class frees a slot right away.`;
  }
  return "Archiving a finished class frees a slot right away so you can create another.";
}

export function AtLimitPanel(props: AtLimitPanelProps) {
  const { usedSlots, classAllowance, requestAction } = props;

  if (props.variant === "page") {
    const Heading = props.headingLevel === "h2" ? "h2" : "h1";
    const usageLabel = formatClassSlotUsage(usedSlots, classAllowance);
    const description = archiveGuidance(usedSlots, classAllowance, "page");

    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card className="min-w-0">
          <CardHeader className="gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums">
              <Archive
                aria-hidden="true"
                className="size-4 shrink-0 text-brand-text"
              />
              <span>{usageLabel}</span>
            </div>
            <Heading className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
              {usedSlots < classAllowance
                ? "Class slot available"
                : "Class slot limit reached"}
            </Heading>
            <CardDescription className="text-sm leading-relaxed">
              {description}
            </CardDescription>
          </CardHeader>
          {requestAction && (
            <CardContent
              data-slot="capacity-request-action"
              className="grid min-w-0 gap-3"
            >
              {requestAction}
            </CardContent>
          )}
          <CardFooter className="flex flex-wrap items-center justify-between gap-2">
            <Button
              asChild
              variant={
                (props.hasPrimaryRequestAction ?? Boolean(requestAction))
                  ? "outline"
                  : "default"
              }
            >
              <Link to="/classes" onClick={props.onBackClick}>
                Back to classes
              </Link>
            </Button>
            {props.secondaryAction}
          </CardFooter>
        </Card>
      </section>
    );
  }

  const description = archiveGuidance(usedSlots, classAllowance, "inline");

  return (
    <div className="grid min-w-0 gap-3 rounded-[var(--radius-outer)] border border-border bg-surface-raised p-4 shadow-raised">
      <div role="status" className="flex min-w-0 items-start gap-3">
        <Archive
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-brand-text"
        />
        <div className="grid min-w-0 gap-0.5">
          <p className="text-sm font-semibold text-foreground">
            {usedSlots < classAllowance
              ? "Class slot available"
              : "Class slot limit reached"}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {description}
          </p>
        </div>
      </div>
      {requestAction && (
        <div
          data-slot="capacity-request-action"
          className="grid min-w-0 gap-3 border-t border-border-subtle pt-3"
        >
          {requestAction}
        </div>
      )}
    </div>
  );
}
