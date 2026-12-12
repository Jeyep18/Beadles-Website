import { createContext, useContext } from "react";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";

export const DEMO_BASE_PATH = "/demo";
export const DEMO_REPORT_WATERMARK = "Demo · synthetic records";

/**
 * Present only inside the public /demo runtime. Everything here lives in memory and
 * resets with the page: acknowledgment, PDF notice dismissal and the feedback draft.
 */
export interface DemoSession {
  acknowledged: boolean;
  acknowledge(): void;
  openFeedback(): void;
  /** Leaves the demo with a full page load so the real runtime starts clean. */
  exit(): void;
  pdfNotice: {
    dismissed(): boolean;
    setDismissed(dismissed: boolean): void;
  };
}

export const DemoContext = createContext<DemoSession | null>(null);

export function useDemo(): DemoSession | null {
  return useContext(DemoContext);
}

export function isDemoPath(pathname: string): boolean {
  return pathname === DEMO_BASE_PATH || pathname.startsWith(`${DEMO_BASE_PATH}/`);
}

export function exitDemo() {
  if (!allowAttendanceNavigation()) return;
  // A full load starts the real runtime, which restores any real session untouched.
  window.location.assign("/");
}
