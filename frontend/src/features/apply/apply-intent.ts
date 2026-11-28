const KEY = "beadle.apply-intent";

/** Typed target for /apply registered in router.tsx. */
export const APPLY_PATH = "/apply" as const;

export function setApplyIntent(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* restricted or unavailable storage */
  }
}

export function hasApplyIntent(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function clearApplyIntent(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* restricted or unavailable storage */
  }
}
