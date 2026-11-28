const KEY = "beadle.beta-review";
export const BETA_REVIEW_PREFIX = "/beta-review/";

export function isApplicationId(value: string) {
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function setReviewIntent(applicationId: string) {
  try {
    sessionStorage.setItem(KEY, applicationId);
  } catch {
    // The original review link remains usable if browser storage is restricted.
  }
}

export function clearReviewIntent() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Browser storage may be restricted.
  }
}

export function readReviewIntent() {
  try {
    const id = sessionStorage.getItem(KEY);
    return id && isApplicationId(id) ? id : null;
  } catch {
    return null;
  }
}
