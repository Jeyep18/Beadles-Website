# Project memory

## Saved brief and current authorization

- Recorded on November 13, 2026, at the user's explicit request.
- Working name: "The Beadle Dashboard" or a similar name. The name is not final.
- Source: the user's attached "Pasted text.txt" containing the product context, feature specifications, and requested planning outputs.
- The current request authorizes understanding the prompt and saving its instructions. Stack research, the implementation roadmap, application implementation, external writes, and deployment have not been completed or approved by this request.
- No technology stack has been selected. Treat options in shared engineering preferences as candidates, not decisions.
- At this recording, the project directory was empty and was not a Git repository.

## Role and product objective

Act as a senior full-stack software engineer, product architect, and UX expert. Help a small indie/student team plan and build a B2B2C education utility for university class representatives, called beadles, and their classmates. The initial context is Philippine universities.

The product should reduce attendance administration and repeated student messages by giving a class one shared place for attendance, excuse letters, professor announcements, deliverables, and deadlines. Students should be able to see their own attendance and risk of AF, meaning failure due to absences.

Optimize for speed, low data usage, mobile responsiveness, low operating costs, and frictionless entry. Consider PWA potential and real-time or near real-time synchronization. Use client-side processing where suitable to reduce server costs.

## Problem context

- Each subject or class can have an assigned beadle who records attendance, relays announcements, asks professors about classes or instructions, and warns students approaching AF.
- Beadles are expected to attend, retain the professor's instructions, and may be blamed when classmates miss information.
- An existing university attendance/reporting application is sometimes unreliable or incompatible with devices. Beadles fall back to Excel and paper sign sheets.
- Paper sheets can be lost. Late students and students the sheet never reaches can be recorded as absent incorrectly.
- Excuse letters arrive through Messenger and email, where they can be buried, sent to spam, or hidden in message requests. Some students do not know the beadle's contact information.
- Students lack a synchronized view of their attendance and repeatedly message the beadle. Email AF warnings can be missed.
- The proposed product supports attendance alongside class communications. This combination is the intended distinction from the announcement/file workflows described in the brief.
- The brief describes possible expansion across universities and advertising revenue. It does not establish university adoption, partnerships, or validated demand.

## Requested product requirements

### Authentication and class onboarding

- Google OAuth only, using existing university Gmail accounts. No custom passwords.
- Beadles create classes and enter class details, professor contact details, and beadle contact details.
- Each class has a shareable join link that can be posted in Messenger group chats or class streams.
- Students join a class and access its relevant information.

### Manual attendance workflows

- Default-to-present attendance sheet: when the beadle opens a daily sheet, all students are pre-marked Present, and the beadle changes exceptions to Absent or Late.
- Roll call keyboard mode: highlight the current student's name in large text and support fast keyboard marking, with Right for Present and Left for Absent given as example bindings.
- Batch transcription mode: support selecting multiple unsigned names from a paper sheet and marking the selection Absent in one operation.
- Optional early-semester face grid: use Google profile pictures to help beadles associate names with faces. The brief does not request facial recognition.

### Student attendance and excuses

- Students can view their own attendance synchronized with the beadle's record.
- Show an AF danger meter as a visual green/yellow/red progress bar indicating proximity to the absence limit.
- Provide a structured excuse submission form with a date, reason dropdown, and file upload, including medical certificates.
- Route submissions into an organized beadle inbox and approval dashboard.

### Announcements and Messenger distribution

- Beadles post professor announcements, task photos, deliverables, deadlines, and whether classes will meet.
- Students can review class announcements and what happened on a given day.
- A "Generate GC Update" action compiles announcements and deliverables into a clean, emoji-formatted text block.
- Include a permanent footer link directing students back to their AF status in the app.
- The beadle copies and pastes the generated text into the Messenger group chat. Automated Messenger posting is not requested.

### Reporting and advertising

- Generate attendance PDFs for professors in the browser to reduce server processing costs.
- The broader context also requests reports that can be shared by email with professors or students. Whether this means export/share support or automated email delivery remains to be decided.
- Plan UI space for display advertising, such as AdSense, below the AF meter, in the announcements feed, and during loading states such as uploads or PDF generation.
- Advertising is a requested monetization direction. No provider account, ad integration, policy compliance, or revenue is established.

## Planning outputs requested by the source prompt

These are future deliverables from the brief, not completed work.

1. Research and recommend a modern, economical stack for a small team. Cover the frontend framework and UI library, backend/BaaS, database, authentication, file storage, and client-side PDF library. Evaluate mobile use, PWA potential, synchronization, and operating costs.
2. Produce a phased MVP 1.0 implementation guide that the user can feed back to the AI one phase at a time.
3. For each phase, specify core tasks, database/schema requirements, and components. Auth/schema and the beadle attendance dashboard are example phases, not an approved fixed sequence.
4. Establish coding guidelines for state management, component architecture, and client-side processing.

## Decisions still needed

The following are planning questions inferred from the brief. They are not additional approved features or settled requirements.

- University-specific absence limits, late/excused attendance rules, and how to calculate AF risk. Do not invent one universal AF threshold.
- When default Present values become saved records, how corrections work, and how to prevent an unopened or unconfirmed sheet from becoming misleading attendance history.
- Class membership permissions, beadle authority, join-link controls, and whether one person can hold different roles across classes.
- Whether Google sign-in is restricted to specific university domains and how class rosters and names are verified.
- Who approves excuses and what approval changes in attendance calculations.
- Privacy, access, retention, and deletion rules for attendance records and sensitive excuse attachments, including medical certificates.
- Report format and whether a university has an official template. The brief's use of "official" does not establish institutional approval.
- Advertising suitability, provider rules, and its effect on speed, data usage, and student privacy.
- Offline behavior and PWA scope. PWA potential does not yet mean full offline support is required.

## Working rules

- Follow applicable AGENTS.md instructions and the user's shared engineering principles.
- Inspect the current project before proposing implementation. Present intended edits and checks, then wait for explicit plan approval before application changes.
- Approval to save this brief is not approval to build the app, select vendors, install dependencies, initialize Git, commit, push, deploy, spend money, or send project data to another provider.
- Keep future research findings, proposals, approved decisions, implementation status, and verification results distinct.
- Preserve this product intent when planning later phases. Update status only from current evidence and explicit decisions.
