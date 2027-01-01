# Frontend integration contract

The M1–M4 contract remains the baseline. V2 adds the local routes and commands below. Use with the [collaboration plan](collaboration-plan.md). John owns behavior/API changes; the collaborator owns presentation. Test mismatches against actual code and resolve them together before changing this contract. Do not copy internal privileged implementation calls into the frontend.

## Early-access applications

The landing page, `/about` and `/apply` are public. They read `public.launch_status()`. When `activation_open` is `true`, the landing page and `/about` lead with **Start managing classes** (linking to `/apply`, which handles sign-in and return). On `/apply`, signed-out `@adnu.edu.ph` visitors sign in to manage classes without an application, and signed-in accounts without a manager row are directed to confirm beadle responsibilities once and create a class (or see the active-manager, at-limit, or creation-paused state).

When `activation_open` is `false`, `/apply` keeps the manual application flow and reads the boolean `beadle_applications_open` RPC before showing sign-in for a new application or the submission form. An unavailable status prevents new applications, and landing/`/about` keep the neutral wording while launch status is loading or failed. Signed-in applicants can still see existing requests.

When `manager_access_open` is `false`, paused managers with a stored approved application continue to see their stored approved decision with the paused banner, while paused managers without an approved application see the paused message without being asked to apply again. Suspended managers (`pilot_beadles.enabled = false`) always see the neutral suspended/unavailable message rather than an application form or active access.

Intake starts closed. The existing `m2_command` submission action checks the setting before inserting a new application. Existing operation receipts can still confirm earlier submissions. Manual approval and the separate manager access setting keep their existing behavior. The owner opens or closes intake from the privileged SQL console using `private.set_launch_state(...)` (and self-service switches using `private.set_class_capacity_controls(...)`). Use the early-access build with `VITE_LAUNCH_HOLD=false` for public workspace access. The separate launch hold still pauses the workspace when enabled.

## Public demo (/demo)

`/demo` and `/demo/*` are public and need no sign-in. `main.tsx` selects the demo before session restore, invite capture or the dev preview and lazy-loads `features/demo/demo-runtime`. The demo has its own query cache, `AuthController` and `/demo` basepath router. It uses the shared in-memory engine in `lib/synthetic-workspace.ts`, which the dev preview also uses, with the fixed fictional seed in `features/demo/demo-seed.ts`. Each page load reseeds. The demo never reads or writes the Supabase session or browser storage. Its acknowledgment and PDF-notice dismissal stay in memory, and Exit demo does a full load of `/`. The gateway enforces the student limits (own published records only, no drafts) and allows only the class commands in `DEMO_CLASS_ACTIONS`. Demo PDFs print `Demo · synthetic records` and the meeting revision.

Demo feedback is the only persistent write. It goes through a separate anonymous client (no session persistence) to `public.submit_demo_feedback(p_input)`, which only `anon` can call. Input is exactly `submission_id`, `rating` (1–5 or null), `comment` (up to 500 characters or null; at least one of the two is required) and `notice_version`. A repeated `submission_id` with the same input returns the original result; with different input it is rejected. Limits: 3 accepted per hashed visitor per Manila day, from `cf-connecting-ip` only (IPv6 grouped by /64; `x-forwarded-for` is never trusted, per `20261212120000_public_launch_hardening.sql`), and 300 per rolling 24 hours site-wide. Responses are stored in `private.demo_feedback`, separate from beta feedback. Each accepted response also queues one `demo_feedback` email to the operator address in `private.beta_settings` through the existing beta email queue and `beta-email` function, with no reply-to and only the rating, comment and time. At most `daily_email_limit` (25) are queued per rolling 24 hours; later responses are stored and counted but not emailed. `public.demo_feedback_metrics()` (anon and authenticated) returns only `{responses}` for the landing page's "Demo feedback" section; ratings stay private (`20261212120000_public_launch_hardening.sql`). Rows are deleted after 12 months by the `beadles-demo-feedback-purge` job in `backend/supabase/retention-cron.sql` and on each submission. To review comments, run this in the privileged SQL console: `select created_at, rating, comment from private.demo_feedback order by created_at desc;`. After the hosted migration, confirm which IP header the hosted API actually passes.

## V2 attendance and class management

The authenticated routes are `/access` (Attendance), `/access/classes` (class list, joins and selected-class management), and `/access/account` (verified university email, account reference, Privacy and sign-out). Class selection belongs to the current URL and is resolved only from the signed-in user's authorized classes. Route changes and class switches use the existing draft navigation guard. Successful invitation sign-in leads to Classes with the saved invitation intent.

`classes` adds `archived_at` and `revision`. `enrollments` exposes the existing `eligible_from` and `eligible_until` to its currently authorized readers. After the capacity migration, the pilot permits 23 active classes and one active managed class per approved beadle. Archived classes remain available to authorized readers. Their previous slots can be assigned to new active classes.

The existing `m2_command` adds the following actions. Each uses the existing operation receipt, write limits and audit trail. Class revisions protect class edits and archival. Roster revisions protect edits to stable enrollments and invalidate affected attendance drafts.

| Action | Input besides `operation_id` |
| --- | --- |
| `edit_class` | `class_id`, `revision`, `title`, `code`, `section`, `term` |
| `archive_class` | `class_id`, `revision` |
| `rename_enrollment` | `class_id`, `enrollment_id`, `roster_revision`, `roster_name` |
| `end_enrollment` | `class_id`, `enrollment_id`, `roster_revision`, `eligible_until`, `reason` |

The last eligible date is inclusive in the class timezone. Ending an enrollment preserves the account link and published history. An ended entry cannot accept a new account link after that date. Archive is available after draft meetings are published or cancelled. The archive transaction revokes outstanding invitations and closes pending requests. Archived attendance and roster are read-only and existing published records and corrections remain available according to the same class roles. Permanent removal follows the separate retention and deletion process.

## Runtime and boundaries

React 19, strict TypeScript, Vite, TanStack Router/Query, Tailwind 4 and selected local controls are already installed and pinned. `package.json` and `package-lock.json` are the version authority. Do not replace the stack or install a parallel auth/state system for a redesign. React Hook Form/Zod and other later plan suggestions are not automatically installed or required. Existing semantic forms can be restyled.

`frontend/src/main.tsx` supplies the auth/class/attendance contexts and query client. `frontend/src/app/router.tsx` defines the authenticated workspace routes above and the public routes `/`, `/auth/callback`, and `/help`. Route changes require coordinated changes to `frontend/public/_redirects`, callback policy, navigation-loss protection and browser/Workers tests. Preserve `frontend/public/_headers` security/cache policy. No wildcard HTML fallback for missing JavaScript.

Use the Supabase client through the existing gateways. Browser configuration contains only the public project URL/publishable key and exact origin. No service-role key, direct database credential, Google secret, hosted test account or real roster is needed to build a presentation component. Backend authorization remains authoritative even when UI controls are hidden.

## Code map and ownership

| Existing file | Responsibility to preserve |
| --- | --- |
| `frontend/src/features/auth/{controller,gateway,policy}.ts`, `context.tsx` | Google eligibility, auth generation, cache clearing, temporary verification pause and definitive rejection |
| `frontend/src/features/classes/{gateway,policy,invite-intent}.ts`, `context.ts` | Class projection/commands, roster review, private bounded invitation intent |
| `frontend/src/features/classes/workspace.tsx` | Existing class setup/join/review/role switching UI with behavior mixed in; reserve edits |
| `frontend/src/features/attendance/model.ts` | Meeting/Draft/Marks/history/contact shapes, observed arrival, local date/time and issue text |
| `frontend/src/features/attendance/reducer.ts` | Single draft state owner, selection, mark/clear/undo, confirmed/restore actions |
| `frontend/src/features/attendance/use-command.ts` | Operation identity, busy/uncertain states, exact retry and connection/auth pause |
| `frontend/src/features/attendance/use-attendance-draft.ts` (with `use-draft-check.ts` and `use-leave-warning.ts`) | Draft lifecycle, debounce, reconnect revision checks, publish review and loss guards; reserve edits |
| `frontend/src/features/attendance/editor.tsx` | Attendance editor display |
| `frontend/src/features/attendance/workspace.tsx` | Session/history/correction/contact/eligibility UI and query lifetime; reserve edits |
| `frontend/src/features/attendance/navigation.ts`, `frontend/src/app/app-shell.tsx` | In-app/Back/leave guard |

Presentation extraction is allowed within an agreed slice. Keep one reducer and one save/publish pathway. Preserve stable component identity: theme changes, refetches or same-account auth refreshes must not remount and discard a dirty editor. Do not move attendance state into localStorage, IndexedDB, persisted Query cache, service workers or an offline queue.

## Client interfaces

Import real types rather than copying divergent interfaces into another app:

```typescript
// src/features/classes/gateway.ts
interface ClassesGateway {
  load(userId: string): Promise<WorkspaceData>;
  command(action: CommandAction, input: Record<string, unknown>,
    operationId: string): Promise<CommandResult>;
}
// src/features/attendance/gateway.ts
interface AttendanceGateway {
  load(classId: string): Promise<AttendanceData>;
  command(action: Action, input: Record<string, unknown>,
    operationId: string): Promise<CommandResult>;
}
```

`CommandResult` above refers to the separate module-local type in each gateway. Attendance result has a required `id` and optional `session`/`draft`; it is not itself a full workspace. Use current invalidation/readback logic after confirmation. Classes return their own optional id/ids/state/revision/expiry fields. Client `userId` scopes queries; it cannot select an arbitrary server actor.

The original class actions are `create_class`, `add_roster`, `create_invite`, `revoke_invite`, `request_join`, and `review_join`. Keep exact payload fields from the existing callers and `20261114100921_m2_classes_and_joining.sql`; do not guess a new REST endpoint. Class loading also activates eligible operator permission through `activate_pilot_permission`; university login alone grants no class creation.

Attendance loading calls `m3_workspace({p_class: classId})`. `AttendanceData` contains `serverTime`, `sessions`, `drafts`, `records`, `corrections`, `snapshots`, `contact`, `rosterRevision` and `enrollments`. This is a role-filtered projection: a student must not be given a fabricated full roster for design convenience. Query keys include user and class. Logout/account changes clear private data and old responses must not repopulate it.

Attendance commands call `m3_command({p_action, p_input})`. The gateway appends `operation_id` to the input. Every command includes `class_id` in its input:

| Action | Other input fields |
| --- | --- |
| `create_session` | `local_date`, `scheduled_time`, `duration_minutes` |
| `save_draft` | `session_id`, `revision`, `draft_revision`, `roster_revision`, `marks` |
| `publish` | Same as save plus `roster_checked: true` after explicit user confirmation |
| `reconcile_draft` | `session_id`, `revision`, `draft_revision` |
| `correct` | `session_id`, `revision`, `enrollment_id`, `mark`, `reason` |
| `cancel` | `session_id`, `revision`, `reason` |
| `set_contact` | `revision`, `contact`, `approved: true` after approval |
| `set_eligibility` | `enrollment_id`, `roster_revision`, `eligible_from`, `eligible_until`, `reason` |

For save/publish, `revision` is the confirmed draft's `base_revision`, `draft_revision` is its draft revision and `roster_revision` is its roster revision. They are not interchangeable. Marks are a map of stable enrollment UUID to `P | A | L`; names are display labels and duplicate names remain distinct. Eligible dates and class-local scheduling are independent of signup time. Preserve date strings and Asia/Manila display; avoid device-local conversion that shifts a day.

The existing command hook allocates one UUID per new attempt and holds its action/input/ID in memory until resolved. After an uncertain/lost response, retry the exact operation with the same payload/ID. Do not silently allocate a new ID, edit a pending payload or allow another command through that form. After a definitive rejection/conflict, clear/recheck through existing behavior and start a new deliberate attempt only when safe. Receipts and server transactions prevent duplicates; button disabling alone does not.

Attendance errors distinguish `conflict`, `rejected`, `connection`. The adapter maps SQL `40001` to conflict, safe `M3:` errors and explicit quota messages to rejection, and unconfirmed transport outcomes to connection error. Preserve safe messages; never render raw SQL details, input values or stack traces. A quota refusal means pause and use the existing attendance process, not upgrade or queue automatically.

## Required state and interaction behavior

| State | User-facing behavior |
| --- | --- |
| Unsaved changes | Local edits differ from last confirmation; editable when safe, loss warning applies |
| Saving | One request is in flight; do not imply confirmation |
| Draft saved at [time] | Show only after server confirmation, distinct from publication |
| Publishing | Explicit reviewed publication is in flight; prevent duplicate submit |
| Published | Show after confirmation or resolved exact retry; retire editing of that draft |
| Conflict | Freeze stale writes, compare/reload/reconcile current meeting/draft/roster; no silent overwrite |
| Connection error / unconfirmed action | Explain whether confirmation is unknown; same-operation retry when pending |
| Disconnected | Keep unsaved edits only in the open page; publication blocked; closure may lose changes |
| Recognized in-app browser | Direct the visitor to open the original link in Chrome or Safari before Google sign-in. Detection uses explicit browser markers and cannot identify every embedded browser. |
| Foreground sign-in stalls for 30 seconds | Offer **Try again** to start a fresh Google sign-in. Cancel any pending PKCE token request, ignore stale results and never replay a callback code. This timeout excludes same-account background checks and sign-out. |
| Temporary same-account verification failure | Retain mounted draft, lock controls/debounce/commands, offer Recheck session |
| Definitive auth rejection, logout or account change | Clear private workspace/cache; no retained editable attendance or late-result revival |

Status is readable text with appropriate status/alert semantics, not color alone. Reopening restores only the latest confirmed server draft. Reconnect/focus checks revisions before resuming writes; overlapping older responses cannot erase newer conflict/error state. A retired/published draft cannot be resurrected by the UI. Background class loading errors must retain already-mounted cached forms and their unsaved values.

Default Present is an editing convenience. Student history and final totals use published eligible snapshots only, never unsaved/server drafts. Publish the complete eligible set atomically after P/A/L review and a deliberate roster-check confirmation. Missing rows remain Unknown. Future/cancelled sessions cause no absences. Unregistered members remain roster participants; later registration reveals existing own history without retroactive absences.

Observed arrival at or before 15 minutes is Present, after 15 is Late. A clock tick cannot establish observation. No late-to-absence conversion or new absence policy. The only AF display is the informational candidate indicator described below. Corrections preserve before/after, actor, server time and reason; never replace them with an unaudited mark edit.

Students can view their own published history and switch approved classes, including a manager acting as a student elsewhere. Pending joiners cannot browse the roster. Show approved contact only to its authorized audience. Report an attendance issue offers copyable meeting ID/date/time/timezone/published revision/own mark and space for observations. Clipboard failure exposes selectable text. The user manually sends the message. Do not add an inbox or automatic email/Messenger action.

### V3/V4 excused absences (reasonless)

Students use the beadle's approved contacts to send supporting documents outside Beadles++. The main beadle uses `m3_command` with `excuse_absence`, passing `{ class_id, session_id, revision, enrollment_id, excused }` (boolean, no excuse reason field). Keeping the explanation in the existing private communication among student, beadle, and instructor avoids storing free-text excuse reasons in the database.

The command uses the existing receipt and revision checks. The audit event records the enrollment, revision, and before and after `excused` boolean values. A correction away from Absent clears the excused flag and audits that change. Historical `excuse_reason` rows are preserved untouched until a separate scoped deletion decision is made, and are not rendered in the UI or exports. Attendance totals still count the mark as Absent. Report previews and PDF exports show the Excused tag without any reason text, and remind the beadle to share reports only with the instructor or an explicitly authorized recipient over an agreed private channel.

### V4 Beadles++ release additions (pending collaborator review)

- `private.manager_access_open()` reads the global cohort gate. The public RPC with the same name returns the caller's effective gate. A closed global gate can allow only the independently configured verified owner to preview, and every manager operation still requires the caller's enabled manager permission.

- Public landing at `/` presents **Beadles++** with **Apply for the beadle beta** (primary) and **Student sign-in** (secondary), and new `/apply` route (with `/apply / 200` in `frontend/public/_redirects`).
- `m2_command` adds `submit_beadle_application` (`applicant_name`, optional `referral_source`, `notice_version`). `ClassesGateway.load()` calls `manager_access_open()` and reads the caller's own `beadle_applications` row, returning `managerAccessOpen` and `application`. `canCreate` is `true` only when both `managerAccessOpen` is `true` and the caller has an enabled approval in `pilot_beadles`.
- `public.class_summaries()` is a `SECURITY INVOKER` wrapper over `private.class_summaries()` and omits managed classes when manager access is closed or revoked (while preserving student memberships in other classes).
- `frontend/public/_headers` detaches `Cache-Control` (`! Cache-Control`) under `/assets/*` before setting `public, max-age=31536000, immutable`.
- Public favicon, OG preview image, and compressed mascot assets live under `frontend/public/`.

### Closed-beta review, feedback, and progress (reserved local slice, pending collaborator review)

Shared-file reservation for this slice covers `app-shell.tsx`, `router.tsx`, `pages.tsx`, `landing-page.tsx`, `info-pages.tsx`, `main.tsx`, `_redirects`, and `_headers` in the existing V4 checkout, plus the localized status and sign-in edits in `apply-page.tsx`, `controller.ts` and `google-sign-in.tsx`. New UI lives under `features/beta` and `features/feedback`. Review the routes, return from sign-in, feedback form, and responsive progress layout with the frontend collaborator before integration.

- `/beta-review/$applicationId` accepts a UUID, uses the existing Google callback, and resumes the requested review after sign-in. Opening or preloading the route does not activate class permissions or record a decision. The read uses GET `get_beta_application`. The explicit decision uses POST `decide_beta_application` with `approved` or `denied`. Both RPCs verify the configured operator against current Google Auth records. The only application fields returned are name, verified-at-submission email, optional referral source, submission time, and status. A second decision returns a conflict and the UI reloads the decision.
- `/operator` (2026-12-17, P1-7) is a signed-in, operator-only page. It reads GET `operator_overview`, which runs the same `private.require_beta_operator()` check and returns no-store JSON with: the launch switches (read-only), up to 200 pending applications (oldest first, same fields as `get_beta_application` plus `id`), the last 10 decisions, the latest 30 signed-in and 30 demo feedback entries, email queue counts, and up to 50 `failed`/`needs_review` email jobs. Decisions still use `decide_beta_application`, after an inline confirmation. Launch switches remain SQL-only. The account menu shows the link only to the configured launch-hold operator emails; the database check is the actual guard. Since 2026-12-18 each pending application also carries `previously_disabled` (boolean); approval is refused for a disabled account until the owner restores its permission row through SQL.
- Automated applicant emails (`receipt`, `ready`, `paused`, `declined`) default to off via `private.beta_settings.applicant_emails_enabled = false`, so only operator-bound alerts (`operator` and `feedback`) queue and send while John replies to applicants manually from Gmail.
- `/feedback` is an authenticated route (with `/feedback / 200` in `frontend/public/_redirects`) reachable from **Send feedback** in the signed-in profile dropdown for all `@adnu.edu.ph` users, including students and beadles. It calls `submit_beta_feedback({ p_input })` with `operation_id`, `category` (`bug` | `suggestion` | `general`), optional `rating` (integer `1`–`5`, collected as a 1–5 star rating in the UI), optional `context_note` (up to 200 chars), `message` (10 to 2,000 chars), and `notice_version`. Submissions are stored privately in `private.beta_feedback`, capped at 5 per user per 24 hours, deduplicated via `mutation_receipts`, and queued for delivery to the operator email with `reply_to` set to the sender's verified `@adnu.edu.ph` address. Attendance mark disputes stay separate through the manual copy flow on the student class page.
- The manager gate remains authoritative. `/apply` shows the stored decision and whether approved access is active, paused or unavailable. Email status does not drive either view.
- *(Retired by `20261212120000_public_launch_hardening.sql`: the landing page no longer reads `beta_progress_snapshot`; it shows `public.demo_feedback_metrics()` responses instead.)* The landing page reads `approved_testers`, `practice_sessions_published`, `improvements_shipped`, `feedback_rating_avg`, `feedback_rating_count`, and `updated_at` from `beta_progress_snapshot` (falling back gracefully to the original columns before the rating migration is applied). Anonymous callers can read these columns. An empty result shows the first-round message. A failed request leaves the page usable and preserves a successfully loaded snapshot in the current query cache.

## Verification contract

Reuse the 24-person invented fixture in `docs/planning/fixtures/synthetic-pilot-a.json`, including Ñ/ñ, shared names, stable IDs and unregistered entries. Reuse existing component gateway injection and browser network fixtures; keep them test-only. Required UI states include zero/one/multiple classes, no sessions, pending/denied joins, both roles, missing contact/mark, cancelled/future meetings, stale/retired drafts, clipboard denial and quota refusal.

Run relevant component/browser checks during each slice. Before integration acceptance, run lint, typecheck, tests, build and affected foundation/M2/M3/Workers browser suites. John runs native local API/RLS/transaction suites sequentially in the isolated authorized stack. Native runners refuse preexisting users/classes; never reset a database to satisfy them. A mock proves presentation behavior, not RLS. PGlite is embedded evidence with synthetic Auth, not hosted OAuth. Chromium phone dimensions are not physical Android/iPhone acceptance.

The M4 assessment records the pre-redesign local baseline: 125 tests, 18 M2 and 22 M3/M4 native scenarios, 24 identity assertions, 46 browser checks and production build. Those historical numbers do not certify a new frontend commit. Report the actual commands/counts/outcomes for each PR and mark unavailable hardware/provider tests pending. Retain the current >500 kB bundle warning as a measured limitation until changed and measured; do not claim a phone load-time result from a build.

### V5 public launch controls (pending collaborator review)

- **Notice version and configurable contact.** Active privacy notice version is `2027-01-02` (since `20270102120000_backups_and_error_reports_notice.sql`; previously `2026-12-31` from `20261231140000_self_service_notice.sql`; the browser-only PDF sharing notice keeps `2026-12-02` in `PDF_NOTICE_VERSION`), read on the database via `public.active_privacy_notice_version()` (backed by `private.privacy_policy_config`) and mirrored in `PRIVACY_NOTICE_VERSION` and `PDF_NOTICE_VERSION` in [model.ts](../../frontend/src/features/classes/model.ts). `getPrivacyContact()` reads `VITE_PRIVACY_CONTACT` and falls back to `DEFAULT_PRIVACY_CONTACT` (`jfrancis.espiritu@gmail.com`).
- **`classes` columns.** `public.classes` adds `record_kind` (`'synthetic_beta' | 'real'`, pre-V5 rows backfilled to `'synthetic_beta'`, new classes default to `'real'`), `term_start_month`, `term_end_month`, `delete_after`, and `total_course_minutes` (`60..30000` or `null`). `classes_retention_consistency` enforces null retention dates on `'synthetic_beta'` rows and `delete_after = (date_trunc('month', term_end_month::timestamp) + interval '4 months' - interval '1 day')::date` (last day of the third calendar month after `term_end_month` in `Asia/Manila`) on `'real'` rows.
- **`m2_command` updates.**
  - `create_class`: Both the V3/V4 wizard path and legacy path require `consent_attested: true`, `notice_version` matching `active_privacy_notice_version()`, `term_start_month`, and `term_end_month` (ordered, up to 12 months apart), plus optional `total_course_minutes`. Returns `{ id, delete_after }`.
  - `edit_class`: Adds optional `total_course_minutes` and rejects term month edits via allowed-key validation.
  - `add_roster`: Requires `consent_attested: true` and active `notice_version`.
  - `remove_enrollment`: Denies matching non-denied `join_requests`, unlinks `linked_user_id`, and deletes the student `class_memberships` row (while preserving `session_roster` and published history when `removed_at` is set).
  - `accept_privacy`, `submit_beadle_application`, and `submit_beta_feedback`: Enforce `notice_version` matching `active_privacy_notice_version()`.
  - `request_join`: Requires active `privacy_consents` acceptance matching `active_privacy_notice_version()`, `private.class_is_accessible(class_id)`, and an unarchived class.
- **Attestations, class-scoped receipts, access boundary, and owner SQL.** `public.class_consent_attestations` records `(class_id, beadle_id, operation, notice_version, roster_count, operation_id, confirmed_at)`. `public.mutation_receipts` adds `class_id` (populated by `m2_command_impl` and `m3_command_unmetered` for class-scoped cleanup). `private.class_is_accessible(uuid)` blocks expired (`delete_after <=` current `Asia/Manila` date) or tombstoned classes immediately after restore across RLS, `class_summaries()`, `m2_command`, and `m3_workspace`. Owner-only `private` routines (revoked from `public`, `anon`, `authenticated`, and `service_role`): `correct_class_term_months`, `purge_single_class`, `purge_expired_classes`, `reapply_deletion_tombstones`, and `erase_student_enrollment` (plus helper `compute_class_delete_after`), logging non-identifying entries to `private.class_retention_log` and `private.deleted_class_tombstones`.
- **AF candidate attendance indicator.** Computed in [af-threshold.ts](../../frontend/src/features/attendance/af-threshold.ts) (`computeClassAfIndicators`, `computeEnrollmentAfIndicator`, `MAX_ALLOWABLE_ABSENCES = 3`) and rendered in [class-page.tsx](../../frontend/src/features/classes/manage/class-page.tsx) and [student-dashboard.tsx](../../frontend/src/features/student/student-dashboard.tsx) only once a student passes 3 allowable absences (`absenceCount > 3`, i.e., 4+ published absences) across all courses regardless of unit size. Counts all published `Absent` meetings including `Excused` absences, excludes `Late`, future, draft, cancelled, and out-of-eligibility meetings, displays `AF_REVIEW_DISCLAIMER` noting that the final verdict remains between the student and professor, and is omitted from exported PDFs. The nullable `total_course_minutes` column remains in PostgreSQL for backward compatibility and is no longer collected in class setup or editing.
- **PDF roster scope and pre-download notice.** `buildAttendanceReport` in [report-pdf.ts](../../frontend/src/features/attendance/report-pdf.ts) builds the report roster strictly from selected published sessions' `snapshots` (in chronological order so the latest selected snapshot name wins), falling back to `records` only when a selected published session has zero snapshot rows, and never appends uninvolved current enrollments. [report-dialog.tsx](../../frontend/src/features/attendance/report-dialog.tsx) enforces the pre-download sharing and temporary-copy notice persisted per user and version in `localStorage` under `beadle.pdf-notice-dismissed.${PDF_NOTICE_VERSION}` (`hasDismissedPdfNotice`, `dismissPdfNotice`, `resetPdfNoticeDismissal`) with an explicit **Sharing notice** reopen control in the preview step.

## Self-service class management

- `public.launch_status()` adds boolean `activation_open`, `class_creation_open` and `capacity_requests_open`. The gateway returns `activationOpen`, `classCreationOpen` and `capacityRequestsOpen`. Treat missing switches in older fixtures as closed. `activation_open` is true only when the activation switch and manager access are both open and the workspace hold is off.
- `WorkspaceData.managerAccess?` contains `status` (none, active or suspended), `classAllowance` (default 2), nullable `activatedAt` and nullable `responsibilityVersion`. This describes the caller's own approval independently of the global manager switch. Keep using `canCreate` for manager authorization and check the creation switch separately.
- Send `activate_manager_access` through `m2_command` with the usual operation ID, `responsibility_version` (`RESPONSIBILITY_VERSION` = `2026-12-31`) and active `notice_version`. Success returns `{ id: userId, state: "active" }`. Reload the workspace. Existing approvals can acknowledge while activation is closed. Suspension survives sign-in and application review.
- Owner-only `private.set_class_capacity_controls(p_activation_open, p_creation_open, p_requests_open, p_active_class_ceiling, p_note)` leaves null settings unchanged. All three gates start closed. The ceiling starts at 60 unarchived classes still within retention. Creation also requires an available personal slot (classes past `delete_after` do not use one) and fewer than allowance plus three creations in seven days, including archived classes. Archiving frees a slot immediately.

Apply the capacity request migration before deploying the gateway. The digest worker accepts both versions of the database response. It shows `pendingCapacityRequests` when supplied. Requests and decisions send no individual emails.

- At the class limit, send `request_class_capacity` through `m2_command` with `operation_id`, `requested_slots` (1-8, resulting allowance at most 10), `reason` (10-500 trimmed characters) and `notice_version`. Success returns `{ id, state: "pending" }`. Only one request may be pending. Exact retries return the original receipt.
- Reload `WorkspaceData.capacityRequests?` for the eligible caller's newest 10 requests. The gateway exports `CapacityRequest` with `id, user_id, requested_slots, reason, status, granted_slots, allowance_before, allowance_after, decision_note, created_at, reviewed_at, notice_version`. Pending rows have null grant, resulting allowance, decision note and review time. All requests expire 12 months after submission.
- Operators call `review_class_capacity(p_request_id uuid, p_granted_slots integer, p_note text default null)`. A zero grant means `declined`, the full amount means `approved` and an intermediate amount means `partially_approved`. The result contains `id, status, granted_slots, allowance_before, allowance_after, decision_note, reviewed_at`. The requester sees the optional decision note. Grants apply immediately to the current allowance.
- Operators call `adjust_class_capacity(p_user_id uuid, p_class_allowance integer, p_expected_allowance integer, p_note text)` with a required audit note. The result contains `user_id, allowance_before, allowance_after`. Reductions preserve existing classes. Both RPCs report `PT409` on stale state. Reload `operator_overview()` after changes.

| Overview field | Contents |
| --- | --- |
| `managers` | Up to 200 rows with `user_id, email, name, enabled, class_allowance, active_classes, activated_at`. Name and activation time can be null. |
| `capacity_requests` | Oldest 200 pending requests with the manager fields except `activated_at`, plus `id, requested_slots, reason, created_at`. |
| `capacity_decisions` | Latest 10 decisions with the review result fields plus `user_id, email, name, requested_slots`. |
| `capacity_summary` | Counts for `active_managers, active_classes, suspended, pending` across all rows. Active classes follow the platform ceiling rules. |
