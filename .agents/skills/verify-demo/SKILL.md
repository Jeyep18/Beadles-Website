---
name: verify-demo
description: Verify the Beadles++ demo in a real browser and collect screenshots. Use after changing a screen, the attendance flow or the demo, or when asked for before/after evidence.
---

1. From the repository root run `npm run verify:demo`. It builds the app and starts its own servers, with no backend configured. Playwright needs installed Chrome. Done when the command exits; on a non-zero exit, diagnose from the failing test's `error-context.md`, or from the command output if the build or a server never started.
2. Open every PNG in the four folders under `frontend/test-results/verify/`, and `beadle-7-report.pdf` in the two demo folders. The tests check behaviour; you check appearance: clipped or overlapping content, unreadable text, missing data, wrong state. The "Preview:" badge on failure screens comes from the development server. Done when each file has been viewed.
3. Report the pass/fail counts, what you saw in the screens your change affects, and links to those images. Name what this leaves unproven: hosted database access rules, real sign-in and physical phones.

This command replaces the previous run's screenshots, and the other browser suites delete them. Run this one last. For before/after evidence, copy the "before" folder outside the repository before the second run.

When a flow changes on purpose, update its spec in `frontend/tests/verify/` in the same change.
