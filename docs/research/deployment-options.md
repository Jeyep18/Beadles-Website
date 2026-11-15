# Deployment options for the Beadle Dashboard

Research checked November 13, 2026. This is a planning deliverable, not approval to create accounts, provision infrastructure, deploy, or incur charges. Prices below are USD before tax, exchange rates, payment fees, domains, and optional services. Recheck the selected plans before implementation and launch.

## Confirmed decisions after grill-me/grilling

The user confirmed the shared understanding and authorized this documentation update on November 13, 2026. This does not authorize implementation, provisioning, spending, Git operations, deployment or live-data collection.

Selected stack: React/TypeScript, Vite, TanStack Router/Query, selected shadcn/ui controls, Supabase Free and Cloudflare Workers Static Assets. John works alone at a provisional five hours per week. The first increment is attendance only, capped at three class groups, one per beadle friend, usually 20-30 students each, primarily Android/iPhone. Announcements, excuses, synthetic uploads and polished reports are later increments; keyboard mode and face grid wait for a successful mobile workflow.

The ceiling is ₱500 monthly with zero assumed advertising or sponsor income. Use provider subdomains/free allowances and measure usage. If those cannot support the pilot, stop expansion and use the existing recording fallback rather than assume a paid upgrade. Supabase Pro/Vercel/Convex remain researched comparisons, not parallel implementations or automatic purchases. The $25 base is about ₱1,589 at the dated BSP reference, beyond this ceiling. [BSP daily rates](https://www.bsp.gov.ph/statistics/external/day99_data.aspx).

All app access requires `adnu.edu.ph` Google authentication and beadle-approved roster mapping. Roster members can decline registration without attendance penalty; this does not allow personal-email access. Test institutional accounts early on Android/iPhone. If legitimate browser recovery cannot resolve blocking, pause rollout and investigate rather than weaken identity rules.

Private server drafts recover confirmed saves after reopening. Unsaved disconnected changes can be lost on closure; no persistent offline queue is included. Explicit publication shares the complete reviewed meeting. Revision checks protect two-tab/device conflicts. John provides best-effort operation, with class decisions owned by beadles/professors, not a recovery SLA.

The evaluation is six held meetings per class, first two alongside the current method. Resolve discrepancies before continuing; measure accuracy, effort, student self-service, cost and support burden. No expansion for unresolved confirmed exposure or silent loss of published records. Development/demos are synthetic; actual records require the real-data gate and attachments have a separate later gate.

The [revised full plan](../planning/mvp-development-plan.md) owns milestone order and acceptance criteria. The deployment research below preserves source-supported comparisons. Prices/terms were researched on the stated date and were not reverified during this documentation-only revision. No infrastructure has been tested or provisioned.

## Frontend hosting comparison

| Option | Relevant verified facts | Fit and limitations |
| --- | --- | --- |
| Cloudflare Workers Static Assets | Static requests are free and unlimited, without an additional asset storage charge. Dynamic Worker invocations have separate pricing. | Preferred for a new static application. Serve assets directly, with SPA navigation fallback. Add Worker code only for a demonstrated requirement. |
| Cloudflare Pages | Static requests are free and unlimited. Free Pages has 500 builds per month, one concurrent build, 20,000 files, and a 25 MiB per-asset limit. | Still viable, but current Cloudflare guidance directs new projects to Workers. Do not confuse Pages build limits with Workers Builds allowances. |
| Vercel Hobby | Current legal terms limit Hobby to personal or non-commercial use. | Do not base an ad-funded launch on Hobby eligibility. A private future-commercial prototype may also need provider clarification. |
| Vercel Pro | $20 monthly platform fee includes one deploying seat and $20 usage credit. Additional deploying seats are $20 monthly each. | Good developer experience, previews, and SSR hosting if those features justify the fixed cost. Hosting the same static SPA here is technically feasible but adds a recurring floor. |
| TanStack Start on a supported host | Full-stack SSR, streaming, server functions, and SPA mode are available. Start is currently stable. | Consider when the application needs a server layer or substantial public rendered content. These requirements are not established by the current brief. |

Sources: [Workers static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/), [Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Pages overview](https://developers.cloudflare.com/pages/), [Vercel terms, section 4](https://vercel.com/legal/terms), [Vercel Pro](https://vercel.com/docs/plans/pro-plan), [TanStack Start overview](https://tanstack.com/start/latest/docs/framework/react/overview).

### Why Workers Static Assets rather than Pages for a new project

Cloudflare's Pages overview, updated August 25, 2026, explicitly identifies Workers as its primary application platform and directs new projects there. This does not mean existing Pages projects must migrate. It does mean a new plan should not treat Pages as the only Cloudflare static deployment option. [Pages overview](https://developers.cloudflare.com/pages/)

Workers SPA configuration serves the built frontend directory and returns `index.html` for application navigation. It supports a static-only deployment without an application Worker script. Deep links, invite paths, and the authentication callback must work after refresh. If a Worker is added later, navigation behavior can bypass it unless route configuration deliberately invokes it. Test OAuth callback handling rather than assuming every path invokes backend code. [Workers SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)

Keep `run_worker_first` off for the static frontend. If it is enabled for every route, asset requests can invoke Worker code and consume dynamic request quotas. On the free tier, a matching request over quota can return 429 instead of falling back to asset serving. A server layer is therefore a meaningful architectural and billing change. [Static asset billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

If dynamic Workers become necessary, the current free allowance is 100,000 requests per day with 10 ms CPU per invocation. Workers Standard has a $5 monthly subscription with included usage and overage charges. These are not charges for an ordinary static-only deployment. Workers Builds separately includes 3,000 free build minutes per month, one concurrent build, and a 20-minute timeout. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)

Do not assume that optional Cloudflare products such as Workers Caching, R2, D1, KV, logs, or paid observability are included in an unconditional zero-dollar budget. The recommended initial host does not require those products. Review the [Cloudflare self-serve agreement](https://www.cloudflare.com/terms/) and selected product terms before launch. No Vercel-style non-commercial restriction was located in the reviewed Cloudflare static hosting documents; this observation is not an exemption from acceptable-use rules or future terms.

### Vercel policy verification and an important discrepancy

Search results still return an older version of Vercel's fair-use page that explicitly lists AdSense as commercial use. The current opened fair-use page no longer contains that section. The current owning legal terms still restrict Hobby to personal or non-commercial use, and Vercel's October 5, 2026 serverless article says revenue-generating apps require Pro or Enterprise. The recommendation to budget for Pro is based on those current sources, not only on the stale search snippet. [Current Vercel terms](https://vercel.com/legal/terms), [Vercel serverless platform article](https://vercel.com/i/serverless-computing-platforms), [Current fair-use page](https://vercel.com/docs/limits/fair-use-guidelines)

The current Vercel terms also describe model-training treatment for Hobby and trial Pro content, with an account opt-out; paid Pro is not opted in by default. If Vercel is chosen, review the actual team settings and DPA before student information is processed there. A static host should not receive medical documents in logs or build inputs in any case. [Vercel terms, section 3](https://vercel.com/legal/terms)

Vercel Pro usage beyond its included credits is billed on demand. Default spend notifications are not a project-specific budget guarantee. Configure explicit notifications and supported automatic actions, and understand whether pausing affects the product before enabling them. [Pro pricing and spend behavior](https://vercel.com/docs/plans/pro-plan)

## Backend comparison

### Supabase

The current free tier advertises 50,000 monthly active users, a 500 MB database, 1 GB file storage, 5 GB egress, and 5 GB cached egress. It allows two active projects and pauses projects after one week of inactivity. Unlimited API requests do not remove database, egress, connection, or other resource limits. Pro starts at $25 monthly and includes a $10 compute credit sufficient for one Micro instance. Its base allowances include 8 GB disk per project, 100 GB file storage, 250 GB egress, and 250 GB cached egress. Additional projects and larger compute add cost. [Supabase pricing](https://supabase.com/pricing)

Choose Singapore as the initial candidate region, then measure from Philippine student networks. Singapore is an available exact region. A general APAC selection need not guarantee the same specific jurisdiction, and a region setting is not proof of regulatory compliance. Select the location with privacy obligations in mind as well as latency. [Supabase regions](https://supabase.com/docs/guides/platform/regions)

Free tier is suitable for development and a constrained pilot with an agreed fallback. Inactivity during school breaks can pause it, and the budget must allow recovery or a paid upgrade. Do not work around pausing by adding artificial keep-alive traffic as the product's reliability strategy.

Supabase Pro includes daily database backups with seven-day availability. Free-tier projects should create regular database exports and off-site copies. Database backups do not contain Storage API objects, so medical certificates and other attachments need a separate, privacy-aware object backup and recovery strategy. Deleting a project also deletes its hosted backups. A restoration drill must check database rows, object bytes, references, and access control. [Supabase backups](https://supabase.com/docs/guides/platform/backups)

The Pro spend cap covers specified variable usage categories, including egress, storage, monthly active users, Realtime, and functions. It does not cover opted-in compute, branching compute, custom domains, PITR, and several other items. It is not a custom dollar cap across the entire invoice. Monitor actual usage and agree an upgrade decision before quota pressure disrupts attendance. [Supabase cost control](https://supabase.com/docs/guides/platform/cost-control)

The November 4, 2026 changelog describes a CLI v3 breaking change: local is the default target, hosted mutations require confirmation, and deprecated commands were removed. Resolve current compatible stable versions at implementation start, pin them, and consult command `--help`. Do not copy a v2 deployment recipe into CI without verifying it. [Supabase CLI v3 changelog](https://supabase.com/changelog/supabase-cli-v3)

### Convex

Convex currently offers Free and a $0-base Starter plan with usage billing. Free and Starter share a smaller provisioned tier; Professional is $25 per developer per month and includes a higher tier and periodic backups. An indie team does not have to jump directly from Free to Professional merely to pay for excess usage. Treat Starter and Professional as distinct cost paths. [Convex pricing](https://www.convex.dev/pricing)

Current Free/Starter reference allowances include one million monthly function calls, 0.5 GB database storage, 1 GB file storage, 1 GB database I/O, and 1 GB file data egress. Starter can exceed included amounts at usage rates; Free has hard caps and writes can fail at limits. Calls include explicit queries, mutations, subscription updates, scheduled work, and file accesses. Keeping every class subscription mounted can therefore change cost substantially. Model read and update behavior, not only registered user count. [Convex limits](https://docs.convex.dev/production/state/limits)

Available regions currently include Virginia, Ireland, Sydney, and Canada. The documented non-US regions have a 30% regional surcharge; Singapore was not listed. Sydney is a candidate to measure from the Philippines, not an automatic latency winner. [Convex regions](https://docs.convex.dev/production/regions)

Convex can take manual consistent backups and optionally include files. Manual backups last seven days; Free/Starter can store up to two at a time. Scheduled backups require Professional. Backups omit code, configuration, environment variables, and pending scheduled functions, so recovery needs more than restoring the data archive. [Convex backup and restore](https://docs.convex.dev/database/backup-restore)

Deployment usage thresholds support warning and disable actions. A disable threshold makes new calls fail for the rest of the applicable daily or monthly window until reset or a limit change. This is useful cost control, but also a deliberate availability tradeoff. Team dollar spending limits are separate from deployment resource thresholds. [Convex usage limits](https://docs.convex.dev/production/usage-limits), [Convex team billing](https://docs.convex.dev/dashboard/teams/teams)

For this project, Convex's automatic reactive queries and TypeScript functions are useful. Supabase's relational constraints, SQL exports/reporting, and Singapore option are the stronger fit. Neither provider removes the need for explicit authorization logic, private files, quotas, recovery tests, or privacy decisions.

## Why a static app can still be a full product

Static hosting describes how frontend files are delivered. Attendance data and uploads remain dynamic through authenticated backend APIs. Postgres functions can finalize attendance atomically, RLS can enforce class boundaries, and private storage can require authorization. The browser only receives publishable configuration, never a backend secret.

TanStack's own overview recommends considering Router alone if SSR, streaming, server routes, and server functions are not needed. Start also supports SPA mode, but its docs acknowledge the tradeoff of additional client download/execution time before full content and weaker crawler support. Use a small public HTML landing page and policy/help pages where useful; do not add SSR simply because the product has a login screen. [Start versus Router](https://tanstack.com/start/latest/docs/framework/react/overview), [Start SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode)

Reconsider a full-stack framework if a later approved feature needs a cookie-based backend-for-frontend, server-side integrations, complex public pages, or a trusted gateway that cannot live in bounded backend functions. That should be a measured architecture decision, not a prerequisite for the attendance MVP.

## Cost scenarios

These are base planning scenarios, not quotes or predictions. They exclude domain registration, taxes, exchange rates, paid development tools, backup storage, observability, optional email delivery, and usage above included allowances.

| Stage and architecture | Base monthly hosting/backend cost | Operational condition |
| --- | --- | --- |
| Local development | $0 vendor runtime if fully local | Docker/local database resources and team hardware still have a cost. |
| Limited cloud pilot: Workers Static Assets + Supabase Free | $0 within allowances | Accept inactivity pause risk, manual/off-site recovery duties, restricted scale, and an attendance fallback. |
| Small dependable service: Workers Static Assets + one Supabase Pro Micro | From $25 | Configure cost controls, restoration procedure, and separate attachment backup. |
| Same service plus a continuously running second Micro staging project in the paid organization | Approximately $35 before excess usage | The organization compute credit covers one Micro, not every project. Verify final checkout estimate. |
| Vercel Pro + one Supabase Pro Micro | From $45 with one Vercel deploying seat | Additional Vercel deploying seats, database projects, and overages add cost. |
| Workers Static Assets + Convex Starter | $0 base, then usage | Model reads, writes, subscription updates, file egress, region multiplier, and recovery. |
| Workers Static Assets + Convex Professional | From $25 per developer | Confirm current region-specific pricing and all usage. |

Base price sources: [Cloudflare asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Supabase pricing](https://supabase.com/pricing), [Vercel Pro](https://vercel.com/docs/plans/pro-plan), [Convex pricing](https://www.convex.dev/pricing).

Local or separately eligible free development environments can reduce staging spend. Do not assume a free project remains free after moving its organization to a paid plan. Production branching and preview backends can also add compute charges; synthetic static UI previews are cheaper but do not validate live authorization or database behavior.

Do not sum every free-tier allowance as though it were fungible. Free database storage cannot pay for file egress, and unused frontend bandwidth does not cover backend reads. A one-megabyte attachment uploaded once and viewed ten times can incur roughly ten megabytes of download traffic before protocol overhead or caching effects. A 5 MB per-file ceiling does not mean average usage will be 5 MB, and does not establish how many files fit after metadata and backups.

For attendance capacity, count class enrollments, not only unique students. A student in eight subjects contributes eight memberships. For example, 50 students over 40 finalized meetings produce 2,000 attendance records for one class before corrections and audit events. One hundred such classes produce 200,000 records. Measure real row and index sizes from a representative seed instead of claiming a fixed users-per-500MB capacity.

## Proposed deployment sequence

1. Preserve the selected architecture, three-class cap and ₱500 ceiling. John is the best-effort operator. Before authorized provisioning, settle account ownership, recovery and backup-key handling; this document does not authorize external actions.
2. Build locally with synthetic data. Pin the Node runtime, package manager, dependencies, CLI, lockfile, and Cloudflare compatibility date after verifying the supported stable versions. Do not install or provision from this research document alone.
3. Create a stable staging frontend URL and a separate staging backend only after external-action approval. Use synthetic records. Do not grant every ephemeral preview URL access to production OAuth or production data.
4. Set Google OAuth consent, redirect URLs, allowed origins, and backend callback configuration for localhost, staging, and production deliberately. Keep the client callback and hosted provider callback roles distinct. Verify actual university account sign-in, including Workspace-admin restrictions and Messenger's embedded browser.
5. Build the frontend to `dist`, deploy as static assets with SPA navigation fallback, and test hard-refresh deep links, join links, missing assets, and callbacks. Avoid serving HTML with status 200 for a missing JS asset in a way that causes confusing browser failures.
6. Apply schema migrations and authorization changes to staging, seed a representative class, and execute cross-class and cross-user access tests. Backend schema changes do not automatically roll back when frontend deployment rolls back.
7. Configure HTTPS/domain routing, security headers, CSP compatible with the selected auth and backend endpoints, conservative referrer behavior, and indexing controls. Public app-shell access is not private-data authorization. Keep sensitive API responses out of CDN caches.
8. Verify database restore for the attendance-only increment and document the manual fallback. Add object-byte restore tests when the later synthetic upload feature is built, before any separate real-file activation.
9. Run the three-class, six-meeting trial only after the attendance-core and real-data gates pass; otherwise remain synthetic. AF classification is deferred until rules are confirmed. Compare the first two meetings alongside existing records, then evaluate the next four if dependable. Measure save reliability, student self-service, DB/egress and support effort; no live uploads or ad revenue are required.
10. Wider reliance requires a separate funding/capacity/support decision; do not assume a paid backend upgrade. Record quotas and alerts, release rollback steps, additive migration policy, account recovery procedure, and school-break behavior.
11. Launch ads only after provider eligibility, placement, student-age, consent, and privacy review. The deployment host's commercial allowance does not imply ad-network approval.

## Remaining technical and activation gates

Settled decisions must not be asked again: selected stack, three-class cap, ₱500 ceiling, solo five-hour capacity, online-first scope, university-only access, optional registration, synthetic-first development, best-effort operation and no pilot ads.

Still verify current versions/provider capabilities before implementation; actual permitted Google login and measured network/device behavior before rollout; access constraints/transactions and database restore before live use; processing authority, notice, retention/correction/deletion and minors handling before real student records. Confirm university/professor policy before the later AF increment. Medical files stay synthetic until a separate readiness/activation decision and file-recovery checks. Public content/ads remain possible future proposals without committed scope or assumed revenue.

## Research limits

No provider account, console configuration, network latency benchmark, billing dashboard, deployment, or restore was tested. This report verifies public documentation and makes design recommendations. A stated allowance does not prove this app's workload will stay within it. Commercial eligibility, product limits, pricing, and terms can change; confirm them with the selected provider before making a paid or public commitment.
