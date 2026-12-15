import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-inner)] text-center leading-snug font-semibold select-none motion-safe:transition-[scale,background-color,border-color,color,box-shadow,opacity] motion-safe:duration-150 motion-safe:ease-[cubic-bezier(0.2,0,0,1)] motion-safe:active:duration-75 motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm can-hover:hover:bg-primary-hover can-hover:hover:shadow-md",
        secondary:
          "bg-secondary text-secondary-foreground can-hover:hover:bg-border",
        outline:
          "border border-border bg-card text-foreground can-hover:hover:bg-secondary",
        ghost:
          "text-foreground can-hover:hover:bg-secondary/80",
        destructive:
          "bg-destructive text-destructive-foreground can-hover:hover:opacity-92",
      },
      size: {
        default: "min-h-11 px-5 py-2 text-sm",
        sm: "min-h-11 px-4 py-1.5 text-xs",
        lg: "min-h-12 px-6 py-2.5 text-sm sm:text-base",
        icon: "size-11 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);
