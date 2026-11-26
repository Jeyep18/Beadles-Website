import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex w-fit max-w-full shrink-0 items-center justify-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-left text-xs leading-tight font-semibold whitespace-normal [&>svg]:pointer-events-none [&>svg]:size-3 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border border-border bg-card text-foreground",
        destructive: "border border-absent/25 bg-absent-surface text-absent",
        brand: "bg-brand-tint text-brand-text",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof variants>) {
  return (
    <span
      data-slot="badge"
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
}
