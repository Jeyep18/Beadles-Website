import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

// The indicator moves between controls. Labels and focus rings stay put.
export function SelectionIndicator({
  group,
  className,
}: {
  group: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      {...(reduced ? {} : { layoutId: group })}
      initial={false}
      transition={{ type: "spring", duration: 0.3, bounce: 0 }}
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-card shadow-xs",
        className,
      )}
    />
  );
}
