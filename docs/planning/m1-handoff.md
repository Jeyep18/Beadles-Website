# M1 local implementation handoff

Prepared November 13, 2026, Asia/Manila. **M1 is locally implemented, with backend execution and hosted/account/device acceptance pending. Full institutional-login proof is not complete.** No M2 work has started.

Subsequent authorized setup and current acceptance status are recorded in [M1 staging acceptance](m1-staging-acceptance.md), updated November 14, 2026. The local-only authorization and pending-hosted statements below describe the earlier handoff.

## Scope and implemented behavior

The user authorized local project/configuration files, official-registry open-source dependencies and relevant checks. This did not authorize Git initialization, commits/pushes, system installation, provider accounts/configuration, deployment, purchases, external messages, actual university-account sign-in or live student records. None of those actions was performed. Personal memory and skill installations were unchanged.

[Revision 2](mvp-development-plan.md) and [M0 readiness](m0-pilot-readiness.md) remain the planning authorities. All seven pre-existing documents/fixtures were preserved byte-for-byte, including historical `PROJECT_MEMORY.md`. The directory remains outside Git; before/after `git status` therefore cannot produce a diff. Initial hashes and a final comparison establish preservation.

| Files/area | Behavior |
| --- | --- |
| `package.json`, `package-lock.json`, `.npmrc`, `.node-version`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js` | Exact direct dependency pins, strict TypeScript, React/Vite/Tailwind and local build/lint/test scripts. npm lockfile fixes resolved transitive versions |
| `src/main.tsx`, `src/app/`, `src/components/error-boundary.tsx` | Query and Router providers, responsive shell, public home/help, callback and protected pending-access route, loading/error/not-found states and render-error containment |
| `src/features/auth/` | Official Supabase PKCE Google sign-in, fixed callback, session restoration verified through Auth, backend eligibility/profile check, generic failure/cancellation messages, callback-code scrubbing, expired-session failure, logout and account-change cache clearing |
| `src/lib/config.ts` | Missing/placeholder/privileged-key/origin-mismatch inputs disable sign-in before creating a client. Default local build has no backend connection or demo login |
| `src/lib/use-online.ts`, `src/components/connection-status.tsx` | Device connectivity feedback explicitly distinguishes browser online status from verified service availability |
| `src/components/ui/`, `src/lib/utils.ts`, `components.json`, `src/styles.css`, `THIRD_PARTY_NOTICES.md` | Only Button and Alert adapted from shadcn/ui, with MIT notice, Tailwind semantic colors, system fonts, visible focus and 44px minimum button height |
| `supabase/config.toml` | Local CLI-generated configuration, exact localhost callback, disabled email/SMS/anonymous/manual linking, signup hook declaration, explicit API grants required, no seed loading or analytics. Google stays disabled and credentials empty |
| [Identity migration](../../supabase/migrations/20261113134929_m1_identity_boundary.sql) | Server-side exact-domain Google creation hook; minimal ID/created-time profiles; read-only own-profile RLS with current verified Google identity eligibility; narrowly granted private functions; no role or class permission assignment |
| [Backend tests](../../supabase/tests/m1_identity.test.sql) | 24 transactional pgTAP assertions prepared for signup rejection, function/table privileges, OAuth insertion timing, own-profile isolation, changed domain and editable-metadata spoofing. Not executed |
| `wrangler.jsonc`, `public/_headers`, `public/_redirects`, `public/404.html` | Static assets only; four explicit shell rewrites, preserved callback URLs, 404 missing assets, no-referrer/nosniff/frame restrictions/CSP and HTML-versus-hashed-asset cache rules. No Worker script |
| `tests/`, both Playwright configs, [root README](../../README.md) and `.env.example` | Local regression checks and setup guidance without real credentials or identities |

No classes, rosters, joining/approvals, attendance, AF, excuses, uploads, PDFs, face grid or keyboard mode are implemented. No real roster fixtures are imported into the application. Eligible login leads only to a pending-access state. Even main beadles receive no management permission in M1.

## Authentication boundary and limits

The before-user-created hook accepts only the exact case-normalized `adnu.edu.ph` domain, Google provider and a provider-derived verified-email boolean. Missing values reject. Hook execution is restricted to `supabase_auth_admin`. It cannot establish class access. Existing users bypass creation hooks, so profile RLS and the eligibility RPC check the caller's current confirmed Auth email against a matching verified Google identity and reject anonymous/banned/ineligible accounts. Persistent authorization never trusts user-editable metadata. [Hook contract](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook), [hook privileges](https://supabase.com/docs/guides/auth/auth-hooks), [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

The minimal profile trigger inserts only an ID and creation time. It does not require the Google identity to exist at the initial `auth.users` insert, because identity insertion/confirmation can occur afterward in the Auth transaction. The private eligibility helper needs definer rights to inspect Auth records, is scoped to `auth.uid()`, has no supplied user-ID argument and fixes `search_path`. No authenticated profile writes are granted.

Google OAuth requests only `openid email profile`, with no Gmail/Drive access. `hd=adnu.edu.ph` helps the account chooser; enforcement is in the backend. Exact verified email-domain eligibility does not independently prove current Workspace membership, school endorsement or processing authority. The returned Workspace claim would need separate validation if that stronger requirement is later adopted. [Supabase Google flow](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Google OpenID guidance](https://developers.google.com/identity/openid-connect/openid-connect).

The SDK stores its session/PKCE state under `beadle.auth` in browser storage. Query/mutation caches remain in memory and are cleared when rechecking/changing accounts or signing out. Generation checks prevent a delayed old verification from restoring private UI after logout. Failed logout locks private UI and tells the user to retry; it does not claim server-side revocation succeeded. Logout is scoped to this device/browser session, not all devices. A failed logout followed by a full reload can restore a still-valid session, so the user must retry successfully before sharing the device.

Callback handling explicitly exchanges the PKCE code, strips query/fragment data before rendering, rejects failed/cancelled/missing/expired flows and never interprets arbitrary return URLs. M1 has only the fixed `/access` authenticated destination. Start and finish PKCE in the same browser. Messenger recovery tells the user to open Chrome/Safari and restart there. Institutional blocking pauses rollout without personal-email access. [PKCE behavior and browser requirement](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## Tooling and package versions

Tested host tools: Node **24.14.0**, npm **11.9.0**, existing Docker client **29.8.2**. Docker's `desktop-linux` engine pipe was unavailable. Supabase **3.1.0** and Wrangler **4.161.0** are local dev dependencies, not global installations. Existing Google Chrome ran Playwright; this is not Safari, Android hardware or iPhone testing. Prettier **3.10.1** formatted source/config through a pinned temporary npm invocation. React Doctor **0.9.23** was attempted but blocked before analysis.

Versions were resolved from the official npm registry and checked against engines/peer requirements. TypeScript 7.0.2 was current but outside typescript-eslint's `<6.1.0` range, so 6.0.3 was selected. jsdom 31.0.1 required Node 24.15.0 or newer in this Node major; 29.1.1 supports installed Node 24.14.0. No system upgrade was made.

| Direct package | Pinned version |
| --- | --- |
| `react` | `19.3.1` |
| `react-dom` | `19.3.1` |
| `@tanstack/react-router` | `1.170.46` |
| `@tanstack/react-query` | `5.107.1` |
| `@supabase/supabase-js` | `2.119.0` |
| `class-variance-authority` | `0.7.1` |
| `clsx` | `2.1.1` |
| `tailwind-merge` | `3.7.0` |
| `@radix-ui/react-slot` | `1.5.0` |
| `vite` | `8.3.8` |
| `@vitejs/plugin-react` | `6.3.0` |
| `typescript` | `6.0.3` |
| `tailwindcss` | `4.3.5` |
| `@tailwindcss/vite` | `4.3.5` |
| `@types/react` | `19.3.0` |
| `@types/react-dom` | `19.3.0` |
| `@types/node` | `24.19.2` |
| `eslint` | `10.14.0` |
| `@eslint/js` | `10.0.1` |
| `typescript-eslint` | `8.72.2` |
| `eslint-plugin-react-hooks` | `7.1.1` |
| `eslint-plugin-react-refresh` | `0.5.7` |
| `globals` | `17.14.0` |
| `vitest` | `5.1.0` |
| `@testing-library/react` | `16.3.3` |
| `@testing-library/dom` | `10.4.2` |
| `@testing-library/jest-dom` | `7.0.1` |
| `@testing-library/user-event` | `14.6.10` |
| `jsdom` | `29.1.1` |
| `@playwright/test` | `1.65.0` |
| `supabase` | `3.1.0` |
| `wrangler` | `4.161.0` |

The Supabase changelog and actual installed CLI help were checked. v3 defaults relevant database commands to local targets and changes older configuration/remote-command conventions; no obsolete `--linked` recipe was copied. [CLI v3 change](https://supabase.com/changelog/supabase-cli-v3).

## Verification actually performed

| Check | Actual result |
| --- | --- |
| `npm ci --no-audit --no-fund` | Passed from the saved lockfile. First attempt hit a running preview's Windows file lock; stopped that preview and the clean install succeeded |
| `npm run lint` | Passed with zero warnings allowed |
| `npm run typecheck` | Passed with strict TypeScript, unchecked-index and exact-optional checks |
| `npm test` | 56 tests passed across three files: exact/lookalike domains; public config; callback/error paths; verified session restoration; account/logout races; query/mutation clearing; gateway requests/denials; route protection; offline and auth-failure UI; pending access; keyboard navigation; error boundary |
| `npm run build` | Passed. JS 581.88 kB minified, 171.64 kB gzip; CSS 13.38 kB, 3.63 kB gzip. Vite warns about a chunk over 500 kB minified. Gzipped JS remains below revision 2's proposed approximately 250 kB budget; no phone-load-time claim |
| `npm run test:e2e` | Eight tests passed using existing Chrome at desktop and Pixel 7 emulation sizes. Checked nested refresh/navigation, callback scrubbing, unavailable configuration/no fake account, offline feedback, no horizontal overflow and no external requests in default unconfigured mode |
| `npm run test:workers` | Eight tests passed against local Wrangler. Root and known nested routes return shell without redirects; callback query/path reaches client correctly and is scrubbed; missing JS and unknown nested route return 404; no-referrer header verified |
| Config/package/preservation self-check | TOML parses; disabled providers/seed and configured hook checked; exact package pins match lockfile; all seven original files unchanged; no Git initialization; production JS excludes the synthetic roster and privileged-key literals. This is a scoped inspection, not exhaustive secret scanning |
| Direct local backend probe | `supabase db query --read-only 'select 1'` targeted local port 54322 and failed with ECONNREFUSED. Docker engine is unavailable. No hosted fallback attempted |
| SQL migration, pgTAP and backend advisors | Prepared/source-reviewed, **not executed**. These remain necessary before declaring backend authorization verified |
| Independent auth review | Read-only helper reviewed source, migration/grants, hook timing, current identity checks and session/cache races; no consequential findings. Source review does not prove running SQL or OAuth |
| React Doctor | Could not run. Windows Application Control blocked its native parser binding. No score was produced and no security-policy bypass/change was attempted |

Initial missing-JS handling returned HTML 200 in generic SPA mode. The final static configuration uses explicit shell rewrites plus `404-page` and `html_handling="none"`; regression tests cover missing assets and callback URL preservation. Root is also explicitly rewritten. This is a static-routing implementation detail within the selected hosting architecture, not a new service or dynamic server. [Cloudflare relative 200 rewrites](https://developers.cloudflare.com/workers/static-assets/redirects/), [HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/).

## Environment and callback setup

See [README](../../README.md) and [.env.example](../../.env.example). The default app can be inspected with `npm run dev` and no environment file. No `.env.local` or real provider credentials were created. Build configuration uses only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_APP_ORIGIN`. Do not paste privileged keys into public variables or chat. The current CSP permits hosted `*.supabase.co`; any later custom API origin requires an explicit header review.

| Environment | Application origin and app callback | Provider-side role |
| --- | --- | --- |
| Local Vite | `http://127.0.0.1:5173`; app callback `/auth/callback` | Local Auth callback is at the local backend origin plus `/auth/v1/callback`. Existing config allows only the exact Vite callback. Provider remains disabled |
| Local previews | Vite port 4173 or Workers port 8787, same callback path | For a later authorized auth test, rebuild with the matching origin and explicitly allow that exact app callback. Current previews test unconfigured UI/static behavior only |
| Future synthetic staging | `<STAGING_APP_ORIGIN>` plus `/auth/callback` | Google redirects to `<STAGING_BACKEND_ORIGIN>/auth/v1/callback`; Supabase then redirects to the separately allowlisted staging app callback. Stable origins only; no broad preview wildcard |
| Future production | `<PRODUCTION_APP_ORIGIN>` plus `/auth/callback` | Separate exact Google/Supabase callback configuration and live-data authorization. No production origin or provider exists from this work |

The Google client secret belongs only in authorized backend/provider configuration, never the static frontend. Local Google testing would use ignored server environment values referenced by config only after explicit account/provider-test authorization. Provider callback and SPA callback are different endpoints; setting one does not configure the other. No access-bearing or actual private callback URL is recorded here.

When the existing Docker engine becomes available, run isolated local verification before hosted activation. The installed CLI help was checked for `start`, `migration new`, `db push`, `db query`, `test db` and `db advisors`. The migration filename was generated by `supabase migration new`, then filled locally because no database was available to iterate/diff.

For a fresh isolated local stack, use the pinned local CLI to start it, apply pending local migrations with `db push` if needed, run `test db`, and run `db advisors --type security --fail-on warn`. These v3 commands default locally. Never add `--remote` to local verification, reset an existing/shared database, expose generated credentials in logs/chat, or mistake these SQL fixtures for Google OAuth proof. If starting fails because of unavailable Docker/resources, record the error and keep backend verification pending.

## Remaining acceptance and concrete approvals

Local code/tests are complete within the authorized M1 scope. These acceptance items remain pending:

- Run the migration and all 24 backend assertions on an isolated Supabase stack and inspect actual grants/RLS/advisors. Current checks cannot prove Postgres execution or direct API authorization.
- Verify hook activation, disabled alternate login methods and exact callback configuration in the actual authorized environment. Current configuration deliberately provides no working login provider.
- Complete permitted real `adnu.edu.ph` Google-account testing on actual Android/Chrome and iPhone/Safari. Check Messenger-originated links, normal-browser restart, consent/cancellation, institutional blocking, restoration, logout/account switching and callbacks. Synthetic class data does not anonymize real sign-in identity/profile data.
- Actual class/device identities, real-data governance, operating readiness and later AF/attachment gates remain as recorded in M0. None is established by this local app.

The minimal external-action approval needed for full M1 proof should name all of these actions, with account owners and permitted testers confirmed before use:

1. Provision an isolated **Supabase Free** development backend using synthetic application records. Apply this migration and configure the before-user-created hook, Google-only provider and exact callbacks. Configure the corresponding Google OAuth client/consent screen with identity scopes only. Agree the identity-data test notice and eligible test accounts; no real rosters.
2. Deploy only this synthetic M1 frontend to a stable **Cloudflare Workers Static Assets** provider-subdomain origin on free allowances. Set exact public configuration, headers and callbacks for that origin. No custom domain, paid plan or dynamic Worker is needed.
3. Authorize named permitted university-account sign-in and physical Android/iPhone tests, including Messenger and normal-browser recovery. Record redacted results; stop for unresolved institutional restrictions, without personal accounts.

If local backend checks can run first, complete them before requesting/applying hosted activation. If Docker remains unavailable, an explicitly authorized isolated hosted backend can supply that pending execution evidence. No provider setup, deployment or real login is authorized merely by this recommendation. The next step is that bounded M1 acceptance work, **not M2**.
