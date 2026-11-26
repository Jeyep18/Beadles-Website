// Adapted from the shadcn/ui new-york Alert, MIT licensed.
import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const variants = cva("relative w-full rounded-md border px-4 py-3 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-background text-foreground",
      destructive: "border-destructive bg-absent-surface text-destructive",
    },
  },
  defaultVariants: { variant: "default" },
});
export function Alert({
  className,
  variant,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof variants>) {
  return (
    <div
      role="status"
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
}
export function AlertTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2 className={cn("mb-1 text-base font-semibold", className)} {...props} />
  );
}
export function AlertDescription({
  className,
  ...props
}: ComponentProps<"div">) {
  return <div className={cn("leading-relaxed", className)} {...props} />;
}
