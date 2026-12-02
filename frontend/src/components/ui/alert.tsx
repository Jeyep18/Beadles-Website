// Adapted from the shadcn/ui new-york Alert, MIT licensed.
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = cva(
  "relative w-full rounded-[var(--radius-outer)] border px-4 py-3.5 text-sm [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-border bg-surface-raised text-foreground",
        destructive: "border-absent/30 bg-absent-surface text-absent",
        warning: "border-late/35 bg-late-surface text-late",
        success: "border-present/30 bg-present-surface text-present",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Alert({
  className,
  variant,
  role = "status",
  ...props
}: ComponentProps<"div"> & VariantProps<typeof variants>) {
  return (
    <div
      data-slot="alert"
      role={role}
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      data-slot="alert-title"
      className={cn("mb-1 text-base leading-snug font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-sm leading-relaxed", className)}
      {...props}
    />
  );
}
