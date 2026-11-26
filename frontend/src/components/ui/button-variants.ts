import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-inner)] text-center leading-snug font-semibold select-none motion-safe:transition-[transform,background-color,border-color,color,opacity] motion-safe:duration-150 motion-safe:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground can-hover:hover:bg-primary-hover",
        secondary:
          "border border-border bg-secondary text-secondary-foreground can-hover:hover:bg-accent",
        outline:
          "border border-border bg-card text-foreground shadow-2xs can-hover:hover:bg-secondary",
        ghost: "text-foreground can-hover:hover:bg-secondary",
        destructive:
          "bg-destructive text-destructive-foreground can-hover:hover:opacity-90",
      },
      size: {
        default: "min-h-11 px-4 py-2 text-sm",
        sm: "min-h-11 px-3 py-1.5 text-xs",
        lg: "min-h-12 px-5 py-2.5 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);
