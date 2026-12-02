import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full text-center leading-snug font-semibold select-none motion-safe:transition-[transform,background-color,border-color,color,box-shadow,opacity] motion-safe:duration-150 motion-safe:ease-[var(--ease-out-quad)] motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.18),0_1px_2px_oklch(0_0_0/0.12)] can-hover:hover:bg-primary-hover can-hover:hover:shadow-[inset_0_1px_0_oklch(1_0_0/0.22),0_4px_14px_-2px_color-mix(in_oklch,var(--primary)_45%,transparent)]",
        secondary:
          "border border-border/80 bg-secondary text-secondary-foreground can-hover:hover:bg-accent",
        outline:
          "border border-border/85 bg-card/90 text-foreground shadow-2xs can-hover:hover:bg-secondary can-hover:hover:border-border",
        ghost:
          "text-foreground can-hover:hover:bg-secondary/80",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.16)] can-hover:hover:opacity-92",
      },
      size: {
        default: "min-h-11 px-5 py-2 text-sm",
        sm: "min-h-11 px-4 py-1.5 text-xs",
        lg: "min-h-12 px-6 py-2.5 text-sm sm:text-base",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);
