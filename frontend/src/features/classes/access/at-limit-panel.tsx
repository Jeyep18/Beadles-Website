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
  CardTitle,
} from "@/components/ui/card";
import { formatClassSlotUsage } from "./create-class-state";

export interface AtLimitPanelProps {
  usedSlots: number;
  classAllowance: number;
  /** Optional slot where Slice E mounts the extra-class-slots request action/form. */
  requestAction?: ReactNode;
  variant?: "inline" | "page";
}

export function AtLimitPanel({
  usedSlots,
  classAllowance,
  requestAction,
  variant = "inline",
}: AtLimitPanelProps) {
  const usageLabel = formatClassSlotUsage(usedSlots, classAllowance);

  if (variant === "page") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card className="min-w-0">
          <CardHeader className="gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums">
              <Archive aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
              <span>{usageLabel}</span>
            </div>
            <CardTitle className="text-xl">
              <h1>Class slot limit reached</h1>
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              You are using all {classAllowance} of your active class{" "}
              {classAllowance === 1 ? "slot" : "slots"}. Archiving a finished
              class frees a slot right away.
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
          <CardFooter className="flex flex-wrap gap-2">
            <Button asChild variant={requestAction ? "outline" : "default"}>
              <Link to="/classes">Back to classes</Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    );
  }

  return (
    <div
      role="status"
      className="grid min-w-0 gap-2.5 rounded-[var(--radius-outer)] border border-border bg-surface-raised p-4 shadow-raised sm:flex sm:items-center sm:justify-between sm:gap-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <Archive
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-brand-text"
        />
        <div className="grid min-w-0 gap-0.5">
          <p className="text-sm font-semibold text-foreground">
            Class slot limit reached
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Archiving a finished class frees a slot right away so you can create
            another.
          </p>
        </div>
      </div>
      {requestAction && (
        <div
          data-slot="capacity-request-action"
          className="shrink-0"
        >
          {requestAction}
        </div>
      )}
    </div>
  );
}
