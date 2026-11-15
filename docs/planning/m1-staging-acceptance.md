# M1 staging setup and acceptance

Subsequent class/joining implementation is documented in the [M2 local handoff](m2-handoff.md). The later authorized M2 staging deployment and its remaining acceptance are recorded in [M2 staging acceptance](m2-staging-acceptance.md); M1 evidence below remains a historical record.

Setup November 13, 2026; status updated November 14, 2026, Asia/Manila. The user approved Supabase/OAuth configuration and staging deployment. Android and iPhone acceptance tests are now reported as passed by the user, including the friend's iPhone test. M1 staging acceptance is complete on that evidence. Actual class rosters, attendance records and M2 remain outside this completed scope.

This record updates the activation status in the dated [M1 local handoff](m1-handoff.md). [Revision 2](mvp-development-plan.md) and [M0 readiness](m0-pilot-readiness.md) still own product scope and later data gates.

## Resources and boundaries

- Supabase project `beadle-m1-staging`, reference `riuqcidncnxfmlfnhrnx`, in the existing Free organization, Singapore region. The quoted recurring project cost was zero. No paid plan, branch, custom domain or upgrade was selected.
- Separate Google Cloud project `beadle-m1-staging`, owned by the developer account selected by the user. The existing DeMolay Google project was not modified. No billing account or paid Google product was configured.
- Cloudflare static-assets Worker `beadle-m1-staging`. Public staging URL: [open staging](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev). The provider subdomain belongs to the existing account; its older naming does not imply a relationship or data-sharing with another project.
- `wrangler.staging.jsonc` isolates the deploy target. Ignored `.env.staging.local` contains only the public Supabase endpoint, publishable key and app origin; no privileged API key or Google secret was put into source/build configuration or chat.
- The user performed Cloudflare login/access approvals and accepted Google's policy agreement directly. The user completed Google client creation and credential transfer directly in the provider screens. No password, MFA or client-secret value is recorded in this document.
- No repository was initialized and nothing was committed or pushed. No live class/student attendance records were collected. No system software or skill installation was performed.

## Backend evidence

The M1 migration was applied to the new isolated backend. All **24 pgTAP assertions passed** when executed through the connected SQL tool. Each assertion was collected, failures or an incorrect successful-assertion count would raise an error, and the transaction was rolled back before returning the success result. This is real Postgres execution, unlike the earlier mocked client tests. The temporary synthetic Auth users, identities/profiles, pgTAP test-extension changes and test-results table did not persist.

The backend security advisor returned no findings after migration. Before User Created was activated against `private.before_user_created`, with the restricted Auth execute/schema grants shown by the dashboard. Email, phone, anonymous and manual-linking methods remain disabled. The dashboard subsequently showed Google ENABLED with email and phone DISABLED, the exact staging origin and one exact app callback, and a Google Testing audience containing only the authorized university tester. Manual linking and anonymous sign-in remained off. The user confirmed credential entry and was instructed to leave nonce checks enabled and email required; these two Google-provider flags were not independently reread after the browser connection failed.

Public-key requests without a user session were denied with HTTP 401 for both the profile table and eligibility RPC. This confirms anonymous denial on the deployed API. The SQL tests separately exercised current-user eligibility, profile isolation, changed domains, metadata spoofing and grants. This does not prove real Google identity claims or phone behavior.

## Deployment and local verification

- Lint, strict type checking and all 56 unit/component tests passed after the staging changes.
- Staging production build passed. JavaScript was 171.79 kB gzip; Vite still emits the known over-500-kB minified-chunk warning. No phone performance result is claimed.
- Deployment version `41292407-c9dc-4586-a155-6ad3c02e1c6d` served the configured app. An initial unconfigured deployment established the stable origin before the public configuration build replaced it.
- Hosted root, `/access`, `/auth/callback` and `/help` returned HTTP 200 app shells without redirecting to another path. No-referrer headers were present. A nonexistent JavaScript asset returned HTTP 404.
- The default-mode local eight Chrome browser tests and eight local Workers tests passed in the preceding M1 implementation. They were not misrepresented as hosted OAuth or physical-device evidence.

## Activation checklist

- [x] Isolated Free backend and migration
- [x] 24 transactional backend assertions
- [x] Backend security advisor review
- [x] Private exact-domain signup hook enabled
- [x] Email/phone/anonymous/manual-linking disabled
- [x] Separate developer-owned Google Cloud project and consent branding, in testing mode
- [x] Stable configured static staging deployment
- [x] Hosted route/missing-asset and anonymous API checks
- [x] Credential transfer completed by user; Google enabled in dashboard with alternate providers disabled
- [x] Exact staging origin and one exact application return URL verified
- [x] Only the user's authorized university test identity saved in the Google test audience
- [x] Hosted signed-out browser smoke check after activation; Google button available with no configuration error
- [x] User-reported Android core flow: university sign-in, refresh/reopen restoration, sign-out and Messenger link
- [x] User-reported Android edge cases: cancellation/Back and retry, wrong-domain rejection, sign-out followed by refresh
- [ ] Record Android phone/OS/browser versions (not yet supplied)
- [x] iPhone access works, reported by the user based on a friend's test
- [x] iPhone repeats the Android acceptance scenarios successfully, confirmed by the user through their friend

Device/browser versions were not supplied for either platform. This limits reproduction detail but does not negate the reported acceptance results.

## Android test procedure

This test processes your Google account identifier/email and identity profile through Google and Supabase Auth. Supabase retains that identity and session metadata; the app's own profile stores ID and creation time. The browser stores the SDK session locally. No class membership, beadle role or attendance record is granted or created. The app requests identity scopes only, not Gmail/Drive access. Do not enter actual rosters or upload documents. Retention/deletion arrangements for a future student pilot remain unresolved.

1. Open the staging link in Android Chrome. Record phone model, Android/Chrome versions and network type without posting private account details.
2. Choose Continue with Google and your authorized `adnu.edu.ph` account. Complete Google's own prompts yourself. Do not share tokens, callback query strings, passwords or screenshots containing them.
3. Expected success is **Class access pending / No class access yet**. There should be no create-class or management control. Wrong-domain access must remain unavailable; do not use a personal account to work around institutional blocking.
4. Refresh and reopen the page to check verified session restoration. Sign out, refresh and confirm private account state is gone. If sign-out reports a failure, reconnect and retry successfully before sharing the device.
5. Open the same plain staging link from Messenger. If embedded-browser login fails, open it in normal Chrome and restart sign-in there. Do not carry a callback code into a different browser. If normal-browser sign-in is blocked by institutional policy, stop and report the error category without an access-bearing URL.
6. Report the observed success/failure, consent/cancellation behavior, restore/logout behavior, Messenger recovery, and redacted error category. Prepared checklists and the public page are not a passing result. iPhone/Safari remains a separate acceptance task.

## Android feedback and refresh correction, November 14

The user reported that refreshing after sign-in returned to the sign-in screen with "No sign-in code was received." They also reported working sign-out and Messenger links. These are user-reported Android results, not agent-observed device checks; phone/OS/browser versions and the exact Messenger browser path were not supplied.

The callback exchanges and removes its one-time code, leaving a clean `/auth/callback` address. A new controller on refresh incorrectly treated that address as an unfinished login before checking the saved session. A regression test reproducing successful callback followed by a fresh controller at the cleaned URL failed with the exact reported message before the fix.

The correction checks the saved session through the existing Auth and backend-eligibility path when a clean callback has neither a code nor an OAuth error. A missing session still gets the missing-code guidance; expired/ineligible sessions remain denied and explicit OAuth errors remain errors. No persistence, provider, scope, schema or class-permission setting changes are involved.

The focused callback suite passes, including refresh restoration, missing-session, eligibility and expired-session cases. Full verification passed lint, strict type checking, all 59 unit/component tests and the staging build. The correction was deployed as version `19dcf64e-1033-4d8f-b812-64e092be0ca4`, with JavaScript asset `index-DF0daPSb.js`. The user subsequently confirmed that the sign-in and refresh/reopen flow now works. Together with the earlier sign-out and Messenger reports, the core Android path is user-verified. Cancellation, wrong-domain rejection and device details were not reported; iPhone/Safari remains untested.

## Cancellation, domain and iPhone acceptance follow-up, November 14

The user requested these checks before M2. The auth/gateway suite passed all 50 existing tests. Two added cancellation regression cases cover query and fragment `access_denied`: callback scrubbing, the cancellation message, no code exchange or eligibility lookup, query/mutation cache clearing, and a new sign-in attempt. The full suite then passed all 61 tests. These are synthetic callback tests, not an actual Google cancellation or browser Back test.

Six direct read-only checks of the deployed `private.before_user_created` hook passed: personal Gmail domain, suffix lookalike, subdomain and hyphen lookalike rejected; exact university domain and uppercase equivalent accepted. No Auth users or profiles were inserted. This establishes deployed hook behavior for synthetic inputs, not a complete wrong-account Google OAuth round trip. Google's single-user Testing audience may reject a personal account before Supabase receives it; record that as a Google audience rejection rather than hook execution. Do not expand the audience to bypass this restriction.

The requested Android checks were cancellation/Back followed by successful retry, and an intentional negative test with the tester's own non-university account. The user subsequently confirmed success as recorded below. Do not copy callback URLs or account credentials into reports.

Physical iPhone/Safari procedure (subsequently reported passed by the user's friend):

1. Record iPhone model, iOS version and network type. Open the plain staging link directly in Safari.
2. While signed out, start Google sign-in and cancel/return with Back. Confirm no pending-access state; retry sign-in and confirm the authorized university identity reaches **Class access pending / No class access yet**.
3. Refresh, close/reopen the page and confirm verified session restoration. Sign out, refresh and confirm account access is gone.
4. Test the tester's own non-university account and record where rejection occurs, without adding accounts to the Google audience.
5. Open the plain link from Messenger, use Open in Safari when needed, and restart sign-in in Safari. Keep the whole OAuth flow in one browser. Report clipped controls, horizontal overflow or an unusable keyboard/navigation state.

This Windows machine has Chrome runtimes but no installed Playwright WebKit runtime or attached iPhone. No additional runtime was installed. Physical iPhone evidence comes from the user's confirmation that their friend repeated the Android tests successfully, rather than browser emulation or agent observation.

## Sign-out refresh correction and device-test blockers, November 14

The user reported that sign-out followed immediately by Android tab refresh showed **Sign-in needs attention**, and that a second **Sign out / clear session** cleared it. A regression test reproducing callback sign-in, successful logout and a new controller at the cleaned callback URL failed with the exact missing-code message. The previous restore fix allowed a verified signed-out result to fall through to that error.

The controller now preserves the result of session verification on a clean callback, including normal signed-out state when no saved session exists. Explicit provider errors and session-verification failures remain errors. Both new signed-out expectations failed before the change; all 62 tests, lint and strict staging build passed afterward. Deployed version `159d2272-6e66-4105-a738-26ff883f5a0c`, asset `index-CN6P_BX0.js`; the hosted callback references that asset and its SHA-256 matches the local build. The user confirmed the sign-out followed by refresh issue is fixed.

The initial wrong-domain test stopped at Google's maximum-signed-in-accounts message. On retry in Android Incognito, the user confirmed successful university-account sign-in and rejection of their personal account with an error/request denied. This establishes user-reported end-to-end denial; the supplied error category does not identify whether Google Testing audience restrictions or the Supabase domain hook rejected it. The separate synthetic deployed-hook checks establish domain enforcement at the backend. The user also confirmed the requested cancellation/Back and retry tests succeeded.

Before the iPhone test, the last observed Google Testing audience contained only the original tester. No audience change was performed by the agent for the friend's test; the identity and browser used were not collected. The user subsequently confirmed the friend completed the same tests as Android successfully. The record accepts that user-reported functional result without inferring a provider configuration change.

## Final verification limits

The signed-out deployed page was observed in Brave with an enabled Continue with Google action and no configuration error. No account was selected or signed in by the agent. On November 14, public route checks again returned 200 for all four M1 routes and 404 for missing JavaScript, and Supabase reported ACTIVE_HEALTHY.

An attempted automated OAuth-start HTTP probe was rejected by automatic approval review with "blocked by policy" and no more specific reason. It was not executed or retried through another route. The subsequent browser reconnection timed out, so the planned independent reread of nonce/email-required provider flags could not be completed. These limitations do not invalidate the already observed saved configuration, but no real OAuth round trip or physical-device result is established by them.

The last backend aggregate check before user-run testing showed zero Auth users/profiles and preserved the hook grants: Auth execute allowed, anonymous/authenticated execute denied. No test-identity or sign-in data is copied into this document.

Current assessment: **M1 staging acceptance is complete.** Staging infrastructure, backend verification, Google activation and exact callback configuration are established. The user confirmed Android university sign-in, refresh/reopen, sign-out followed by refresh, Messenger link, cancellation/Back with retry, and personal-account rejection in Incognito, then confirmed their friend passed the same tests on iPhone. Physical-device results are user-reported, not agent-observed; device/browser versions remain unspecified. Existing verification limits above remain documented. M2 has not started and requires its own approved implementation plan; real-data gates remain governed by M0 and revision 2.
