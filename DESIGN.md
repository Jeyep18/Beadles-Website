# Beadles++ design guide

**Proposal for frontend review · 14 December 2026**

Based on local checkout `1d03ac1` with existing working changes. The audit describes the current UI. The design choices below are recommendations for the next iteration.

Beadles should be able to mark a class with one thumb and know whether their work is safe. Students should be able to answer “Was I marked present?” without asking the beadle. Show that relationship on the first screen.

## Recommended direction

Keep the cobalt, Geist, and the penguin. Make the **attendance register** the recognizable visual element across the site. Use the same name alignment, date format, status symbols and restrained color in the landing example, editor and student history. Let the mascot explain an unfamiliar step in the tour. Give the roster that space during class.

Start with the editor at 320px, then redesign the landing page around a single example. The editor has a reproducible readability issue. The landing page offers the largest opportunity to explain the product.

The existing [Utility direction](docs/planning/redesign-direction.md) describes a login-first home page. The current [landing page](frontend/src/app/landing-page.tsx) leads with **Try the demo**. Preserve that hierarchy for this proposal. The [integration contract](docs/planning/frontend-integration-contract.md) governs behavior and the [project plan](PROJECT_PLAN.md) governs ownership and release decisions.

## Review of the current design

Paths below are relative to [frontend/src](frontend/src). Severity reflects the observed effect. These are design findings, not a release decision.

### Readability and touch

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `features/attendance/editor.tsx:344` | With Undo visible at 320px, the saved message needed 205px in a 194px slot. “Manila time” was clipped. | Keep “Draft saved” first and allow the timestamp to wrap as a unit. Reserve Undo space across states. | A beadle can check the full save time without opening another view. |
| Medium | `features/student/student-calendar.tsx:149`, `:202` | At 375px, meeting buttons measured 41px wide. The minimum height alone cannot guarantee a square target. | Recover space from the calendar's side padding before shrinking the gap. Keep a full-width list of dated meetings available on narrow layouts. | Adjacent dates are easier to select. Seven 44px targets with six 4px gaps require 332px of usable width. |

### Hierarchy and space

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `app/landing-page.tsx:426`, `:429`, `:494` | The centered hero takes up to 42rem with a further 5rem desktop gap. At 1280 × 800 no register row was visible. At 390 × 844 only the top of the example appeared. | Put the example beside the introduction on wide screens and directly under the demo action on phones. Remove the viewport-height minimum. | Visitors can see what a published mark looks like before committing to the tour. |
| Medium | `app/app-shell.tsx:328`, `features/attendance/editor.tsx:328` | Demo navigation and the feedback prompt occupied about 114px before the sticky editor. At 320px the stacked controls extended to about 245px while scrolling. | Retain the feedback region and labeled action. On compact screens remove the repeated question and use a single compact row for demo identity and feedback where space permits. | More names remain visible while marking. Keep the measured header offset so the toolbar clears it. |
| Low | `features/demo/demo-entry.tsx:81` | At 360px two unequal pill buttons wrap onto separate lines, with Back first and the disabled continuation below. | Use one full-width primary action immediately after the acknowledgment and a quiet Back action below. Match keyboard and visual order. | Checking the box clearly enables the next step. |
| Low | `features/student/student-dashboard.tsx:84` | Four separately elevated figures share equal space above the calendar. | Group the percentage and meetings held on one line, with absences and lates directly below. Let labels wrap. | A student reaches individual dates sooner and can interpret the percentage in context. |

## Screen designs

### Public home

On desktop, divide the existing content width roughly 45/55 between copy and a synthetic published register. Align their vertical centers. On phones, use a single left-aligned column with 16px gutters and a full-width demo button. Keep the header light enough to scan. Preserve Privacy, theme controls and the existing application and sign-in states.

| Position | Proposed content |
| --- | --- |
| Heading | **Take attendance. Check your mark.** |
| Supporting copy | Beadles can mark a class and export a PDF. Students can check their own attendance once it’s published. |
| Primary action | **Try the demo** with “No sign-in needed” directly below |
| Example | “Sample class · Nov 6” with three fictional rows and a Published label. Follow one row into a student view showing only that student's date and mark. |
| Secondary actions | Use one consistent application label wherever the same state is shown. Keep Sign in easy to find for returning users. Keep the independent, optional ADNU disclosure visible. |

Reuse the existing register preview. Give static marks a label and symbol instead of button styling. Keep the PDF report mockup and correction explanation in the next section. Label response counts as demo feedback and keep ratings private. Avoid duplicating the entire register farther down the page.

### Demo and classes

Keep the centered step meter, text above the illustration, Skip, Back and Next. Use the same fictional student through the explanation and preview. Preserve the acknowledgment about fictional records, reset behavior and saved feedback. Skip may bypass the story only.

Keep Managing and Enrolled visible as separate groups. Align class titles and metadata consistently. Show the schedule for managed classes and the student's own attendance summary for enrolled classes. Keep the whole class card operable by keyboard. Distinguish an empty class list from a search with no matches.

### Beadle editor

Use one continuous register with subtle row dividers. Keep names on the left and Absent and Late in consistent columns on the right. Show the current mark below the name. For long names, wrap before shrinking the controls. At narrow widths move the controls to a second line when necessary.

Keep the existing default Present behavior. A selected exception gets a solid control, a lightly tinted row and a written mark. Preserve pressed semantics, Undo and the running totals. Selecting an exception must never look like successful publication.

| State | Visual treatment |
| --- | --- |
| Unsaved or saving | Persistent text near the totals. Keep the roster usable whenever the existing state allows it. |
| Draft saved | Show the saved time and timezone. Keep the Draft label visible. |
| Disconnected | Keep the warning in the reading order and visible near the work. Offline edits stay in this tab and can be lost on close or reload. |
| Conflict or failure | Show the specific problem and only the recovery actions the existing flow allows. Preserve revision checks and retry semantics. |
| Published or corrected | Show the published state and applicable correction context. Keep the existing review step, audit history and separate excuse treatment. |

### Student history

Lead with the selected class and term. Group the summary above the calendar. Keep the shape legend, written accessible date labels and meeting detail sheet. At widths where the grid cannot fit comfortably, keep the existing meeting list (`features/student/student-dashboard.tsx:555`) close to the calendar and make the option to see all entries easy to find. Preserve the distinction between a cancelled meeting, an absence and a date with no meeting. Show only the student's own published record.

## Visual system

Use [styles.css](frontend/src/styles.css) as the source of token values and the [shared UI components](frontend/src/components/ui) for controls. Keep the current React and Tailwind setup. No new font, animation package or theme is needed.

| Element | Design rule |
| --- | --- |
| Color | Keep `--brand-h: 258`. Use `--primary` for the main action, `--brand-text` for links, and `--foreground` for names. Reserve green, red and amber for meaningful states. Pair every mark with a label or distinct symbol. |
| Themes | Use `--background`, `--card`, `--surface-raised` and semantic mark tokens in both themes. Use the existing dark values directly. Avoid placing translucent surfaces over roster text. |
| Type | Geist Variable with system fallback. Proposed display 2.25–3.5rem at 1.06 leading and −0.03em tracking. Page title 1.5rem/1.2. Body and form fields 1rem/1.5. Roster names 0.9375rem/1.35 medium. Metadata 0.8125rem/1.4. Use tabular figures for counts, dates and times. |
| Spacing | Use 4, 8, 12, 16, 24 and 32px steps. Start with 8px between related controls, 16px inside sections and 24px between tasks. Let text growth expand the layout. |
| Surfaces | Keep 18px outer and 12px inner radii. For concentric edges that pair fits a 6px inset. Prefer flat rows inside a group. Use dividers for structure and a shadow for floating controls. |
| Icons | Reuse Lucide and `currentColor`. Match 1.5px strokes to regular text and 2px to semibold. Label icon-only actions. Keep focus rings clear of clipping. |
| Interaction | Aim for 44 × 44 CSS px touch targets. Show press feedback on pointer-down and commit on activation. Use immediate tint for repeated marks. Reserve 0.96 press scale for occasional buttons. Keep keyboard feedback immediate. |
| Motion | No stagger on roster rows. Use 150ms or less for repeated color changes. For occasional sheets use a 200ms ease-out from the opening edge and a softer exit along the same path. Let users reverse transitions. Reduced motion uses an immediate change or opacity only. |

## How to evaluate the redesign

1. At 390 × 844 and 1280 × 800 with default text, check that the demo action and at least one labeled sample mark are visible without scrolling. At 200% text size, prioritize complete content and reachable controls over fitting the first screen.
2. At 320, 375, 768 and 1440px, test both themes with long names, large totals and translated browser date formats. Check for horizontal overflow, clipped save messages, obscured focus and the last row behind sticky actions.
3. Mark Absent, switch to Late, undo and review. Check the selected label, totals, save state and focus after each step. Exercise disconnected, conflict, retry, publish and correction states with synthetic fixtures.
4. Navigate the tour, acknowledgment, class filters, calendar and sheets by keyboard. Check focus return, Escape, touch targets, reduced motion and screen-reader announcements. Target 4.5:1 contrast for normal text and 3:1 for large text and essential control boundaries.
5. Keep [demo browser coverage](frontend/tests/e2e/demo.spec.ts) and [UI tests](frontend/tests/ui.test.tsx) aligned with the approved design. Confirm sticky controls, keyboard clearance and safe areas on actual phones separately.

**Review evidence.** Local Chrome viewed the home page at 390 × 844 and 1280 × 800, the dark tour at 375 × 740, the 360px acknowledgment, and synthetic class, calendar and draft views at 375px. The 320px draft check included scrolling and a saved mark with Undo visible. External requests were blocked. Reduced motion was enabled. The local preview switcher and unavailable sign-in were excluded from product findings.

**Not verified.** Normal-speed or 10% motion playback, exhaustive hover, focus, loading, error and empty states, contrast measurements, assistive technology, physical devices, hosted services and authenticated workflows. No feedback was sent. The proposed layouts have not been implemented or tested.

**UI polish verdict for inspected states only — Approve with changes.** Address the narrow-screen status and date targets first. This review does not grant release approval.
