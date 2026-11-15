// In-page navigation warnings supplement beforeunload without persisting draft data.
export function allowAttendanceNavigation() {
  return window.dispatchEvent(
    new Event("beadle-attendance-navigation", { cancelable: true }),
  );
}
