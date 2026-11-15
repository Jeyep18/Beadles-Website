# The Beadle Dashboard: full MVP development plan

Prepared November 13, 2026, Asia/Manila. Revision 3, November 15, adds the approved two-developer workflow to revision 2's product and milestone requirements. Attendance rules and live-data gates are unchanged.

Current status: M1–M3 were implemented under subsequent milestone authorizations; M3 is hosted with Android Chrome acceptance reported and iPhone attendance acceptance pending. M4 local verification/fixes passed with remaining hosted/device/operational/governance gates in the [M4 assessment](m4-pilot-readiness-assessment.md). The subsequent November 15 repository request authorizes workspace organization and the first reviewed commit/push to the named GitHub repository. Collaborator access changes, deployment and live activation are outside that bootstrap. Historical authorizations do not expand to new external actions.

Repository layout addendum, November 15: the user subsequently authorized the first commit/push to `Jeyep18/Beadles-Website` and separate frontend/backend workspaces. Root [PROJECT_PLAN.md](../../PROJECT_PLAN.md) is the central execution index and current path map. Earlier statements about Git remaining unauthorized describe the preceding documentation request, not this approved bootstrap. No deployment/live activation is added.

Read the [two-developer collaboration plan](collaboration-plan.md), [frontend integration contract](frontend-integration-contract.md) and [copyable frontend handoff](frontend-developer-handoff.md) before parallel work. John confirmed ownership of backend, feature behavior, security and integration; the collaborator owns frontend design and presentation. Integrate each working slice during development instead of postponing all connection work until the end.

## 1. Recommendation and decision status

The user selected a mobile-first React/TypeScript application with Vite, TanStack Router/Query, selected shadcn/ui controls, Supabase Free and Cloudflare Workers Static Assets. Tailwind supports the controls. Begin with attendance only: university login, class/roster setup, approved joining, mobile entry, recoverable server drafts, explicit publication, corrections and personal history. Later increments add announcements, excuse tracking, synthetic uploads and browser PDFs with jsPDF/AutoTable. No live advertising is included in the pilot.

The selected stack favors a zero-base-cost pilot and relational constraints/transactions. The recurring ceiling is ₱500. Supabase Pro and Vercel Pro are future funded comparisons, not affordable defaults. Convex remains a researched alternative, not an unresolved parallel implementation. Reconsider the backend only for a demonstrated requirement or measured cost issue and obtain approval for a consequential change. No paid fallback is automatic.

The user accepted an ad-free pilot and later funding evaluation. This supersedes the source brief's proposed AF-meter/feed/loading ad placements for the pilot. The product must remain useful and affordable with zero ad income. No ad activation is authorized.

### 1.0 Confirmed grilling decisions

- Primary success: less effort to maintain accurate attendance and students finding their own records without messaging. Traffic/ad revenue is secondary.
- Capacity: John's original provisional budget was five hours per week. A frontend collaborator now joins; their hours are unconfirmed. Use checkpoints and measured capacity, not a promised launch date or assumed doubled throughput.
- Cohort: maximum three class groups, one per beadle friend. Expansion is a separate decision after measured usage, costs and support burden.
- First release: attendance core only. Later feature specifications below are retained as future work, not prerequisites for the first evaluation.
- Trial: six held meetings per class; first two run alongside the existing process. Compare records and resolve discrepancies before continuing. App-led recording is conditional on trust and the applicable class process.
- Registration is voluntary. A nonregistered class member can remain on the authorized roster and use the existing inquiry/correction channel. Nonregistration never counts as absence. All app access still requires `adnu.edu.ph` Google authentication and approved roster linking; there is no personal-email exception.
- The beadle enters/pastes the roster first. Students submit their roster name without browsing the roster; the main beadle approves the account mapping once and reveals existing history.
- Drafts autosave privately. Only an explicit Publish action after reviewing P/A/L totals shares a meeting. No timed publication. Published corrections retain old/new value, editor, time and reason.
- Resume the last confirmed server draft after reopening. Disconnected unsaved edits remain in the open page only and may be lost on closure. Persistent offline storage and synchronization are deferred.
- Students initially use a Report an attendance issue action with the beadle's approved existing contact and copyable meeting details. The user sends the message; no automatic messaging or in-app correction inbox.
- John is the best-effort technical operator; each main beadle owns roster/attendance decisions, and professors retain excuse authority. No promise of immediate support/recovery.
- All development/demos use synthetic data. Live student records require the real-data readiness gate, including processing authority, notice, access, retention and correction/deletion arrangements. Real excuse attachments have a separate later gate.
- Test institutional login early on Android/iPhone. If legitimate browser recovery does not resolve institutional blocking, pause rollout; do not substitute personal accounts.
- If free allowances cannot support the capped pilot, stop expansion, preserve/export permitted records while available and use the existing process. No assumed sponsor, ad income or unapproved upgrade.

### 1.1 Confirmed interview decisions

These statements came directly from the user on November 13. They establish planning requirements, not implementation approval.

| Decision | User's answer | Planning consequence |
| --- | --- | --- |
| Pilot and ownership | Independent personal idea, first used by three beadle friends, then marketed to others; no university or financial support | Begin with those three managers and a small agreed class cohort; do not imply school endorsement |
| Budget | Up to ₱500 in the monthly-budget interview | Default recurring vendor base cost to ₱0; keep contingency instead of assuming sponsors |
| Class size and overlap | Usually 20-30 students per class; a student may take about four beadle-managed classes | Count enrollments separately from unique users; dashboard groups the student's classes |
| Institutional reach | Long-term use across universities; version 1 may be exclusive to the user's university | Configure the pilot domain/institution without scattering school-specific rules through code |
| Identity | Invited users must sign in with university-provided email at `adnu.edu.ph` | Enforce that exact domain on the backend and approve roster linking |
| Management | Typically main and co-beadle, but only main beadle manages in version 1 | One main beadle/owner per class; no co-beadle management or professor role in v1 |
| Age | Allow under-18 students if they belong to the class | No arbitrary adult-only product rule; resolve applicable safeguards before real-data use |
| Reference AF rule | For a 90-minute class twice weekly, 3 absences warn and 4 or more indicate AF; professors may vary | Configurable policy; user-reported reference until guidelines confirm it; do not transfer to 3-hour classes blindly |
| Lateness | Within 15 minutes is Present; beyond 15 minutes is Late | Inclusive 15-minute boundary; late-to-absence conversion remains unknown |
| Excuses | Professor decides; beadle notes the decision | Main beadle records the external professor decision with clear attribution |
| Connectivity | Online first with clear save status and recoverable drafts | No full offline queue/synchronization in v1 |
| Monetization | Closed pilot first; validate adoption and ad eligibility before ads | No live ads or assumed ad income in the pilot |
| Devices | Three beadle friends mainly use Android and iPhone; laptops are rare | Mobile list/batch workflow is primary; keyboard and face grid deferred until mobile value is established |
| Roster | No approved digital roster is available yet; usual sheet has names, meeting dates and P/A/L marks | Start with simple name entry/bulk paste and review; do not require school IDs or an Excel integration |
| Attachments | Keep uploads in the plan, but use synthetic attachments until privacy/operating requirements are settled | Build and test private uploads; real medical/letter uploads remain disabled until a separate readiness decision |

### 1.2 Remaining questions

Both interviews and the grilling rounds are incorporated. Cohort cap, operator and provisional capacity are settled. Remaining gates concern the actual guideline document and professor exceptions, lateness/excuse weighting, approved contact values, retention and live-data arrangements, and later report format. These block only dependent work/activation. John will provide guidelines later. Do not invent missing rules or reopen settled decisions without new evidence.

## 2. Product context and boundaries

Beadles already act as class administrators. They take attendance, ask professors whether classes will meet, relay instructions, track deliverables, handle excuse letters, and warn classmates about absences. They currently switch between unreliable school software, paper sheets, Excel, Messenger, and email. Lost sheets and missing signatures can produce incorrect absence records. Students often cannot independently check the beadle's record.

The first product promise is concrete: a beadle can record a class accurately with few interactions, and each student can see the same published record without messaging the beadle. Structured excuses and durable announcements reduce additional administrative work.

This is an independent class utility unless a university formally adopts it. A Google university account does not prove school approval. A calculated AF warning does not establish an official failing decision. Exported PDFs are beadle-prepared reports unless the professor or university accepts their format and authority.

The brief calls this B2B2C. That describes a possible later business model. The user currently plans an independent utility distributed through beadle friends, without university support. A school purchaser or institutional contracting party remains unvalidated. Design for multi-university use later, while version 1 restricts eligibility to the pilot university.

### 2.1 MVP scope

The first pilot increment includes university-domain Google sign-in; class creation for permitted main beadles; simple name entry/bulk paste; join links and beadle-approved account mapping; one main beadle per class; mobile default-Present list/basic batch entry; private recoverable server drafts; deliberate publication; published corrections/audit; class switching and own attendance history; existing-channel issue reporting; and minimum access/recovery/support controls. Build only schema/components required for this increment.

Later increments retain announcements/deadlines/photos, Messenger text generation, professor-decision tracking, synthetic private uploads, polished PDF reporting and semester lifecycle. AF classification waits for confirmed rules. Keyboard roll call and the face grid are deferred until the mobile workflow works well. None of these blocks the first six-meeting evaluation. Advertising requires a later eligibility/funding decision and explicit activation approval.

### 2.2 Explicit deferrals

No QR check-in, geolocation, biometrics, face recognition, automated attendance inference, AI summaries, chat, LMS replacement, professor portal, school-wide administration hierarchy, automated Messenger posting, Gmail reading/sending, billing, gamification, public absence leaderboards, or native mobile app. Full offline synchronization and push/email notifications are conditional follow-up work. They are not silently included because PWA potential or email reporting was mentioned.

Plain text or restricted structured announcements are sufficient. A general rich-text editor and arbitrary HTML would add complexity and security work without establishing the main product value.

## 3. Research method and feasible stacks

Sources are first-party documentation, vendor pricing/terms, official source repositories, and Philippine NPC material. Pricing was observed on November 13, 2026. Recheck before purchasing or provisioning. Dollar values exclude taxes, conversion/payment fees, domains, independent backups and support time. Section 10 includes a dated BSP conversion only to illustrate affordability against the user's ₱500 ceiling.

Supporting research:

- [Deployment options and cost facts](../research/deployment-options.md).
- [Advertising, privacy, and sustainability findings](../research/ads-privacy-sustainability.md).

### 3.1 Stack comparison

| Stack | Fit | Tradeoffs | Decision |
| --- | --- | --- | --- |
| React/Vite SPA + Supabase + Cloudflare static hosting | Relational attendance, SQL reporting, Google auth, private files, cheap frontend | RLS and SQL functions need disciplined review; full offline work is deferred | Selected for the capped pilot |
| React/Vite SPA + Convex + Cloudflare | Strong TypeScript workflow, transactional mutations and reactive queries | Backend/data model coupling; reporting and fine-grained authorization live in application functions; inspect usage/seat costs | Strong runner-up |
| TanStack Start + either backend | Useful when server functions or server rendering have a demonstrated job | Adds framework/runtime configuration; Start also supports SPA mode, so server costs are not inevitable | Revisit if a real requirement needs it |
| Next.js + Supabase on Vercel Pro | Mature deployment workflow; useful for substantial public content and server rendering | Commercial hosting floor and more server/client boundary decisions for a mostly private app | Feasible, less economical for this MVP |
| Firebase Auth/Firestore/Storage | Good Google integration and client data tooling | Relational reporting/joins and rules take different design work; file storage requires Blaze billing even where usage remains no-cost | Feasible, not the first choice |
| Custom API + Postgres + object storage + auth service | Maximum control | More services, maintenance, backups, authentication integration and operational responsibility | Defer |

TanStack Start is not rejected as incapable of static deployment. Its official SPA mode exists. The narrower Vite + Router choice is about using fewer framework features for this particular app. Firebase's current storage billing requirement also means an old claim that the complete upload-based product needs no billing account would be misleading. Sources: [Start SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode), [Firebase Storage billing](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).

### 3.2 Proposed library choices

| Responsibility | Choice | Reason and boundary |
| --- | --- | --- |
| Application | React, TypeScript strict mode, Vite | Familiar client UI, portable static build; no server rendering needed for private records |
| Routing | TanStack Router | Typed routes and search state; route guards improve UX but do not enforce database security |
| Remote state | TanStack Query | Cache, retries, invalidation and mutation status; one owner for remote state |
| Styling and controls | Tailwind + a small selection of shadcn/ui components | Accessible building blocks that can be inspected; no blanket component installation |
| Forms | React Hook Form + Zod | Useful for class setup, policies and structured excuses; server/database validation remains authoritative |
| Database and client | Supabase Postgres + official JS client | Foreign keys, transactions, RLS, integrated auth and storage |
| Auth | Supabase Auth with Google provider only | Avoid duplicate Clerk/WorkOS/Better Auth infrastructure for one sign-in method |
| Tables | Semantic HTML first; TanStack Table only if filtering/sorting complexity justifies it | A class roster is usually small; avoid an oversized spreadsheet component |
| Attendance drafts | Component reducer plus debounced authenticated server draft saves | Recover confirmed saves after restart; no promised disconnected recovery after closure; persistent offline storage deferred |
| PDFs | jsPDF + AutoTable, loaded on demand | Table-oriented attendance exports, repeating headers and horizontal page splitting |
| PWA | Manifest first; narrowly scoped service worker later | Installation and static shell caching do not equal reliable offline writes |
| Unit/component tests | Vitest + Testing Library | Pure policy calculations, draft reducer, permission-related UI states |
| Integration tests | Local Supabase/Postgres tests, pgTAP where suitable | Verify constraints, RLS, transactions and role boundaries directly |
| Browser tests | Playwright | Multi-account workflows, reconnects, duplicate submits, mobile and keyboard use |

Resolve current compatible stable package versions during approved setup, pin them, and commit the lockfile only if commits are authorized. Do not invent November 2026 package versions from memory. The Supabase changelog currently includes a CLI v3 breaking change, so inspect installed CLI help and pin the tested workflow rather than copying old CLI examples. Sources: [Vite static deployment](https://vite.dev/guide/static-deploy.html), [Supabase changelog](https://supabase.com/changelog.md).

Do not add Drizzle merely because Postgres is present. Supabase migrations, typed generated database types, and RPCs already cover the planned access path. Direct database credentials must never reach the browser.

## 4. Architecture and trust boundaries

```mermaid
flowchart LR
  B[Student or beadle browser] --> C[Cloudflare static React app]
  B --> A[Supabase Auth]
  A --> G[Google sign-in]
  B --> D[Supabase Data API and controlled RPCs]
  D --> P[Postgres constraints, transactions and RLS]
  B --> S[Private Supabase Storage]
  P -. optional small invalidation event .-> B
  B --> F[Local PDF generation and GC text copy]
```

The frontend host serves application code. The authenticated browser reads authorized data and calls narrowly defined mutations. Postgres remains the authority for roles, class boundaries, attendance publication, policy versioning, and correction history. File authorization is enforced separately in Storage. PDFs and GC text are produced locally from authorized records.

The browser may contain the Supabase URL and publishable key. These identify the application and are not database administrator credentials. Every exposed table still needs appropriate grants and RLS. Secret/service-role keys bypass normal row protection and must remain server-only. Source: [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

### 4.1 Per-class roles

Roles belong to a class, not the whole account. A person may be a main beadle in one class and a student in another. An enrolled main beadle needs management permission and a roster entry. A student with four classes sees four separate records/policies. A professor has no v1 account; the main beadle sends reports and records the professor's external excuse decisions.

The table also describes later feature permissions; it does not move excuses or announcements into the attendance-first increment.

| Action/data | Student | Beadle | Class owner |
| --- | --- | --- | --- |
| Class announcements and approved contact details | Read for active memberships | Read/write | Read/write |
| Own published attendance and own excuses | Read/submit | Same rights if enrolled | Same rights if enrolled |
| Other students' attendance, roster, excuses | Denied | Main beadle only | Main beadle is the owner |
| Publish/correct attendance and note professor decisions | Denied | Main beadle only | Allowed with attribution/history |
| Change class policy and rotate invite | Denied | Main beadle only | Allowed and audited |
| Transfer ownership/archive class | Denied | Denied by default | Allowed with explicit confirmation |

The beadle and owner columns describe the same v1 manager, not separate tiers. Start with one main beadle/owner. A co-beadle can use ordinary student access if enrolled, but has no management permission in v1. Ownership handover replaces the manager; it does not add one. Do not implement a broad administrator UI or institution hierarchy. Transfer needs an active consenting recipient and cannot leave the class ownerless. Archive locks routine edits; it is not deletion. For the closed pilot, propose an operator-maintained allowlist of permitted beadle accounts rather than letting every student self-assign management authority.

### 4.2 Identity and joining

1. The beadle enters or imports the roster before attendance starts. Each enrollment has a stable identifier independent of a login.
2. A join link contains a cryptographically random, revocable token. Store its hash, expiry, creator and class association. Never use a sequential class ID as proof of membership.
3. A student signs in with Google. Preserve the intended join action through the OAuth flow without logging or exposing the token in analytics or referrers. Prefer fragment-based invite tokens with short-lived session handling, subject to testing across browser redirects.
4. The student submits their roster name without browsing roster entries. The beadle confirms the account-to-enrollment mapping once. A matching Google display name alone must not merge records.
5. Only approved active membership exposes class data. A leaked invitation can create a request; it must not reveal a roster or medical records.
6. Repeated joining is idempotent. Rejected/expired/revoked invitations give clear generic errors without disclosing other users' membership.

Class enrollment does not require app registration. A nonregistered person remains on the authorized roster and is marked by actual attendance. They can inquire/correct through the beadle's existing channel. Later signup exposes their earlier history only after approved account linking. No personal-email or unauthenticated record access is permitted. The nonregistered roster still falls under the live-data processing gate.

The link in a GC announcement footer should be the stable authenticated class/app route, not the secret join token. That lets members return without turning every announcement into a permanent reusable invitation.

Institutional-domain login at `adnu.edu.ph` is required for v1. Enforce the exact configured domain on trusted authenticated identity at the backend; an account selector hint is not authorization. An address at `adnu.edu.ph.example.com` or a lookalike must fail. Supabase's Before User Created hook is available on Free and can reject unsupported domains; use a narrowly granted Postgres hook and repeat current eligibility at application boundaries for existing accounts. Keep other login methods disabled. Request only identity scopes, not Gmail/Drive access. Workspace administrators can block the app, and Messenger's embedded browser can prevent Google sign-in. Include an "Open in browser" recovery path and test an actual permitted account early. Sources: [Supabase Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Auth hook availability](https://supabase.com/docs/guides/auth/auth-hooks), [domain restriction hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook), [Google OAuth errors](https://developers.google.com/identity/protocols/oauth2/web-server).

Use a server-controlled institution/domain configuration, initially one allowed domain, so later adding a university is a reviewed configuration/policy expansion. This does not require an institution-admin portal in v1. Do not display a university logo or institutional endorsement merely because the login domain is allowed.

## 5. Data model and invariants

This is a proposed logical schema. Actual SQL and types follow review of the attendance policy and privacy requirements. UUIDs are suitable identifiers. Use server timestamps for audit events, `timestamptz` for instants, and class-local calendar dates for attendance/report labels. Store the IANA class timezone, initially Asia/Manila. Never identify a meeting by converting UTC midnight into a local date.

### 5.1 Tables

| Table | Important fields | Required invariant |
| --- | --- | --- |
| `profiles` | `user_id`, chosen display name, Google image reference, preferences | Users edit only permitted self fields; no global readable email directory |
| `classes` | `id`, owner, subject/code/section, term, timezone, contact visibility, archive state | Ownership valid; university affiliation is a label, not a verified claim |
| `class_memberships` | class, authenticated user, main-beadle/student role, state, approved_at/by | One account membership per class and one active main beadle; role changes controlled |
| `enrollments` | class, stable roster ID, student label/name, optional linked user, joined/left dates | Roster may exist before login; no accidental duplicate links; preserve historical identity |
| `class_invites` | class, token hash, expiry, revocation, permitted usage | Never expose token hash/roster through public select |
| `join_requests` | class, user, desired enrollment, state, reviewer | Only requester and class managers can read; one open request per account/class |
| `attendance_policies` | class, version, effective range, units, limits, late/excuse rules, source note, confirmed_by | Immutable historical versions; no active AF result without confirmed valid policy |
| `class_sessions` | class, local date, sequence/start, duration, draft/published/cancelled state, revision | Multiple meetings on a day allowed; cancellation preserves reason/history |
| `attendance_drafts` | session, manager, base session revision, draft revision, marks, saved_at | Main-beadle-only access; never used in student history, AF or final reports |
| `session_roster` | session, enrollment, display-name snapshot, eligibility | Capture who belonged at publication; later roster changes do not rewrite history |
| `attendance_records` | session, enrollment, base mark, observed late minutes if used, revision, actor | Unique session/enrollment; same class across references; published set complete |
| `excuse_requests` | class, enrollment, session/date range, reason code, note, review state, professor decision, recorded_by/at, decision date/reference | Beadle review and external professor decision are distinct; attribution does not imply authenticated professor action |
| `excuse_attachments` | request, object ID/path, media type, byte count, upload state, deletion state | Private object belongs to request; size/count/type enforced |
| `announcements` | class, title/body, category, publication state/time, optional deadline | Only published content visible to students |
| `announcement_assets` | announcement, object path/type/size | Separate from medical storage/access rules |
| `audit_events` | class, actor, entity, operation, before/after safe fields, reason, timestamp | Append-only to ordinary users; no raw medical file contents or tokens |
| `mutation_receipts` | actor, operation ID, operation type, result/revision | Retrying one operation cannot duplicate publication or reviews |

Do not create every future table in the initial increment. Add domain schema in its milestone with permission tests. The final migrations must build a fresh database in order.

### 5.2 Integrity details

- Use foreign keys and composite class-scoped references so an attendance row cannot associate a session from class A with an enrollment from class B.
- Historical roster snapshots keep names/enrollment eligibility stable for reports. Later corrections to a genuine typo should be explicit and audited.
- Joining the web app late does not create retroactive absences. A beadle can link an existing roster record with its earlier history after identity confirmation.
- A missing row is Unknown, never implicitly Present. Future, cancelled and unfinished sessions do not count as absences.
- Store observed attendance separately from excuse workflow. An accepted excuse changes the policy interpretation through a controlled operation; it must not erase the original observation.
- Archive classes and close enrollments instead of deleting records during normal operation. Define separate retention/deletion processes.
- Index membership lookup by class/user/state, roster by class/sort key, sessions by class/date, records by session/enrollment, excuses by class/status/date, and announcements by class/published time. Verify query plans under the actual RLS predicates.
- Avoid a stored mutable AF counter as the sole truth. Derive from published records and policy, then add carefully invalidated summaries only if measurements require them.

### 5.3 Proposed command contracts

These are behavior contracts for later implementation, not deployed endpoints. Names may change with repository conventions. The authenticated actor comes from the verified session, never an `actor_id` supplied by the browser. Every command returns a bounded typed result and an error code appropriate for validation, permission denial, conflict, quota or retry.

| Command | Client input | Backend responsibility | Result |
| --- | --- | --- | --- |
| `create_class` | Class fields, operation ID | Validate creator/quota; create class and owner membership atomically | Class ID and initial revision |
| `request_join` | Invite token, intended roster claim | Verify token hash/expiry and account restrictions; prevent duplicate open requests | Own pending/approved state without roster disclosure |
| `approve_join` | Request ID, selected enrollment, expected revision | Recheck manager; confirm identity mapping; prevent duplicate account/roster links | Active membership and linked enrollment |
| `save_attendance_draft` | Session, expected draft revision, base session revision, marks, operation ID | Recheck main beadle; bound payload; reject stale draft overwrites; never publish | Draft revision and server saved_at |
| `publish_attendance` | Session ID, expected revision, full explicit mark set, operation ID | Lock/check session; validate eligible roster and class; write all records, revision, receipt and audit atomically | Committed revision and status counts |
| `correct_attendance` | Session/enrollment, expected revision, new mark, reason, operation ID | Verify authority; preserve original/new values; recalculate relevant derived state | New revision and corrected own-student summary |
| `reserve_excuse_upload` | Request/session fields, declared file type/size, operation ID | Verify subject enrollment/quota; allocate opaque object path and pending request | Restricted upload destination and expiry |
| `finalize_excuse` | Own request/object ID, expected state, operation ID | Verify actual object metadata and request ownership; prevent fake complete submissions | Submitted state |
| `record_professor_decision` | Request ID, expected revision, external decision/date/reference, operation ID | Verify main beadle; record attribution accurately; apply only confirmed policy effect | Recorded professor-decision status and new revision |
| `publish_announcement` | Content/deadlines, asset IDs, expected revision | Check class role and ownership of attachments; validate publication fields | Published ID/revision |
| `get_report_snapshot` | Class, interval, report type | Recheck manager; select a consistent authorized snapshot with bounded rows | Report DTO, revision and server generation time |

Read queries return only the fields the screen needs. Student history must not return classmates' IDs or names as a side effect of a join. A manager's roster query can expose a safe name/photo projection without making all profile fields broadly readable. Medical review details use a different access path from ordinary announcement attachments. Inspect query and view permissions, not just the underlying table policies.

## 6. Attendance behavior in detail

### 6.1 Default Present without false records

The negative-space interface is an editing convenience. Opening a sheet creates or loads a draft. The browser visually initializes eligible roster entries to Present for quick exception marking. These values are labeled "Draft, not shared" and are not counted in student AF calculations. Persist a separate manager-only server draft after a proposed 2-second idle debounce, not a network write for every tap. Display the server-confirmed saved time. Resume saved drafts after browser/phone restart. Server draft updates also require a draft revision so two tabs cannot silently replace each other. A published session invalidates any older base draft.

The beadle adjusts Absent/Late, checks a summary, and selects "Publish attendance". The backend validates the whole roster, current management role, class state, expected revision, policy/session eligibility, and operation ID. It writes the complete set, publication state and audit event in one transaction. A partial write must roll back.

If the server accepted publication but the response was lost, retrying the same operation returns the existing result. If another tab/device, an ownership handover, or a newer correction produced a later revision, return a conflict rather than overwrite it. If a roster changed during editing, reconcile added/removed enrollments before publishing. Successful publication retires its draft in the same database transaction.

Students see only published attendance. The beadle sees "Saved draft", "Unsaved changes", "Publishing", "Published", "Connection lost", or "Conflict" as distinct states. A success toast alone is insufficient evidence that a record was saved.

### 6.2 List, keyboard and paper workflows

The mobile list/basic batch workflow belongs to M3. Keyboard roll call and face grid specifications below are retained for later selection after mobile success.

- Mobile list: surname-first roster, search, large explicit status control, sticky summary and publish action. Make tapping reliable on a crowded phone screen.
- Keyboard roll call: large current name, visible shortcut legend, Right for Present, Left for Absent, a deliberate Late binding, previous/next navigation and Undo. Ignore shortcuts while typing in inputs, during composition, or when a modal owns focus. Do not auto-mark students merely because focus moved.
- Paper transcription: selected rows are separate UI state; a batch command marks only selected eligible enrollments. Show selection count, clear selection and Undo. Provide a review before publishing.
- Optional face grid: names stay visible; initials replace absent images. Use Google profile pictures only after confirming permitted use and access. A photo is not a verified identity or face recognition system.

Support late-arrival corrections after publication. The user's boundary is Present at or before 15 minutes after the scheduled start, Late after 15 minutes. Do not automatically mark absent students Present because the clock is within the grace period; the beadle records who is observed. Keep no-show/Absent marking manual. Capture previous/new marks, actor, timestamp and reason. Use a short confirmation only for consequential published changes, not each draft tap. Report an attendance issue shows the approved beadle contact and copyable meeting details; the student sends through the existing channel. No in-app correction inbox or automatic send is included.

### 6.3 AF calculations

The user supplied a reference for 90-minute classes twice weekly: 3 absences produce a warning; 4 or more indicate AF. Three-hour classes weigh absences differently, course units matter, and professors may vary. Record this as a user-reported reference, not a verified universal rule. Obtain the promised guidelines and class-specific confirmation before enabling an authoritative-looking AF meter. A confirmed class can use warning=3 and threshold=4; unconfirmed/unsupported classes show counts and "Policy awaiting confirmation". Do not implement a general rules language.

Policy fields should establish the measurement basis, applicable meeting duration or contact minutes, allowed absence limit, inclusive/exclusive failure boundary, lateness conversion if any, excused-absence treatment, eligible enrollment interval, warning thresholds, effective dates and source/authority. Percentage-of-total-hours policies need the approved total contact hours; do not silently substitute "meetings held so far" as the denominator.

Use integer minutes or exact rational arithmetic where conversion is needed. Avoid accumulating binary floating-point fractions. Keep raw counts visible even when a policy converts them into another unit.

For a class where the reference is confirmed, 3 counted absences shows a warning; 4 or more shows "Configured AF threshold reached; confirm with professor". Two absences do not generate the formal 3-absence warning, although progress remains visible. Arrival at 15 minutes remains Present; after 15 minutes is Late. No late-to-absence conversion was supplied, so preserve late counts separately and do not invent a three-lates-equals-one-absence rule. Pending and professor-accepted excuses follow the still-to-be-confirmed class policy. The professor remains final authority.

The meter should include text such as "2 counted absences; configured limit 4", its policy source/date, last synchronization time, and an advisory explanation. Color is supplementary. No policy means "AF policy not configured", not a green safe indicator. Incomplete records and stale/offline data require visible qualification. Do not send automatic academic penalties or reveal individual risk in a GC update.

Policy edits create a new version. Before the later AF increment, decide whether historical sessions keep their original policy or a formally approved correction recalculates the whole term. Show the effect before changing historical interpretation.

## 7. Excuses, files, announcements and reports

### 7.1 Excuse workflow

Use a specific session where possible; allow a limited date range if the actual process needs one. Offer broad reason codes and a short optional explanation. Avoid requiring a diagnosis. Students can see their own submission and review status.

Proposed states are Draft, Submitted, Noted by beadle/Awaiting professor, Professor accepted, Professor declined, More information requested and Withdrawn. Professors have no v1 account, so the main beadle records their external decision with decision date, recorder and a short reference. Display "Professor decision recorded by [beadle]" rather than imply the professor clicked approval. Acknowledgement does not equal acceptance. Validate each transition and keep raw medical details out of decision-reference audit fields.

The user explicitly selected synthetic attachments until privacy and operating requirements are settled. Keep real excuse-document collection disabled while developing the complete private upload workflow. A later activation decision is separate from building the feature.

Submit synthetic attachments directly to private Storage under authenticated policies, not through the static host. Start with PDF, JPEG and PNG, one file per request, proposed 5 MB maximum, and quotas per user/class. Confirm those limits against permitted document examples before real activation. Reject HTML/SVG/executables and zero-byte files. Client checks improve feedback; backend/storage checks enforce limits.

Storage buckets support private access and bucket-level size/type restrictions. RLS and short-lived authorized access must apply to both metadata and objects. Source: [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals).

Model the upload as two stages: reserve an authorized object/request, upload, then finalize metadata after checking the actual object. A failed upload must not create a complete-looking submission. Retry safely; collect abandoned objects through a tested cleanup process. Database and object storage are not one atomic transaction.

Use opaque paths without student names or diagnoses. Prefer authenticated downloads; use short-lived signed URLs only where needed and treat them as bearer access. No URLs in logs, analytics, announcements or reports. Restrict medical document previews; download with a safe disposition rather than embedding active arbitrary content. Keep MIME/header checks and scanning decisions explicit. Do not claim MIME restrictions constitute antivirus scanning. If the team cannot provide acceptable handling for live medical uploads, run the pilot with synthetic files or text-only intake until that gate is resolved.

Client-side image resizing and metadata removal can reduce ordinary task-photo size. Make any medical-image conversion explicit, preserve legibility, and never silently alter documentary evidence. Do not strip or rewrite submitted PDFs as a casual optimization.

### 7.2 Announcements and GC updates

Announcements need draft/published state, title, plain text, category, optional deliverables/deadlines, task photos, author and timestamps. Students see published class content only. Sort with clear local dates. A deadline should include a date and time/zone, or explicitly say "date only"; avoid inventing 11:59 PM.

Generate a copyable, editable preview from selected published announcements. Include subject, date, concise announcement text, deadlines and a stable app link. Never include a roster, absence status, medical reason, private file URL or invitation secret. Use clipboard support with a selectable-text fallback and a small copy confirmation. The user performs the Messenger send.

V1 email reporting means download a report, optionally copy a suggested subject/body, and attach it using the user's existing email client. A `mailto:` link cannot reliably attach the file. Automated email is a separate integration with sender verification, recipient checks, delivery handling, costs and explicit authorization.

### 7.3 PDF reports

Use jsPDF + AutoTable for a landscape matrix and a compact summary. AutoTable supports repeating headers and splitting wide tables; jsPDF needs a suitable embedded font for Unicode names. Sources: [AutoTable options](https://github.com/simonbengtsson/jsPDF-AutoTable), [jsPDF font support](https://github.com/parallax/jsPDF).

Load PDF code only when requested. Fetch a fresh authorized snapshot in a consistent backend transaction, with class/report revision and generation time. Browser generation saves rendering cost; database reads, egress, downloaded fonts and images still have costs.

Include subject/section/term, report interval, held meeting dates, roster, status legend, raw totals, configured policy if relevant, prepared-by field, generation time and page numbers. Exclude medical attachments and detailed reasons. Separate any confidential professor-directed appendix from ordinary class reporting, and only add it after approval.

Test long names, Ñ/ñ and accented characters, duplicate surnames, 60 students, 40-60 sessions, cancelled days, multiple sessions in one day, many pages, grayscale printing and narrow paper. Repeat identifying columns on horizontal splits. Offer a readable summary if a semester-wide grid becomes too dense. Do not add a school seal or claim an official signature without authorization.

Generation progress must be honest and must not be lengthened for ads. If representative exports block the main thread, move pure generation to a Web Worker. Do not add a worker merely to satisfy a pattern without measuring the output.

## 8. Security, privacy and operating responsibilities

Education and health information are sensitive personal information under the Philippine Data Privacy Act. The exact lawful basis, controller/processor roles, university authority, retention and registration duties require review with the appropriate university privacy contact or qualified adviser. Being small or student-run is not an automatic exemption. This document proposes engineering safeguards; it is not a legal determination. Source: [NPC Data Privacy Act](https://privacy.gov.ph/data-privacy-act/).

Before real student data, identify who operates the service, who determines purposes, who handles requests/incidents, whether the professor/university authorizes this workflow, what students are told, what alternatives exist, and how minors are handled. A privacy-notice checkbox alone does not settle those questions.

### 8.1 Backend controls

- RLS on every exposed domain table, with class membership and record ownership predicates. Test direct API calls, not only hidden buttons. Separate confidential contact fields from data students may read.
- Current database memberships determine permission. Do not trust client role fields, email text or editable auth user metadata. Privileged operations must recheck roles on each call.
- Revoke direct mutation rights where a transaction/approval workflow must be the only entry point. Expose small typed RPC contracts. Prefer invoker functions where RLS suffices.
- Where controlled privilege is required, keep the privileged implementation in a non-exposed schema, use explicit authenticated actor/role checks, fixed search path, qualified names, least grants and audited public invoker wrappers. Prevent recursive membership policies. Review function EXECUTE grants and never add `SECURITY DEFINER` simply to make a permission error disappear.
- Views/aggregates must preserve caller permissions or be inaccessible to general clients. A safe table policy does not automatically make every view safe. Source: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [database function security](https://supabase.com/docs/guides/database/functions).
- Limit class creation, join attempts, upload volume, document size and publication payloads. Use server-enforced quotas and rate limits; UI throttling alone is ineffective.
- Sanitize text rendering, prohibit unsafe HTML, use dependency lockfiles, exclude secrets from builds and logs, and set restrictive CSP/security headers. Test CSP against Google login, fonts, Storage and any PDF worker.

### 8.2 Browser and telemetry controls

No third-party ads, session replay or advertising pixels on authenticated pages in the proposed MVP. No medical reasons, names, emails, report contents, private URLs, join tokens or attendance matrices in telemetry. Start with aggregate operational measures and scrubbed errors. Adding Sentry or product analytics is a separate disclosed provider choice, not an automatic installation.

Keep personal query caches in memory; clear on sign-out/account switch. Recoverable drafts are server-side and main-beadle-only. Persistent local/offline recovery is deferred. Unsaved disconnected edits can be lost when the page closes; explain this beside save status. Never persist medical files, signed URLs, whole-class reports or broad authenticated API responses in a general service-worker cache.

### 8.3 Retention, deletion and recovery

Propose attachment retention only as long as the authorized academic process needs it. Record the actual rule before dependent live-data activation; do not invent a legal retention period. Notify users of retention and keep raw medical data out of audit history. A class archive and an account deletion request are separate workflows.

Deletion must account for Auth identity, linked enrollments, attendance obligations, private Storage objects, generated copies under user control, logs, and backup expiry. Do not cascade-delete academic records without checking the applicable policy. Provide an export/correction request path and an operator runbook before public launch.

Maintain separate database and object backups. Supabase database backups do not restore the actual Storage objects. Restore both into an isolated test environment and verify their references. Do not call an untested backup file a recovery strategy. Source: [Supabase backups](https://supabase.com/docs/guides/platform/backups).

John provides best-effort pilot support without guaranteed immediate recovery. Before live activation, document the actual backup interval and demonstrate restore, including measured recovery time and possible loss since the last backup. These are disclosed operating limits, not a promised one-working-day SLA or fixed 24-hour recovery objective. Support covers account loss, handover, erroneous records, outage, quotas, lost devices and suspected exposure.

## 9. Synchronization, mobile behavior and performance

### 9.1 Start with bounded freshness

After a mutation, invalidate only the affected class/session/student queries. Refresh visible data on focus/reconnect and show last-updated time. For a small pilot, use a proposed 30-60 second foreground refresh for student attendance while its screen is open, with no background-tab polling. Tune after observing requests and pilot expectations.

Add one focused authenticated realtime subscription only if this fails the agreed freshness requirement. Use it as an invalidation hint and refetch under RLS, not as a second authoritative data store. Do not broadcast medical content or an entire class attendance matrix to every student. Private realtime authorization has its own revocation/cache behavior; small payloads do not remove that design concern. Sources: [Supabase synchronization options](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes), [realtime authorization](https://supabase.com/docs/guides/realtime/authorization).

Count concurrency separately from registered students. A thousand monthly users do not imply a thousand simultaneous sockets, and many classes ending together can create a sharp peak.

### 9.2 Online-first reliability

Changes apply instantly to the local draft and are debounced into the separate server draft while connected. Losing a connection stops publication, keeps current edits in memory, and explains that students still see the last published version. The last confirmed server draft survives a restart; unsaved disconnected edits survive only while the page remains open because persistent local/offline recovery is deferred. State that limitation honestly. Reconnect refetches server/session/draft revisions before saving or publishing. Never replay old writes with silent last-write-wins semantics.

Full offline mode changes the architecture: IndexedDB stores, draft lifetime and device protection, operation queue, dependency ordering, auth expiry, permission revocation, concurrent edits, roster changes, retry semantics and reconciliation UI all need design and tests. If the user selects this requirement, revise estimates and phase dependencies before implementation. A service worker and an install icon alone do not satisfy it.

### 9.3 Measurable proposed targets

Targets are acceptance proposals, not measured results. Confirm representative devices in M0.

- Accessible mobile layout from 360 CSS pixels, no page-wide horizontal overflow; a deliberately scrollable report/roster region may be wider.
- Native controls or equivalent keyboard operation, visible focus, screen-reader status announcements, approximately 44-pixel primary touch targets, 200% zoom and non-color status labels. Aim for WCAG 2.2 AA and verify with both tooling and manual tasks.
- Initial private route budget of about 250 KB gzipped JavaScript excluding lazy PDF/report code. Reassess once auth/router/UI modules are measured; do not sacrifice correctness to hit an arbitrary byte count.
- Normal draft status updates should feel immediate, with proposed under-100 ms local interaction on representative Android and iPhone hardware used by the three beadles.
- Agree on network conditions before promising a time. Aim for useful content within 3 seconds on a warm authenticated mobile visit over a measured normal mobile connection; record cold OAuth flow separately.
- Publish one 30-student pilot session in one transaction, with a proposed p95 below 2 seconds under the tested concurrency/region; use 60 students as an additional capacity check rather than the assumed normal class size.
- No network request per status tap. Lazy-load photos, compress ordinary announcement images, paginate history, and avoid eager downloads of excuse files.
- Reserve image dimensions; use a small icon set and system or self-hosted licensed fonts. Prefer clear static UI to decorative animation.

## 10. Deployment and cost plan

### 10.1 Preferred deployment

Cloudflare now directs new Pages projects toward Workers. Workers Static Assets can serve a Vite build and SPA navigation without creating a custom application server. Static asset requests are currently free and unlimited, with no extra asset storage charge. Executing a Worker has separate pricing; `run_worker_first` can consume the Free request allowance even when an asset exists. Use a static-first configuration and verify deep-link fallback behavior. Sources: [Cloudflare Pages guidance](https://developers.cloudflare.com/pages/), [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

The Supabase project should be placed in a supported region suitable for Philippine users, with Singapore as a candidate if available and appropriate at provisioning. Measure real device latency and consider cross-border processing rather than treating geographic proximity as the only factor. Do not imply a Philippine data-residency guarantee.

### 10.2 Cost stages and the ₱500 ceiling

Use a provider subdomain, free static hosting, Supabase Free, no paid email/analytics, and local encrypted development/backup storage where suitable. Preserve the ₱500 as contingency instead of spending it by default. A custom domain is optional later; renewal pricing matters as much as introductory pricing.

BSP's November 13, 2026 daily rate is ₱63.559 per USD. At that reference rate, $25 is about ₱1,589, $35 about ₱2,225, and $45 about ₱2,860 before taxes/card fees. Those paid scenarios exceed the present budget. This is a dated affordability illustration, not a checkout quote. Source: [BSP daily USD/PHP rates](https://www.bsp.gov.ph/statistics/external/day99_data.aspx).

| Stage | Proposed services | Current base floor | Operational qualification |
| --- | --- | --- | --- |
| Local development | Local app + local Supabase if Docker/resources allow | $0 vendor runtime | Computer/internet/time remain real costs |
| Synthetic preview | Cloudflare static + isolated Supabase Free | $0 within limits | No live student/medical data; may pause |
| Small approved pilot | Same free combination if explicitly accepted | Potentially $0 within limits, plus domain/backups if chosen | Free does not guarantee availability or recovery; keep paper/export fallback |
| Future funded live service, outside current budget | Cloudflare static + one Supabase Pro Micro project | About $25/month base | Requires new funding/approval; backups, taxes and usage are additional |
| Future paid live and staging, outside current budget | Previous + another Micro Supabase project | About $35/month base | Additional project compute; verify actual bill |
| Vercel commercial alternative, outside current budget | Vercel Pro + Supabase Pro | About $45/month base for one deploying seat and Micro project | Seats, staging and usage can increase it |

Supabase currently lists Free with 500 MB database, 1 GB files, 5 GB uncached plus 5 GB cached egress, 50,000 MAU, two active projects, and pausing after one inactive week. Pro starts at $25/month, with compute credit sufficient for one Micro project and daily seven-day database backups. A large MAU allowance does not remove smaller storage, egress, concurrency or support limits. Source: [Supabase pricing](https://supabase.com/pricing).

Vercel's current terms restrict Hobby to personal or noncommercial use. A revenue-generating ad deployment should use an appropriate commercial plan rather than assuming Hobby is eligible. Pro currently has a $20 base platform/deploying-seat price. Sources: [Vercel terms, Hobby section](https://vercel.com/legal/terms), [Vercel Pro pricing](https://vercel.com/docs/plans/pro-plan).

Convex Free or tightly limited $0-base Starter is a credible lower-cost alternative to the $25 Supabase jump if actual measurements justify choosing that architecture. This does not justify implementing both backends or promising an easy migration. Compare function calls, database I/O, files, auth integration, backups and region. Sydney has a 30% usage surcharge; spending controls trade availability against cost when they disable service. Professional at $25 per developer/month is outside the current budget. Sources: [Convex pricing](https://www.convex.dev/pricing), [regions](https://docs.convex.dev/production/regions), [usage controls](https://docs.convex.dev/production/usage-limits).

The budget fallback is to cap the pilot, stop adding classes/uploads before limits, export permitted records while access works, and use the existing attendance process if service is restricted. Never assume an unapproved paid upgrade will rescue an over-quota system. Quota pressure can restrict service rather than merely show a warning. Source: [Supabase quota/egress behavior](https://supabase.com/docs/guides/platform/manage-your-usage/egress).

### 10.3 Model usage before choosing a paid tier

Attendance rows per term = classes × students per class × held sessions. If the three beadle friends initially run one 30-student class each, 40 sessions produce 3,600 records and 90 enrollments. Actual unique students may overlap. The three-class cap is confirmed; 40 meetings is only a workload example, not the six-meeting evaluation or an agreed term calendar. If 100 unique students each join four classes, that is 400 enrollments; at 25 students per class, about 16 groups and 16,000 records over 40 sessions. A larger 100-class deployment at 30 students and 40 sessions yields 120,000 records. Counts exclude indexes, snapshots, corrections, receipts, files, logs and future terms. Measure actual database size instead of promising fixed capacity.

For uploads, 1,000 files averaging 1 MB already consume roughly 1 GB before other stored assets. Files can become the first constraint long before auth MAU. Ordinary task photos and repeated file downloads also drive egress. Set visible quotas and a retention process; do not discover them through a failed medical upload during a deadline.

Monthly cost model:

`hosting + database/auth + extra project compute + storage/egress overages + independent backups + domain annual cost / 12 + optional telemetry/email + taxes/fees + support time`.

Track database size, object bytes/count, egress, active users, concurrent connections, function/RPC rates, errors and backup age. Proposed alerts at 50%, 75% and 90% of key limits create time to act. Provider alerts and spend controls differ and may not impose a universal hard bill cap. Verify what each control actually stops. Gracefully disable new large uploads before impairing attendance reads.

### 10.4 Environments and release workflow

Use the [collaboration plan](collaboration-plan.md) for the shared baseline, file ownership, branch pushes, review and merges. The sequence below applies only to a separately authorized release. Attendance-only releases do not require or activate later attachments/PDFs, and deployment alone does not authorize live records.

Apply this workflow to the named increment only. Attendance-first smoke tests and recovery concern attendance/identity/database data. File and PDF checks below become prerequisites when those later features are built/activated, not before the first evaluation.

1. Local development uses synthetic students and files. Confirm Windows Docker/WSL resources before relying on a full local Supabase stack; if unsuitable, use an isolated hosted development project after authorization.
2. Preview builds use synthetic data and their own backend configuration. Untrusted pull requests must not receive production secrets or a production database target.
3. Use one stable staging hostname for real Google OAuth acceptance. Configure exact allowed origins/callbacks per environment; do not allow broad production wildcard redirects. Source: [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
4. Build with the locked dependencies; run lint, typecheck, domain tests, database permission/transaction tests, browser workflow tests and production build. Add checks only where they provide evidence for actual risk.
5. Apply reviewed, backwards-compatible migrations to staging and verify from a clean schema. Generate database types and check client compatibility.
6. Before production migration, verify fresh database backups, recovery instructions, environment identity and maintenance impact. Object backups become required when attachments are separately activated. Production changes require explicit deployment authorization.
7. Apply compatible schema first, then deploy the frontend. Remove old fields only after clients using the previous release can no longer depend on them. A frontend rollback cannot undo an incompatible schema change.
8. Smoke-test the hosted attendance flow using permitted accounts and synthetic data, including a phone joining from a Messenger link, publication and student refresh. Test private attachment access and PDF download only for a separately approved later release containing them. Complete M4's device, recovery, operating and governance gates and obtain explicit cohort activation authorization before real attendance use.
9. Record release ID, schema version, checks, limitations and rollback reference. No secret values or live attachments in the release record.

Proposed frontend variables are `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and a public app origin/config identifier. These are public build configuration. Google client secret, database passwords and administrative keys belong only in approved provider/CI secret stores. Do not paste them into chat or commit them.

Use TLS and a stable origin. Static hashed assets can have long immutable caching, while the HTML shell needs a revalidation strategy that avoids trapping users on old code. Auth/data endpoints and private documents must not receive a public CDN cache rule. Review CSP, frame restrictions, referrer policy and content-type protections. Keep private app routes unindexed, but remember robots/noindex do not enforce privacy.

## 11. Advertising and sustainability

### 11.1 What the research changes

Google Publisher Policies prohibit ads on screens without publisher content, low-value screens and screens primarily used for alerts/navigation. AdSense placement policies also address private communications, accidental clicks and forced waits before downloads. Consequently, upload progress screens, PDF-generation waits, attendance toggles and an AF alert panel should not be assumed monetizable inventory. A private announcement feed also needs specific policy evaluation. Sources: [Publisher content policy](https://support.google.com/publisherpolicies/answer/11112688?hl=en), [Ad placement policies](https://support.google.com/adsense/answer/1346295?hl=en).

AdSense documents a crawler-login mechanism for protected pages, but its credential-based workflow does not straightforwardly solve a Google-OAuth-only app containing private student records. Do not provide broad student-data access or weaken authentication just to obtain ad review. Source: [AdSense crawler login](https://support.google.com/adsense/answer/161351?hl=en).

Non-personalized advertising is not tracking-free; Google describes cookie use for frequency capping and reporting. Never pass absence status, educational records, medical reasons, email, user IDs or private route parameters to an ad provider or use AF risk for targeting. Source: [Google non-personalized ads](https://support.google.com/adsense/answer/9007336?hl=en).

### 11.2 Recommended funding sequence

1. Run a small ad-free pilot with an explicit cash/time limit. Measure whether it saves beadle time and whether students return because their records are useful.
2. Validate willingness to support operating costs through university/student-organization sponsorship, departmental support, or an optional later class-management plan. These are hypotheses, not signed customers. Keep students' own attendance access out of a coercive payment flow.
3. If the team wants display ads, first identify genuinely useful public content that has an audience independently of private records. Examples could be carefully maintained guidance for class representatives, but do not build a content business solely to pretend private app traffic is eligible ad traffic.
4. Isolate any approved public ad area from the private app, preferably on a separate origin with no shared student session/data. Reassess consent, provider policy and user age. A separate origin reduces some risks; it is not an exemption from privacy obligations.
5. Consider a manually placed, clearly labeled sponsor card without third-party scripts as a separate experiment if campus rules and privacy review permit it. Avoid medical/AF screens and keep it away from attendance controls. Direct sponsorship still needs a real agreement and disclosure.

Do not add countdowns, forced ad views, automatic refresh, extra page transitions or repeated status checks to manufacture impressions. Do not place attendance behind ad completion. Ad failure/ad blocking must never stop records, excuses or reports.

### 11.3 Revenue model without invented Philippine RPMs

Google defines page RPM using estimated earnings divided by pageviews times 1,000. It is a reporting measure, not a promised rate. Source: [AdSense page RPM](https://support.google.com/adsense/answer/112030?hl=en).

Let `E` be monetizable pageviews that are eligible and actually served on approved inventory, `R` be measured page RPM in USD, and `C` be monthly cash operating cost. For a consistent reporting scope, approximate revenue as `E / 1000 × R`. If using impression RPM instead, use served ad impressions as the denominator. Do not mix these measures or multiply by fill rate a second time if the chosen measured RPM already reflects it.

The following rates are arbitrary sensitivity inputs, not local market benchmarks or forecasts:

| Eligible monetized pageviews/month | At $0.25 RPM | At $1 RPM | At $3 RPM |
| --- | --- | --- | --- |
| 5,000 | $1.25 | $5 | $15 |
| 20,000 | $5 | $20 | $60 |
| 50,000 | $12.50 | $50 | $150 |
| 100,000 | $25 | $100 | $300 |

At a $25 cash cost, break-even is 100,000 eligible pageviews at $0.25 RPM, 25,000 at $1, or about 8,334 at $3. At $45, those become 180,000, 45,000 and 15,000. Real cost includes more than the base host bill. Ad income also has payout thresholds/timing and invalid-traffic adjustments, so earned revenue does not mean immediate cash.

For the current ₱500 ceiling, the dated BSP reference conversion is about $7.87. If the project actually spent the entire ceiling monthly, the same hypothetical RPM inputs would require about 31,467, 7,867 or 2,623 eligible monetized pageviews respectively. This is an arithmetic sensitivity check, not evidence that those rates or pageviews are available. Planned base hosting is $0 within free allowances; do not spend ₱500 and then assume ads must reimburse it.

Example usage assumption: 500 active students × 20 active days × 2 pageviews/day = 20,000 private app pageviews. That is not automatically 20,000 ad-eligible views. Under the proposed private-app policy, these contribute zero AdSense views. A public content section would need its own measured traffic. Do not ask users to refresh or click ads to support the service.

Evaluate revenue per active class, cost per active class, support minutes per beadle, attachment growth and semester seasonality. A low-bandwidth utility with a dependable sponsor can be more sustainable than a pageview-maximizing app with uncertain ad eligibility. If the budget requires ads to pay immediately, the public launch plan is not financially established yet.

## 12. Revised milestone roadmap

This replaces the original all-features-before-pilot sequence. The original solo capacity is superseded by the two-developer ownership/checkpoint plan linked above; no delivery date is promised. The former 30-48 focused-day estimate remains withdrawn. Track actual hours, integration and support before forecasting later work. Revisit scope if learning, maintenance or support consumes the available capacity.

Each milestone is a bounded future implementation request. The stack and scope are selected planning decisions, but implementation and external actions still require explicit authorization. All development and demonstrations use synthetic data. Do not postpone security, authorization or data integrity until after real use.

### M0: prepare the smallest testable pilot

The [M0 pilot-readiness package](m0-pilot-readiness.md) records the placeholder cohort, open facts and gates, device checks, comparison procedure, six-meeting worksheet and [synthetic fixtures](fixtures/README.md). It documents preparation, not operational or live-data approval.

Confirm the three class groups, permitted main-beadle identities and representative Android/iPhone browsers. Record the independent operator and best-effort support expectations. Capture the existing attendance process and define how the first two parallel meetings will be compared. The exact class roster and real records are not needed to build synthetic fixtures.

Record missing policy and live-data decisions as gates, not guesses: university/professor guidelines, late/excused weighting, processing authority, privacy notice, contact visibility, retention, correction/deletion handling and incident ownership. AF stays unclassified without confirmed rules; real excuse attachments remain disabled separately.

Deliverables: short decision/gate register and synthetic 20-30-person class examples. Exit: the next milestone can be completed without inventing a rule or collecting real class data.

### M1: establish the selected stack and prove institutional login

Set up strict TypeScript, the minimal React/Vite app, Router/Query, selected controls, test scripts and a mobile shell. Resolve and pin compatible current versions. Initialize Git only with authorization. Keep local, synthetic staging and future production configurations separate.

Add Google-only signup with exact `adnu.edu.ph` eligibility and backend domain enforcement. Request only identity scopes. Provision a development backend or deploy a synthetic frontend only if the approval explicitly includes those external actions. Test a permitted university account on Android and iPhone early, including a Messenger-originated link and normal-browser recovery. Synthetic application records do not make a real sign-in identity anonymous; authorize and disclose any pilot-account test.

Schema/components: minimal profile/eligibility configuration; `GoogleSignIn`, `AppShell`, route/error/connection states. Checks: nonpilot/lookalike domains denied, other login methods disabled, no secret in the client, deep-link refresh, logout clearing and exact callbacks. Exit: a repeatable build plus verified hosted/account behavior if authorized. Institutional blocking pauses rollout; no personal-account workaround.

### M2: classes, stable roster and voluntary student joining

Permit the three main beadles to create at most their agreed three pilot class groups. Provide simple name entry and bulk paste with review. Do not require school IDs, Excel integration or student registration to create an enrollment. One main beadle manages a class; co-beadles receive no management permission.

Students sign in through the class link, submit their roster name and wait for the main beadle to map the account. They cannot browse the roster to claim a name. The mapping reveals existing own history later without generating retroactive absences. Nonregistered class members keep the existing inquiry/correction route and incur no penalty for nonregistration.

Schema: classes, memberships, enrollments, invites, requests and initial audit/receipt infrastructure. Components: `ClassCreateForm`, `ClassSwitcher`, `RosterEditor`, `JoinClass`, `JoinRequestReview`, `InvitePanel`. Checks: class/user isolation, one-manager constraint, fake role/IDs, duplicate names/requests, revoked link, unauthorized roster access and late account linking. Exit: the roster exists independently of logins and account mapping is demonstrably safe.

### M3: complete mobile attendance and student history

Build session creation, an eligible roster snapshot, a mobile status list and simple batch selection using one draft reducer. Default Present is a draft convenience, not a committed record. Save separate main-beadle-only server drafts after a short idle debounce, displaying Unsaved changes, Saving and Draft saved at [time] distinctly.

Publish only after the beadle reviews P/A/L totals and confirms the roster was checked. Publication validates current authority, roster eligibility, operation ID and expected revision, then writes the complete meeting atomically. Never publish on a timer. Make retries safe after a lost response and reject stale two-tab/device edits. Retire the matching draft when publication succeeds.

Show students only their published history with class/meeting dates and freshness. Correct published marks with before/after values, editor, time and reason. Provide Report an attendance issue with the beadle's approved existing contact and copyable meeting details. The student sends the message manually; there is no in-app issue inbox or automatic messaging.

Schema: sessions, session roster, private drafts, attendance records, receipts and audit history. Components: `SessionPicker`, `AttendanceList`, `BatchSelectionBar`, `AttendanceSummary`, `PublishReview`, `ConflictResolver`, `StudentAttendanceHistory`, issue contact action. Checks: draft resume after restart, partial-save rollback, duplicate retry, conflict, changed roster, Unknown/cancelled meetings, late correction, own-history isolation and manual contact fallback. Exit: an entire synthetic meeting works reliably on Android/iPhone for both roles.

The recovery promise is precise: reopening recovers the last confirmed server draft. Disconnected unsaved edits remain only in the open page and may disappear on closure. Block publication while disconnected. Persistent offline storage and queued synchronization remain deferred unless pilot evidence justifies a separately approved change.

### M4: pass the minimum live-pilot gates

Review all exposed tables, RPCs and grants; test RLS through direct API calls using separate identities. Verify complete publication, corrections, contact visibility, logs, browser caches, quotas and error states. Perform meaningful component/browser tests and manual phone/accessibility tasks. Do not build later uploads, PDF templates or keyboard mode merely to reach this milestone.

Document and demonstrate database backup/restore for the current attendance-only data. File-object backup/restore becomes an additional prerequisite when attachment features are later activated; it is not a reason to collect or build files before this pilot. Test provider failure and the existing-process fallback. Record who responds, what best-effort support means and how to preserve/export permitted records while access is available.

Before actual student records, settle processing authority, notice, access, retention and correction/deletion arrangements for registered and nonregistered roster members, including appropriate treatment of under-18 students. Otherwise continue synthetic exercises. Deployment and live-data activation need their own explicit authorization.

Exit: evidence supports a capped three-class trial, or the trial remains synthetic with precise blockers. No promise of immediate recovery or continuous free-tier availability.

### M5: evaluate six held meetings per class

The first two meetings in each of the three classes run alongside the existing process. Compare every record and resolve discrepancies before proceeding. Continue the next four only when recording/recovery is dependable and the applicable class process permits it. Existing recording methods remain a fallback; the pilot does not independently override school requirements.

Measure beadle recording effort including roster setup, saving, publishing, corrections and parallel-entry overhead. Ask students to locate their own latest record without coaching. Nonparticipation in app registration never changes attendance. Track failed/uncertain saves, disputed marks, recovery outcomes, resource usage and operator support time without extra health/identity analytics.

Require zero unresolved confirmed cross-user exposure defects and no silent loss of published updates. An exposure or silent-loss defect stops expansion and triggers appropriate investigation/response. These are not claims that no security issue can exist.

Exit: after six held meetings per class, document whether accurate recording takes less effort and students can independently use their history. A 30% time reduction is not an approved mandatory threshold or promised benefit. Decide explicitly whether to fix the core, add a later feature, repeat a limited trial or stop. Completion never automatically authorizes expansion.

### M6+: later increments, selected using pilot evidence

Retain the detailed domain specifications in sections 5-11, but choose one increment at a time:

| Later increment | Data/components | Acceptance and gate |
| --- | --- | --- |
| Confirmed AF guidance | Versioned policy, calculation functions, `PolicySummary`, `AFMeter` | Obtain guidelines/class examples; verify boundaries, hours/units, lateness, excuses and policy changes; no invented conversion |
| Announcements and distribution | Announcements/assets, composer/feed/deadlines, GC preview/copy | Published-only access, safe text, correct dates and no private attendance/excuse/invite secrets in GC text |
| Professor-decision tracking | Excuse requests and attributed decision history; intake/history/review UI | Beadle notes the external professor decision without pretending professor authentication; clarify accepted excuse effects |
| Synthetic private uploads | Attachment metadata/private Storage, reserve/upload/finalize/cleanup | Synthetic files only; permission, limits, retry, deletion and database-plus-object restore tests; separate live-file authorization |
| Polished reports and semester lifecycle | Snapshot query, jsPDF/AutoTable, report UI, archive/handover | Authorized consistent totals, Unicode/wide tables, mobile downloads, preserved history; no invented official approval |
| Keyboard roll call or face grid | Same draft/publish pathway; optional photo projection | Add only after the mobile workflow works well and user evidence justifies the effort; no new persistence implementation |
| Installability and further offline work | Manifest/static shell if useful; offline architecture only by new scope | Installation is not offline write support; prevent private-data caches and stale-client conflicts |

Ordering depends on the evaluation and each increment's prerequisites. Later schema/specifications are not an instruction to scaffold all features up front. A future public expansion requires revisiting capacity, funding and support. Advertising requires eligible inventory, privacy/provider review, measured economics, a disable path and explicit activation approval. No ad income funds the current pilot assumption.

## 13. Coding conventions and suggested structure

```text
src/
  app/                 router, providers, application shell
  routes/              small route entries and route loading
  features/
    auth/
    classes/
    roster/
    attendance/        draft reducer, commands, UI, queries
    attendance-policy/ pure calculation and policy display
    excuses/
    announcements/
    reports/
  components/ui/       selected shared UI primitives
  lib/                 Supabase client, dates, error translation
  types/               generated database types
supabase/
  migrations/
  tests/
  seed.sql             synthetic fixtures only
tests/e2e/
docs/
  planning/
  research/
  decisions/
  operations/
```

Names are proposed, not files to generate all at once. Keep features small enough that UI, data access and pure rules are readable. Avoid arbitrary file-length rules or generic repositories that conceal authorization.

- One mutation pathway for attendance across list/keyboard/batch modes. Use a reducer for local draft actions and pure functions for derived summaries.
- TanStack Query owns remote state. Query keys include account/class/scope so cached records cannot cross users. Clear on sign-out and permission changes.
- Components handle display and interaction; feature services/hooks call typed APIs; Postgres enforces authorization and invariants. Do not bury policy math in JSX.
- Zod validates submitted shape and bounds, while database constraints/functions repeat the required authoritative checks. Never trust client-computed AF totals or membership roles.
- Use explicit states and typed errors, not scattered booleans. Map permission, conflict, validation, quota, expired session and network failures to actionable messages.
- Do not retry unsafe mutations with new operation IDs. Avoid unlimited query retries or repeated subscriptions from rendering effects.
- Keep client PDFs, report fonts, optional grids and any later analytics out of the initial route bundle.
- Store timestamps consistently; centralize class-local date/deadline formatting. Test midnight boundaries and multiple same-day meetings.
- Use synthetic names, certificates and logs in source/test artifacts. No real teacher/student files, production exports or secrets in Git.
- Pin dependencies, inspect licenses/security advisories, and use the smallest sufficient dependency set. No automatic updates or new services outside approved scope.
- Explain domain choices in short decision records when they are consequential. Do not create ceremonial documents for routine button changes.

## 14. Verification and release gates

### 14.1 Required evidence matrix

| Risk | Necessary evidence |
| --- | --- |
| Cross-student/class exposure | Integration tests using real role identities against API/RLS/Storage, including forged IDs and aggregate/report queries |
| False/default attendance | Opening/dropping a sheet produces no official marks; publication creates complete expected rows atomically |
| Lost response/duplicate submit | Same operation retry returns the same committed result; no duplicated sessions/reviews |
| Concurrent editors | Stale revision produces visible conflict; newer data remains intact |
| Incorrect AF | Approved table-driven examples and boundary cases pass, including Unknown/cancelled/pending/policy-change cases |
| Medical attachment handling | Object and metadata permissions, quotas, failed-upload cleanup, expiry/deletion and backup restore are demonstrated |
| Report mismatch | PDF is derived from one authorized snapshot and matches UI/raw totals for that revision |
| Hosted auth failure | Actual permitted university Google account works on the stable domain and intended mobile browsers |
| Real device usability | Beadle completes list/keyboard/paper tasks; student joins and checks their record on representative hardware |
| Provider failure or limit | Readable failure states, recovery steps, tested restore and documented operator responsibility |
| Ads/telemetry exposure | Network inspection finds no unapproved third-party scripts or sensitive fields on private routes |

Unit tests alone cannot prove RLS. A hosted screenshot cannot prove no data leaks. A passing browser test cannot prove professor acceptance. Record each type of evidence separately.

### 14.2 Public-launch blockers

The user selected a smaller attendance-only pilot. M4 requires class access, publication integrity, correction history, privacy responsibility, database recovery, budget limits and phone/human acceptance before actual records. AF classification, excuses/uploads and polished reporting remain explicitly deferred; their unresolved gates do not require building them before the trial. A later public release or feature activation needs its own applicable policy/report/file, funding, support and acceptance evidence. Do not describe the full product as ready because the narrower pilot passed.

### 14.3 Risks and confirmed evaluation

| Risk | Response | Relevant milestone |
| --- | --- | --- |
| Institutional Google login blocked | Test Android/iPhone early; legitimate browser recovery, then pause if unresolved; no personal-account workaround | M1 |
| Wrong account-to-roster link | Beadle-only mapping approval; no student roster browsing; duplicate/forged-ID tests | M2 |
| Default Present or private draft leaks into official history | Explicit review/publication and published-only student reads | M3 |
| Two tabs/devices overwrite a record | Revision preconditions, transaction and visible conflict | M3 |
| Disconnected unsaved work lost | Distinct save states; recover last confirmed server draft; disclose closure limitation | M3 |
| Student declines registration | Maintain authorized roster without penalty; existing inquiry channel remains available | M2-M5 |
| Exposure or silent loss of published updates | Stop expansion; investigate/respond before continuation | M4-M5 |
| Free pause/quota or operator unavailable | Three-class cap, usage monitoring, best-effort support and existing-process fallback; no assumed upgrade | M4-M5 |
| Unverified AF or excuse interpretation | Defer classification/effects until confirmed rules; professor remains authority | Later increment |
| Attachment exposure or incomplete file recovery | Synthetic only at first; private authorization and combined object/database restore before live files | Later increment |
| Ads earn nothing | Ad-free capped pilot, zero-revenue budget; later separate funding decision | M5 onward |

Evaluate six held meetings per class for the three classes. Run the first two alongside the existing method and resolve discrepancies before continuing the next four. Measure recording/correction effort and students finding their own history without coaching. Keep individual records private in measurement. No unresolved confirmed exposure defect or silent loss of a published update is acceptable for expansion. Success does not automatically authorize expansion or the next feature. A 30% time reduction remains only an unadopted illustrative hypothesis, not a pass threshold.

## 15. Skills proposed for implementation and later validation

These skills are already listed in this environment. No installation or activation changes are proposed. Read the selected skill at the phase where it becomes relevant. Do not load several competing design/persona workflows or treat a skill as approval to provision services, publish issues, commit or deploy.

| Skill | Proposed use | When |
| --- | --- | --- |
| `implement` | Execute one approved bounded milestone | M1-M4, then individually selected later increments |
| `supabase:supabase` | Current Auth, RLS, migrations and API guidance; Storage when needed later | Relevant backend milestones |
| `supabase:supabase-postgres-best-practices` | Constraints, indexes, queries and RLS performance | M2-M4 and measured later work |
| `building-components` | Reusable controls without unnecessary abstraction | User-interface milestones |
| `forms-and-inputs` | Roster, join, attendance controls and later forms | M2-M3 onward |
| `better-accessibility` | Mobile controls, focus and save/status semantics | M1-M4 and later interfaces |
| `better-layout` | Phone roster and student-history layout | M1-M3 |
| `better-writing` | Honest draft, publication, error and recovery language | Each user-facing flow |
| `performance` | Measure and fix actual bundle/network/render issues | M4 or demonstrated regression |
| `react-doctor` | Focused check after substantial React changes | Relevant milestone boundary |
| `code-review` | Review changed behavior and standards | Milestone boundaries |
| `research` | Recheck vendor facts when a dependent decision needs them | Before provisioning, purchase or changed service choice |

If Vercel is selected instead, use its `deployments-cicd`, `env-vars` and `verification` skills for those tasks. The Cloudflare recommendation does not require installing a Cloudflare skill. Research current official documentation and propose any desired installation separately.

The user invoked `grill-me`, which routes to `grilling`, and confirmed the resulting shared understanding. This revision records those decisions. The interview does not certify implementation security, legal compliance or vendor facts. Any subsequent technical validation should use this revision and both research reports, distinguish remaining gates from settled choices, and avoid reopening choices without evidence.

Suggested validation request:

> Validate `docs/planning/mvp-development-plan.md` together with both files in `docs/research/`. Check requirements coverage, unanswered decisions, attendance/AF correctness, RLS and file access, privacy authority, ad eligibility, total deployment cost, recovery, scope and phase dependencies. Challenge the recommended stack against Convex and the budget. Distinguish sourced facts from assumptions and proposals. Return severity-ranked findings with document locations, evidence, suggested corrections and implementation blockers. Do not implement, provision, publish or change the reviewed documents without approval.

## 16. Milestone implementation requests

Planning choices are confirmed. To start work, explicitly authorize a named milestone and its acceptance checks; list any permitted account, provisioning or deployment actions separately. Do not ask the user to select the already selected stack again.

> Implement milestone [M-number] from revision 3 of this plan, retaining revision 2's attendance requirements and the collaboration ownership/contract/checkpoints. Inspect current instructions/state and completed prerequisites. Stay inside this milestone and its accepted decisions. Use synthetic records and the relevant focused skills. Run meaningful checks, review changes and report actual outcomes and remaining gates. Do not commit, push, provision, deploy, spend money or send project data to another provider unless the approval explicitly names those actions. Explain consequential deviations before proceeding.

Report completed behavior, changed schema/contracts, verification and unverified hosted/manual acceptance at each handoff. Protect unrelated work. A successful build does not establish hosted, device or human acceptance.

## 17. Current authorization and remaining gates

The user confirmed the grilling synthesis and subsequently authorized bounded M1–M4 work, then this collaboration documentation revision. The selected stack, attendance-first scope, three-class cap, optional registration, university-only app access, explicit publication, recovery limits, six-meeting evaluation, best-effort operation and ad-free budget remain settled. The collaborator has frontend design/presentation autonomy within these requirements; John owns backend, behavior, security and integration. See collaboration checkpoints F0–F6 and the file ownership rules before work.

The initial repository bootstrap/import/commit/push is now explicitly authorized. The private remote was rechecked empty before preparation. Collaborator invitation, protection/CI configuration and any new hosted mutation still require separately named authorization. The existing M3 deployment does not contain M4 fixes. Remaining policy/privacy/contact/retention details gate dependent use or activation. M5 has not started. Later AF, excuses, attachments, reports and monetization retain their separate prerequisites. Neither collaboration nor a completed pilot authorizes expansion, charges or public launch.
