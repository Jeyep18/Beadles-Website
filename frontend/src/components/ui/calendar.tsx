import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, type DayPickerProps } from "react-day-picker";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: DayPickerProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-2", className)}
      classNames={{
        months: "flex flex-col gap-3",
        month: "flex flex-col gap-3",
        month_caption: "relative flex items-center justify-center pt-1",
        caption_label: "text-sm font-semibold tracking-tight",
        nav: "flex items-center justify-between absolute inset-x-0 top-0",
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "size-10 rounded-[var(--radius-inner)]",
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "size-10 rounded-[var(--radius-inner)]",
        ),
        month_grid: "w-full border-collapse",
        weekdays: "grid grid-cols-7",
        weekday:
          "text-center text-xs font-medium text-muted-foreground py-1.5 select-none",
        weeks: "grid gap-1",
        week: "grid grid-cols-7",
        day: "relative flex items-center justify-center p-0 text-center text-sm",
        day_button:
          "inline-flex size-11 w-full items-center justify-center rounded-[var(--radius-inner)] text-sm font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring can-hover:hover:bg-secondary",
        selected: "bg-primary text-primary-foreground",
        today: "ring-1 ring-border font-semibold",
        outside: "text-muted-foreground/50",
        disabled: "opacity-40 pointer-events-none",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft aria-hidden="true" className="size-4" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-4" />
          ),
      }}
      {...props}
    />
  );
}
