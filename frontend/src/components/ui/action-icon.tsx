import { Check, Copy, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function ActionIcon({
  active,
  icon: Icon = Copy,
  className,
}: {
  active: boolean;
  icon?: LucideIcon;
  className?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-3.5 shrink-0 place-items-center", className)}
    >
      <Icon className={cn("action-icon", active && "scale-75 opacity-0")} />
      <Check className={cn("action-icon", !active && "scale-75 opacity-0")} />
    </span>
  );
}
