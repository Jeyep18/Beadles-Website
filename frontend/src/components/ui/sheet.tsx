import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type SheetSide = "responsive" | "responsive-dialog" | "bottom" | "right" | "left";

export function Sheet({ ...props }: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="sheet" {...props} />;
}

export function SheetTrigger({
  ...props
}: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

export function SheetClose({
  ...props
}: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="sheet-close" {...props} />;
}

export function SheetPortal({
  ...props
}: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

export function SheetOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "beadle-overlay fixed inset-0 z-40 bg-black/55 backdrop-blur-sm",
        className,
      )}
      {...props}
    />
  );
}

const sideClasses: Record<SheetSide, string> = {
  responsive:
    "inset-x-0 bottom-0 max-h-[90dvh] w-full rounded-t-[var(--radius-outer)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:inset-y-0 sm:right-0 sm:bottom-auto sm:left-auto sm:h-dvh sm:max-h-dvh sm:max-w-md sm:rounded-none sm:rounded-l-[var(--radius-outer)] sm:pb-6",
  "responsive-dialog":
    "inset-x-0 bottom-0 max-h-[90dvh] w-full rounded-t-[var(--radius-outer)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[min(480px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-outer)] sm:border sm:border-border-subtle sm:pb-6",
  bottom:
    "inset-x-0 bottom-0 mx-auto max-h-[90dvh] w-full max-w-lg rounded-t-[var(--radius-outer)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]",
  right:
    "inset-y-0 right-0 h-dvh w-full max-w-md rounded-l-[var(--radius-outer)]",
  left: "inset-y-0 left-0 h-dvh w-full max-w-md rounded-r-[var(--radius-outer)]",
};

export function SheetContent({
  className,
  children,
  side = "responsive",
  showCloseButton = true,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  side?: SheetSide | undefined;
  showCloseButton?: boolean | undefined;
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "beadle-sheet-content fixed z-50 flex flex-col gap-4 overflow-y-auto overscroll-contain bg-surface-overlay p-5 text-foreground shadow-modal outline-none sm:p-6",
          sideClasses[side],
          className,
        )}
        {...props}
      >
        {(side === "responsive" ||
          side === "responsive-dialog" ||
          side === "bottom") && (
          <div
            aria-hidden="true"
            className={cn(
              "mx-auto -mt-1 h-1 w-10 shrink-0 rounded-full bg-border",
              (side === "responsive" || side === "responsive-dialog") &&
                "sm:hidden",
            )}
          />
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            aria-label="Close"
            className="absolute top-3 right-3 inline-flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-inner)] text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-5" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </SheetPortal>
  );
}

export function SheetHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 pr-10", className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

export function SheetTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-lg leading-snug font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}
