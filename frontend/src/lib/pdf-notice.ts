import { PDF_NOTICE_VERSION } from "@/features/classes/model";

const MAX_STORED_NOTICE_IDS = 50;

export function pdfNoticeStorageKey(
  version: string = PDF_NOTICE_VERSION,
): string {
  return `beadle.pdf-notice-dismissed.${version}`;
}

function readDismissedUserIds(version: string = PDF_NOTICE_VERSION): string[] {
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem(pdfNoticeStorageKey(version)) ?? "[]",
    );
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is string => typeof item === "string" && item.length > 0,
    );
  } catch {
    return [];
  }
}

export function hasDismissedPdfNotice(
  userId: string,
  version: string = PDF_NOTICE_VERSION,
): boolean {
  if (!userId) return false;
  return readDismissedUserIds(version).includes(userId);
}

export function dismissPdfNotice(
  userId: string,
  version: string = PDF_NOTICE_VERSION,
): void {
  if (!userId) return;
  try {
    const key = pdfNoticeStorageKey(version);
    const existing = readDismissedUserIds(version).filter((id) => id !== userId);
    const updated = [...existing, userId].slice(-MAX_STORED_NOTICE_IDS);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    /* unavailable storage */
  }
}

export function resetPdfNoticeDismissal(
  userId?: string,
  version: string = PDF_NOTICE_VERSION,
): void {
  try {
    const key = pdfNoticeStorageKey(version);
    if (!userId) {
      localStorage.removeItem(key);
      return;
    }
    const remaining = readDismissedUserIds(version).filter(
      (id) => id !== userId,
    );
    localStorage.setItem(key, JSON.stringify(remaining));
  } catch {
    /* unavailable storage */
  }
}
