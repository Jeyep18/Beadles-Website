import { useEffect } from "react";

export function useLeaveWarning(unconfirmed: boolean) {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unconfirmed) event.preventDefault();
    };
    const navigate = (event: Event) => {
      if (
        unconfirmed &&
        !window.confirm(
          "Leave this attendance page? Unsaved or unconfirmed changes may be lost.",
        )
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("beadle-attendance-navigation", navigate);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("beadle-attendance-navigation", navigate);
    };
  }, [unconfirmed]);
}
