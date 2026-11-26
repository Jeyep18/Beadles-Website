const KEY = "beadle.onboarding-seen";
const MAX_STORED_IDS = 50;

function readSeenIds(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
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
  if (!userId) return;
  try {
    const existing = readSeenIds().filter((id) => id !== userId);
    const updated = [...existing, userId].slice(-MAX_STORED_IDS);
    localStorage.setItem(KEY, JSON.stringify(updated));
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
