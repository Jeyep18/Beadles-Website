# Beadles++

Mobile-first, independent attendance web app for Ateneo de Naga University (ADNU) class beadles and students.

Beadles record attendance on their phones, publish confirmed class meetings, log audited mark corrections, and export clean PDF sheets for their course professor. Students can optionally sign in with their `@adnu.edu.ph` Google account to check their own published marks and calendar history without seeing anyone else's record.

Beadles++ is an independent student project by John Francis Espiritu, not an official ADNU system. It runs alongside the existing university attendance process, and the course professor remains responsible for all attendance decisions and final grades.

## Live site and interactive demo

- Live app: https://beadle-app.pages.dev
- Interactive demo (no sign-in needed): https://beadle-app.pages.dev/demo
- Public privacy notice (`2027-01-02` in this branch; `2026-12-31` on the live Dec 31 build): https://beadle-app.pages.dev/privacy
- Feature guide and about: https://beadle-app.pages.dev/guide · https://beadle-app.pages.dev/about

The `/demo` route runs entirely in your browser tab with two fictional sample classes: *Automata 1* (beadle view for roll call, publish, corrections, and watermarked PDF export) and *Software Engineering* (student view showing only your own published marks). Demo edits reset on refresh and are never saved to the server.

## Screenshots

*All screenshots below are captured from `/demo` using fictional sample records.*

### Beadle workflow

| Class roster list | Live roll call draft |
| --- | --- |
| ![Automata 1 class list in Beadles++](docs/screenshots/demo-class-list.png) | ![Mark attendance draft register in Beadles++](docs/screenshots/demo-mark-attendance.png) |

| Attendance report PDF preview | Beadle's own attendance tab |
| --- | --- |
| ![Attendance report PDF preview in Beadles++](docs/screenshots/demo-report-preview.png) | ![My attendance calendar tab in Automata 1](docs/screenshots/demo-my-attendance.png) |

### Student attendance view

![Student attendance calendar view in Software Engineering](docs/screenshots/demo-student-view.png)

## Main features

- **Mobile roll call with private drafts.** Class beadles mark Present, Late, or Absent (plus a reasonless Excused flag on verified absences) in private server-confirmed drafts before publishing. Async meetings record Present and Absent only.
- **Atomic publication and retry safety.** Publishing records the full eligible roster snapshot with operation-ID retries and revision checks so a dropped connection does not create duplicate meetings or silent overwrites.
- **Audited post-publish corrections.** Fixing a published mark requires a short factual reason and records a timestamped revision trail.
- **Controlled roster linking.** Beadles share a 6-character class code or invite link and manually approve each student join request against a stable enrollment row. Student sign-in is optional; declining never counts as an absence.
- **Student-only history and AF review flag.** Linked students see only their own published marks, totals, calendar view, and a review-only AF candidate indicator at 4 or more published absences (including excused absences; late marks do not count).
- **Professor-only PDF exports.** Beadles export attendance reports scoped to the selected published meetings for private delivery to the course professor.
- **Self-service class slots and runtime launch controls.** When self-service access is open, any verified `@adnu.edu.ph` account can confirm the beadle responsibilities once and manage up to 2 active classes by default, archive finished classes to free slots, and request up to 10 slots for John to review on `/operator`. While self-service is closed, manual applications at `/apply` remain the fallback. Database-backed switches update without redeploying, and a daily 08:00 Asia/Manila digest summarizes pending applications, slot requests, feedback, and email issues.

## Tech stack

- **Frontend:** React 19, TypeScript 6, Vite 8, TanStack Router, TanStack Query, Tailwind CSS 4, Radix UI primitives (adapted from shadcn/ui), Motion, Rive
- **Backend and auth:** Supabase (PostgreSQL 17, Google OAuth restricted to `@adnu.edu.ph`, Row-Level Security, SECURITY DEFINER RPCs, Edge Functions, `pg_cron`)
- **Hosting and email:** Cloudflare Pages (`beadle-app`) for static delivery and headers; Resend for operator notifications, feedback delivery, and optional applicant emails (open and click tracking disabled)
- **Testing:** Vitest, Testing Library, PGlite embedded migration tests, Playwright (Chromium E2E, M2/M3, and static Workers routing/header suites), pgTAP, and local Docker PostgreSQL native API/RLS/recovery suites

## How it protects attendance data

Education attendance records are sensitive personal information under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).

- **Pre-entry classmate consent.** Before creating a real class or adding classmates later, the beadle must share the `/privacy` notice, collect affirmative consent from each listed classmate, and record a server-validated consent attestation against the active notice version (`2027-01-02`). Classmates who decline or withdraw stay on the existing class sheet with no penalty.
- **Database-enforced isolation.** PostgreSQL RLS and server RPCs restrict full rosters and unpublished drafts to the class's main beadle, restrict student reads to their own linked published marks, and block non-`@adnu.edu.ph` accounts via the `before_user_created` Auth hook.
- **Data minimization.** Excuse letters, medical notes, and personal explanations are never stored in Beadles++; only a reasonless boolean Excused tag is recorded on verified absences. Attendance data does not persist in offline browser storage.
- **Scheduled automatic deletion.** Real class records stay available during the semester and a 3-month post-semester recovery window, then are purged automatically by `pg_cron` (`beadles-retention-purge`) on the last day of the third calendar month after the semester end month (Asia/Manila). Access requests, class slot requests, and feedback expire after 12 months; retry receipts prune after 14 days.
- **Encrypted off-PC backups and tombstones.** Nightly encrypted backups run in a private GitHub repository (kept for 14 days), with one monthly encrypted copy in John's private storage and restore drills through `backend/scripts/backup/drill.mjs`. Restores reapply early-deletion tombstones and student erasure IDs before traffic resumes.
- **No-account privacy contact.** Any classmate, with or without an account, can request access, correction, consent withdrawal, or erasure directly via `jfrancis.espiritu@gmail.com` as listed at `/privacy`.

## Current status

**Closed beta complete, early access planned for January 2027.**

Verified baseline as of December 2026:
- Live frontend deployed on Cloudflare Pages (`https://beadle-app.pages.dev`, deployment `00ebf7c5`) with the redesigned UI, `/demo`, `/privacy` (`2026-12-31`), `/about`, `/guide`, and `/operator`.
- Supabase project (`beadle-m1-staging`, Free plan) running all 27 ordered migrations, 6 scheduled `pg_cron` jobs, and the `beta-email` Edge Function.
- Public `/demo` is open without sign-in. Beadle applications (`applications_open = false`) and workspace access (`manager_access_open = false`, `app_hold = true`) remain closed, along with self-service activation, class creation and slot requests, pending the January 2027 launch checklist, local rehearsal, and go/no-go review.
- Local Docker load tests (30 concurrent draft saves and 20 concurrent publishes on 50- and 100-student synthetic rosters) passed with worst-case p95 latency of 239.8 ms and zero errors or duplicate rows.

## Run and test locally

Requires Node `24.14.0` and npm `11.9.0`. Dependencies are pinned in one root `package-lock.json` for both workspaces (`frontend/` and `backend/`).

```powershell
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Without backend config, Google sign-in stays intentionally disabled while `/demo` works locally using fictional in-memory seed data. For an authorized environment, copy `frontend/.env.example` to ignored `frontend/.env.local` (public Supabase URL, publishable key, and exact `VITE_APP_ORIGIN` only; never commit secrets or real student records).

```powershell
# Static checks, unit/component/embedded-DB tests, build, and bundle scan
npm run lint
npm run typecheck
npm test
npm run build
npm run check:m4-build

# Browser suites (uses Playwright Chromium against synthetic endpoints)
npm run test:e2e
npm run test:m2-browser
npm run test:m3-browser
npm run test:workers
```

Native PostgreSQL, pgTAP, and isolated restore suites run sequentially against the local Docker Supabase stack and never touch hosted data; see [backend/README.md](backend/README.md) for commands and prerequisites. `npm run deploy:staging` is an external deployment command, not a local check.

## AI assistance note

John Francis Espiritu owns the repository and hosted deployment, operates the service, and made the product, privacy, and release decisions. He directed AI coding assistants, which wrote most of the code, SQL migrations, tests, and documentation.

## Project docs and collaboration

- [PROJECT_PLAN.md](PROJECT_PLAN.md): central workspace map, release plan, and product invariants
- [docs/planning/jan-2027-launch-runbook.md](docs/planning/jan-2027-launch-runbook.md): operational runbook for the January 2027 demo campaign, rehearsal, go/no-go, and launch
- [docs/planning/collaboration-plan.md](docs/planning/collaboration-plan.md): developer ownership, shared-file reservations, Git/PR workflow, and historical notes
- [docs/planning/frontend-integration-contract.md](docs/planning/frontend-integration-contract.md): frontend/backend contract and behavior guarantees
- [frontend/README.md](frontend/README.md) · [backend/README.md](backend/README.md): workspace-specific setup and commands
