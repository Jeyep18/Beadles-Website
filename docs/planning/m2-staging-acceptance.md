# M2 native verification and staging acceptance

Updated November 15, 2026, Asia/Manila. **M2 staging acceptance is complete:** native verification, security/logging review, hosted setup/deployment, and user-confirmed Android/iPhone class creation, invitations, joining and approval with synthetic names. M3 has not started. This updates the original [local M2 handoff](m2-handoff.md), while [revision 2](mvp-development-plan.md) and [M0 readiness](m0-pilot-readiness.md) retain product/data authority.

## Authorization and current audience

The user opened Docker's engine and explicitly authorized completion of tasks 1–4, including hosted M2 changes on the existing isolated Beadle staging project and deployment to the existing Worker. An initial four-account approval was superseded by the latest instruction: **only the user's university account and the one named university friend account are approved for testing**. Exact identifiers are retained in the private backend approval table, not this document or migration files. No permission was granted to the two previously named additional accounts.

The user also confirmed saving Google Auth Platform's Test users to those two accounts. That is user-reported configuration evidence; browser automation could not independently inspect it because Computer Use stopped when it could not verify the browser URL. No new Google client, credential, scope or publishing-status change was performed by the agent. Normal university Google authentication remains required.

The existing three-class total cap and one-class-per-manager rule are unchanged. With two permitted managers, at most two classes can currently be created; the third slot is not an invitation to allowlist anyone else. A synthetic test class consumes its manager's slot. No hosted class, roster, invitation or join request was created by the agent in this setup.

No Git initialization, commits/pushes, paid upgrade, new hosted project, real student roster, external message, system-software installation or personal-memory change occurred. The workspace remains outside Git.

## Native Supabase verification

Docker Engine 29.8.2 was available. Another project already occupied ports 54321/54322; its containers were preserved. Beadle's `supabase/config.toml` now uses API 55421, PostgreSQL 55422, shadow 55420 and separate auxiliary ports. Only the needed database, gateway, Auth and PostgREST services were started. Official Supabase container images were downloaded; no system installer was run.

- Ordered M1/M2 migrations ran on native PostgreSQL 17.11.0.018 with PostgREST v16.5 through pinned CLI 3.1.0.
- `supabase test db`: **24 M1 pgTAP assertions passed**, with transactional rollback.
- `npm run test:m2-native`: **18 scenarios passed** through the real localhost Data API. The harness verifies its exact local API/database addresses, seeds clearly synthetic records in the actual Auth schema, and signs only local test JWTs from the local stack's signing secret held in memory. It does not change production auth or claim a Google OAuth round trip.
- Four independent concurrent create-class API requests yielded exactly three classes. Same-operation retries returned the original result; an existing manager could not create another class.
- Concurrent identical join requests created one request. Competing approvals for one enrollment linked exactly one account. Repeated approval could not remap an enrollment.
- A separate PostgreSQL connection held the command lock while an invite expired; the queued API request was denied after the lock released.
- Direct writes, forged role/identity/class/enrollment inputs, pending/denied roster reads, cross-user/class reads, expired/revoked invitations, wrong-domain/non-Google/anonymous calls and stale reviews were denied.
- Stable 24-person synthetic roster, duplicate labels, late account linking, manager-as-student, main-beadle self-enrollment, safe malformed-input errors, token-free audit/receipt data, claimed-approval isolation and disabled-permission persistence passed.
- Fixture cleanup restored zero synthetic test Auth users and the original empty local class state. The native harness refuses a nonempty Beadle class database and never targets hosted services.
- Native database lint found no schema errors; local security advisors found no issues.

During local startup, the CLI recorded the safe-error migration while its new file was still empty. The native malformed-input test detected the missing protection. The specific local migration-history entry was repaired and its contents applied, without resetting either local project. The same native test then passed. No such partial migration was deployed hosted.

## Additional migrations and contracts

The original M2 command contract is retained. Two reviewed local migrations supplement it:

| Local source | Purpose | Hosted recorded version |
| --- | --- | --- |
| `20261114100921_m2_classes_and_joining.sql` | Classes, roster, invitations, requests, audit/receipt and controlled commands | `20261114114308` |
| `20261114103311_m2_safe_command_errors.sql` | Restricted private implementation plus safe exception translation | `20261114114309` |
| `20261114103509_m2_operator_account_permissions.sql` | Private operator-approved email entries and current-user permission activation | `20261114114335` |

The connected migration tool assigns hosted timestamps, as it did for M1. The third application initially hit a same-second migration-history key collision; introspection confirmed its transaction had rolled back and neither its table nor function existed. It was then applied successfully after the prior timestamp, with no partial state or duplicate application.

`public.activate_pilot_permission()` accepts **no identity arguments**. Its private implementation checks current provider-owned M1 eligibility, derives the caller from `auth.uid()`, and matches only that account's verified email against `private.pilot_beadle_permissions`. A pending approval can bind to only one Auth identity. It inserts the corresponding `pilot_beadles` row without re-enabling an existing disabled row. The gateway calls it before class data/permission reads, allowing approved people who had not yet signed in to receive permission legitimately. No Auth account was created for them by the agent.

The private table stores operator approval/claim timestamps and claimant UUID. It is unexposed, RLS-enabled and has no client grants/policies. The hosted table contains **exactly two approved entries, both matching the latest authorized pair**. Every M2 table has RLS. Hosted privilege checks confirm anonymous command execution, client internal-implementation execution, private allowlist reads, direct class writes and invite-hash SELECT are all denied.

To revoke an activated manager, set `public.pilot_beadles.enabled=false` through an authorized operator action and remove any unclaimed private approval if necessary. Deleting only the private approval does not revoke an existing UUID grant; deleting only the public row permits an approved account to activate again. Do not delete grant rows as a substitute for revocation.

## Security and logging review

`private.m2_command_impl` is no longer client-executable. The private wrapper preserves only exact fixed application messages and translates all other caught errors to a fixed response without original DETAIL/HINT. Native API tests confirmed malformed UUID/integer fields cannot echo the synthetic token. Independent review found no unresolved consequential authorization/redaction issue in these additions.

Observed hosted settings: `log_statement=ddl`, duration/sample logging disabled, transaction sampling zero, `log_parameter_max_length_on_error=0`, `pgaudit.log=none`, `pgaudit.log_parameter=off`, and debug parse/plan/rewrite logging off. Non-error bind length remains `-1`; changing that superuser-only setting is unavailable to the hosted operator role. Thus do not enable DML/query sampling or verbose RPC diagnostics without another token-exposure review.

A deliberately invalid, non-bearer marker was sent only in an anonymous HTTPS POST body. Both RPCs returned 401 without reflecting it. A bounded hosted log query for November 14, 11:40–11:47 UTC (19:40–19:47 Asia/Manila) inspected only aggregate counts and attribute names, never private log values. Six gateway and eleven PostgreSQL events had **zero marker matches in log attributes**. Observed gateway attributes included request URL/path/method and selected headers, but no request-body attribute. This is a sample of the current logging path, not a guarantee about all provider internals or an authenticated hosted RPC body; no real user session was read to manufacture that proof. Future logging/telemetry changes require rechecking.

The hosted security advisor reports:

- Two **INFO** notices for RLS-enabled tables with no policies: private operator approvals and public mutation receipts. Both deliberately deny all client access; do not add permissive policies to silence them. [Advisor explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
- One **WARN** for disabled leaked-password protection. Password/email login is disabled, and the app remains Google-only; no paid feature or alternate login was enabled. [Password-protection guidance](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

No M2 schema/authorization warning was found beyond the intentional no-policy notices. This review does not replace the later live-data operating gate.

## Deployed build and checks

Staging: [open Beadle](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev). Existing Supabase project `riuqcidncnxfmlfnhrnx` remains ACTIVE_HEALTHY. Existing Worker name remains `beadle-m1-staging`; its name does not change the deployed M2 behavior.

- Deployed Worker version: `d06cf848-f158-46be-9db0-6cdc2bc85c71`.
- JavaScript: `index-DdtSKM9P.js`, 607.47 kB minified / 179.31 kB gzip. Existing chunk-size warning remains.
- Staging build, typecheck and lint passed. The current unit/component/embedded database suite passed **96 tests**. The revised gateway then passed all **9 M2 browser tests**, using synthetic network fixtures and explicitly Chromium phone-size emulation, not physical iOS/Safari.
- `scripts/check-m2-staging.mjs` confirmed all four public routes return 200, missing JavaScript returns 404, and hosted JavaScript SHA-256 matches the local staging artifact.
- Anonymous API access to classes, enrollments, requests and invites returned 401. Both command/permission-activation RPCs returned 401 without input reflection. No session, password or access token was read by these smoke checks.

## M2 device acceptance procedure

1. Both approved testers reload the staging app and complete Google sign-in themselves. Open **View account access**; each should have the permitted main-beadle create-class control. No other account should gain management permission.
2. Create only synthetic classes/names. Test single entry and paste/review, duplicate surnames/identical labels and Ñ/ñ. Confirm no roster login requirement and stable enrollment references.
3. One tester creates a private invitation. The other opens the plain link from Messenger, uses Chrome/Safari recovery if needed, signs in in that same browser and submits a roster name without browsing classmates.
4. The manager verifies identity, explicitly selects the correct enrollment and approves it. Confirm pending/denied/approved states and correct class switching. A manager in their own class must have only student access in the other class.
5. Exercise revoked/expired links, cancellation/retry, refresh/reopen, logout/account switch, duplicate submissions and no previous-account data. Do not paste invite links or callback codes into reports. Share only outcomes/error categories.
6. Report Android and physical iPhone outcomes separately. M1's accepted phone checks do not establish M2 joining/approval behavior.

## User-confirmed device results, November 15

The user confirmed successful class creation, invitations, joining and approval using synthetic names on both Android and iPhone.

| Platform | Class creation | Invitations | Joining | Approval |
| --- | --- | --- | --- | --- |
| Android | Passed, user-reported | Passed, user-reported | Passed, user-reported | Passed, user-reported |
| iPhone | Passed, user-reported | Passed, user-reported | Passed, user-reported | Passed, user-reported |

These are user-reported physical-device results, not agent-observed sessions. Device/browser versions and separate outcomes for every edge case in the procedure were not supplied; those details are not inferred. The native/API and automated regression evidence above remains distinct from this device confirmation.

The remaining device acceptance gate is closed on that evidence, completing M2 staging acceptance. M3 requires its own implementation authorization and has not started. Synthetic test success does not authorize real rosters/attendance or satisfy M0's real-data readiness gate.
