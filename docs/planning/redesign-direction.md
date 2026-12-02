# Frontend Redesign Direction: B · Utility

## Decision Summary

The Beadle WebApp frontend redesign adopts **Direction B · Utility** across the entire application, paired with full light and dark mode support and a **login-first** public landing page at `/`.

## Chosen System (Direction B · Utility)

- **Color palette (OKLCH, `--brand-h: 258` cobalt `#3461f5`)**:
  - **Light mode**: Crisp cool-neutral canvas (`oklch(0.968 0.004 250)` / `#f7f8fa`), elevated white cards (`oklch(1 0 0)`), dark slate ink (`oklch(0.195 0.012 250)`), vivid cobalt primary (`oklch(0.535 0.215 258)`), and high-contrast solid semantic attendance fills (`--present`, `--absent`, `--late`) with matching light surface tints (`--present-surface`, `--absent-surface`, `--late-surface`).
  - **Dark mode**: Deep slate canvas (`oklch(0.145 0.008 250)` / `#13151b`), stepped raised and overlay surfaces (`oklch(0.215 0.01 250)` / `oklch(0.248 0.012 250)`), white hairline ring elevation (`0 0 0 1px oklch(1 0 0 / 0.09)`), legible cobalt (`oklch(0.575 0.205 258)`), and darkened semantic surfaces with bright text/solid pill ink (`--present-ink`, `--absent-ink`, `--late-ink`) so contrast holds in dim lecture halls.
  - **Theme switching**: Managed via `frontend/src/lib/theme.ts` (`system` | `light` | `dark` stored under `"beadle-theme"`), toggling `.dark` on `<html>` and `<meta name="theme-color">` (`#f7f8fa` / `#13151b`) without inline scripts (preserving CSP `script-src 'self'`) and without remounting React components.
- **Typography**: Self-hosted `Geist Variable` via `@fontsource-variable/geist` (`@fontsource-variable/inter` removed) with `tabular-nums` for counts, dates, and times.
- **Geometry & elevation**: `14px` outer card/sheet radius (`--radius-outer`), `9px` inner control/input radius (`--radius-inner`), `999px` pill badges (`--radius-pill`), `44px` minimum mobile touch targets (`min-h-11`), `16px` input font size to prevent iOS Safari zoom, solid-fill P/A/L pills paired with text/icon indicators (never color alone), and zero motion delay on attendance marking.

## Rejected Directions

- **Direction A · Ledger** (`Inter Variable`, ink-green `--brand-h: 164`, `8px` / `4px` radii, flat hairline rows): Achieved high vertical density, but offered lower visual contrast between interactive P/A/L controls and passive row backgrounds during rapid phone roll call and felt flatter in dark mode.
- **Direction C · Editorial** (`Georgia` display + `Inter Variable` body, warm campus stone + terracotta `--brand-h: 34`, `20px` / `14px` radii, full-width stacked P/A/L rows): Provided warm editorial storytelling, but tall card geometry reduced visible roster rows above the fold on mobile during active attendance recording.

## Landing Page Requirement (Login-First)

- Users visiting `/` see the **Sign in with Google (`@adnu.edu.ph`)** card immediately above the fold on mobile alongside a synthetic sample register preview, Messenger in-app browser instructions, and the public `/help#privacy` notice (accessible without signing in).
- Post-sign-in role verification and onboarding continue to preserve existing auth boundaries, class isolation, and draft/publication guarantees.
