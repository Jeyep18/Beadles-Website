export interface TourSceneMeta {
  readonly id: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly caption: string;
  readonly ariaDescription: string;
}

export const tourScenes: readonly TourSceneMeta[] = [
  {
    id: "paper-to-slip",
    eyebrow: "The problem",
    title: "Was I marked present?",
    caption:
      "Follow Kiko’s row from messy paper rosters into one clear Beadles++ slip.",
    ariaDescription:
      "Two overlapping ruled notebook paper attendance sheets with a highlighter sweep and question mark on row seven, Kiko. Row seven lifts cleanly off the paper into a Beadles++ slip while Kiko asks, Was I marked present?",
  },
  {
    id: "roster-link",
    eyebrow: "Class setup",
    title: "One list for your class.",
    caption:
      "Kiko joins with a 6-character code, and the beadle links his request to row 07.",
    ariaDescription:
      "Class code K7P-3QX brings in Kiko’s join request. Clicking Link switches row seven from Unlinked to Linked with a green checkmark.",
  },
  {
    id: "take-roll",
    eyebrow: "During class",
    title: "Take the roll.",
    caption:
      "Marks stay in the beadle’s private draft while class is in session.",
    ariaDescription:
      "During roll call in a private draft, the beadle taps Late for Kiko and Absent with an Excused tag for Sol. Kiko’s October 8 calendar stays empty until published.",
  },
  {
    id: "publish-handoff",
    eyebrow: "Explicit release",
    title: "Publish when it’s ready.",
    caption:
      "Saving keeps drafts private. Only clicking Publish delivers Kiko’s mark.",
    ariaDescription:
      "The beadle clicks Publish on the confirmed draft. After the button turns to Published, a signal travels to Kiko’s October 8 calendar and reveals his Late mark.",
  },
  {
    id: "own-record",
    eyebrow: "Student view",
    title: "Check your own record.",
    caption:
      "Kiko sees only his own published mark, meeting details, and the beadle’s contact.",
    ariaDescription:
      "Tapping Thursday October 8 on Kiko’s calendar opens his own Design Studio Late record and lets him copy details to message the beadle.",
  },
  {
    id: "correction-report",
    eyebrow: "Audit & export",
    title: "Correct a mark. Keep its history.",
    caption:
      "Every fix keeps its dated revision and flows straight into a clean PDF report.",
    ariaDescription:
      "Clicking Correct strikes through October 8 Late and logs October 9 revision 2 as Present with reason Arrival time verified, updating the PDF attendance report beside cheering Kiko.",
  },
];

export const sceneTitles: readonly string[] = tourScenes.map(
  (scene) => scene.title,
);
