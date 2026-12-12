import { useEffect } from "react";
import { useDemo } from "@/features/demo/demo-context";

/**
 * Sets a specific tab title for a page whose name depends on loaded data.
 * Runs after the app shell's generic title (a layout effect), so it wins.
 */
export function usePageTitle(title: string | null) {
  const demo = useDemo();
  useEffect(() => {
    if (!title) return;
    document.title = `${demo ? "Demo · " : ""}${title} | Beadles++`;
  }, [title, demo]);
}
