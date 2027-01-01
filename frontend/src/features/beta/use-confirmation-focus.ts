import { useEffect, useRef } from "react";
import type { OperatorConfirmations } from "./use-operator-confirmations";

type OpenConfirmations = Pick<
  OperatorConfirmations,
  "slotConfirm" | "managerEdit" | "appConfirm" | "inFlightRef" | "closeAll"
>;

export function useConfirmationFocus({ slotConfirm, managerEdit, appConfirm, inFlightRef, closeAll }: OpenConfirmations) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const slotCountRef = useRef<HTMLInputElement | null>(null);
  const slotNoteRef = useRef<HTMLTextAreaElement | null>(null);
  const managerLimitRef = useRef<HTMLInputElement | null>(null);
  const appConfirmBoxRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusKey = useRef<string | null>(null);

  const openKey = (slotConfirm ?? managerEdit ?? appConfirm)?.triggerKey ?? null;

  useEffect(() => {
    if (openKey) {
      const field = slotCountRef.current ?? slotNoteRef.current ?? managerLimitRef.current ?? appConfirmBoxRef.current;
      field?.focus();
      return;
    }
    const key = restoreFocusKey.current;
    restoreFocusKey.current = null;
    if (!key) return;
    const buttons = sectionRef.current?.querySelectorAll<HTMLButtonElement>("button[data-trigger-key]") ?? [];
    Array.from(buttons)
      .find((button) => button.dataset.triggerKey === key)
      ?.focus();
  }, [openKey]);

  function cancelConfirmation() {
    if (inFlightRef.current) return;
    restoreFocusKey.current = openKey;
    closeAll();
  }

  return { sectionRef, slotCountRef, slotNoteRef, managerLimitRef, appConfirmBoxRef, cancelConfirmation };
}
