import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "rounded-[var(--radius-inner)] bg-secondary motion-safe:animate-pulse",
        className,
      )}
      {...props}
    />
  );
}
