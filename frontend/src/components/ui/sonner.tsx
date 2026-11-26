import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "@/lib/theme";

export function Toaster({ style, toastOptions, ...props }: ToasterProps) {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme}
      position="top-center"
      style={
        {
          "--normal-bg": "var(--surface-overlay)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius-outer)",
          ...style,
        } as CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        className: toastOptions?.className ?? "shadow-modal",
      }}
      {...props}
    />
  );
}
