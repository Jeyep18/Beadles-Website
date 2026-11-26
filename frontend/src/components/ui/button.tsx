// Adapted from the shadcn/ui new-york Button, MIT licensed.
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-center text-base leading-snug font-semibold motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
        outline: "border border-input bg-card hover:bg-accent active:bg-muted",
        ghost: "text-primary hover:bg-accent active:bg-muted",
        destructive: "border border-destructive bg-card text-destructive hover:bg-absent-surface",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  className,
  variant,
  asChild = false,
  type = "button",
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(variants({ variant }), className)}
      {...(!asChild ? { type } : {})}
      {...props}
    />
  );
}
