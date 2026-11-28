# V3 contract: class-first flow, schedules and real-use readiness

Approved by John on November 27, 2026 (Asia/Manila) as part of the V3 redesign plan. This extends the [integration contract](frontend-integration-contract.md); everything not listed here is unchanged. TypeScript shapes live in `frontend/src/features/classes/{gateway,model}.ts` and `frontend/src/features/attendance/model.ts` and are the source of truth for field names.

## Unchanged invariants

Stable enrollment IDs; role and class isolation; operation-ID receipts and exact retries; class/roster/draft revisions; audited corrections; private manager drafts; complete P/A/L publication after roster check; no clock inference; no future or cancellation absences; the disconnected-loss warning; write-budget metering. Published attendance is never hard-deleted.

## Routes

| Path | Screen |
| --- | --- |
| `/` | Sign-in landing |
| `/classes` | Classes home (managed first, then enrolled; search and filter) |
| `/classes/new` | Create-class wizard |
| `/classes/$classId?view=class\|meetings` | Manager class page, or student dashboard |
| `/classes/$classId/edit` | Edit class details, schedule and class list |
| `/classes/$classId/meetings/$sessionId` | Attendance editor for one meeting |
| `/join` | Join by class code (also the target after an invite-link sign-in) |
| `/account` | Account, approved contacts, settings |
| `/privacy`, `/guide`, `/about` | Public notice, feature guide, about |
| `/access*`, `/help` | Legacy redirects |

Invite links keep the existing `/#join=<64 hex>` format and private session intent.

## Schema (migration `2026112712xxxx_v3_class_flow.sql`)

- `classes`: add `semester text check in ('first','second','intersession')`, `school_year text check ~ '^\d{4}-\d{4}$'`, `units smallint check between 1 and 9`. Nullable for legacy rows; required by V3 commands. `term` stays and is set server-side to e.g. `First semester 2026–2027`.
- Multi-class: drop `one_active_class_per_beadle`, `active_classes_require_slot`, the slot check and slot assignment. `pilot_slot` becomes unused (nullable). Cap: 10 active classes per beadle (`23514`, message `Class limit reached.`).
- `class_schedule_patterns(id uuid pk, class_id fk, weekdays smallint[] non-empty, each 1..7 ISO, start_time time, end_time time > start_time, position smallint)`. A trigger rejects a weekday used by two patterns of one class. RLS: readable by class members; writes only through commands.
- `enrollments.removed_at timestamptz` (nullable).
- `class_sessions`: add `modality text check in ('f2f','online_sync','async')` (nullable for legacy) and `pattern_id uuid` nullable fk.
- `beadle_contacts(id uuid pk, user_id fk, kind text check in ('facebook','messenger','mobile','email','other'), value text 1..200, visible boolean default true, position smallint)`. Max 5 per user. RLS: owner reads own; a class member reads `visible` rows of the manager of a class they belong to (via `m3_workspace`).
- `class_invites.code_hash text unique null`: sha256 hex of the normalized short code (uppercase, no dash).
- `privacy_consents(user_id, notice_version text, accepted_at timestamptz, primary key(user_id, notice_version))`. RLS: owner reads own.
- `class_verifications(class_id, user_id, verified_at)`, or a column on `classes`, records the beadle's class-list attestation at creation.
- User-facing SQL messages lose "Pilot", "pilot" and the `M3: ` prefix where safe. The browser keeps mapping the old strings during the transition.

## Class commands (`m2_command`)

| Action | Input besides `operation_id` | Notes |
| --- | --- | --- |
| `create_class` | `title`, `code`, `section`, `semester`, `school_year`, `units`, `patterns[]` (`weekdays`, `start_time` `HH:MM`, `end_time`), `names[]` (1..100 composed `Surname, Given`), `verified: true` | Atomic. Returns `{id}`. |
| `edit_class` | `class_id`, `revision`, `title`, `code`, `section`, `semester`, `school_year`, `units`, `patterns[]` | Replaces patterns. Existing sessions keep their stored time. |
| `remove_enrollment` | `class_id`, `enrollment_id`, `roster_revision` | Deletes when the student has no session snapshot rows, otherwise sets `removed_at` and ends eligibility. Audited. |
| `create_invite` | `class_id`, `token`, `expires_hours`, optional `code` | Code: 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, shown as `ABC-DEF`. |
| `request_join` | `token` **or** `code`, plus `roster_name` | Same approval path. |
| `set_contacts` | `contacts[]` (`kind`, `value`, `visible`) | Replaces the caller's contacts; requires beadle access. |
| `accept_privacy` | `notice_version` | Idempotent. |

`rename_enrollment`, `add_roster`, `review_join`, `archive_class`, `revoke_invite` and `end_enrollment` are unchanged. The browser composes `roster_name` with `composeRosterName`.

Class load adds `patterns`, `summaries` (RPC `class_summaries()`: per readable class `role`, manager `student_count` and `pending_requests`, student own `present`, `absent`, `late`), `contacts` (own) and `consentVersion`.

## Attendance commands (`m3_command`)

| Action | Input change |
| --- | --- |
| `create_session` | `class_id`, `local_date`, `modality`, optional `pattern_id`, optional `start_time` + `end_time`. The server uses `pattern_id`, otherwise the pattern for that weekday, otherwise requires both times (make-up). It derives `scheduled_time` and `duration_minutes`. Rejects `local_date` after today (Asia/Manila). |
| `save_draft`, `publish`, `correct` | Reject `L` when the session modality is `async`. |
| `set_contact` | Deprecated; superseded by `set_contacts`. |

`m3_workspace` adds `contacts` (manager's visible contacts; empty for the manager's own view is acceptable) and `patterns`, and returns `modality` and `pattern_id` on sessions.

## Privacy

Public notice at `/privacy`, version `2026-11-27` (`PRIVACY_NOTICE_VERSION`). Signed-in users accept it once per version before any class screen. Real records require John's separate real-data release decision (`PROJECT_PLAN.md`).

## V4 Beadles++ release extension (`20261128120000_v4_beadles_release.sql`)

- Brand renamed to **Beadles++** in user-facing navigation, titles, metadata, copy, and PDF exports (technical identifiers and URLs preserved).
- New route `/apply` for verified `@adnu.edu.ph` beadle beta applications (`submit_beadle_application` via `m2_command` with `applicant_name`, optional `referral_source`, `notice_version`). Applicants read only their own `beadle_applications` row.
- Single-approval model with global closure gate (`private.manager_access_config.approvals_open`, default `false` during faculty review). While closed, `activate_pilot_permission()`, `private.m2_is_manager()`, `private.m2_is_member()` for `main_beadle` rows, `private.class_summaries()`, and manager commands deny manager reads/writes even for previously enabled accounts or active sessions; student memberships in other classes stay accessible.
- `classes.units` accepts `numeric(3,1)` from `0.5` to `12`; `create_class` supports optional `beadle_name` self-enrollment.
- `excuse_absence` via `m3_command` sets or clears `attendance_records.excused` on an `A` mark without requiring or storing a new `excuse_reason` (constraint `not excused or mark = 'A'`). Historical `excuse_reason` data stays untouched pending a separate deletion decision.
- `public.class_summaries()` is `SECURITY INVOKER` wrapping `private.class_summaries()`, and `attendance_drafts` policy `manager_drafts` uses `(select auth.uid())`.
