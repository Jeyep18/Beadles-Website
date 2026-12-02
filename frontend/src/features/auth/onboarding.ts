const KEY = "beadle.onboarding-seen";
const MAX_STORED_IDS = 50;

function readSeenIds(key = KEY): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

export function hasSeenOnboarding(userId: string): boolean {
  if (!userId) return false;
  return readSeenIds().includes(userId);
}

export function markOnboardingSeen(userId: string): void {
  record(KEY, userId);
}

function record(key: string, userId: string): void {
  if (!userId) return;
  try {
    const existing = readSeenIds(key).filter((id) => id !== userId);
    const updated = [...existing, userId].slice(-MAX_STORED_IDS);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    /* unavailable storage */
  }
}

export function clearOnboardingSeen(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* unavailable storage */
  }
}

const ANNOUNCEMENT = "beadle.tour-announcement.v1";

export function acknowledgeTour(userId: string): void {
  record(ANNOUNCEMENT, userId);
}

export function shouldAnnounceTour(userId: string): boolean {
  return hasSeenOnboarding(userId) && !readSeenIds(ANNOUNCEMENT).includes(userId);
}

export function resetPreviewTour(userId: string): void {
  for (const key of [KEY, ANNOUNCEMENT]) {
    try {
      localStorage.setItem(key, JSON.stringify(readSeenIds(key).filter(id => id !== userId)));
    } catch { /* unavailable storage */ }
  }
}
