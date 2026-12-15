import { useEffect, useState } from "react";

// Each successful action starts a fresh feedback window, even on rapid repeats.
export function useActionFeedback() {
  const [sequence, setSequence] = useState(0);
  useEffect(() => {
    if (!sequence) return;
    const timer = window.setTimeout(() => setSequence(0), 2000);
    return () => window.clearTimeout(timer);
  }, [sequence]);

  function showFeedback(success: boolean) {
    setSequence((current) => (success ? current + 1 : 0));
  }
  return [sequence > 0, showFeedback] as const;
}
