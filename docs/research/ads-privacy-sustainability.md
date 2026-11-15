# Advertising, privacy, and sustainability research

Research date: November 13, 2026, Asia/Manila.

Status: planning evidence and recommendations. No advertising, account setup, deployment, legal filing, or application changes are authorized by this report. Sources are official Google and Philippine National Privacy Commission publications. This report identifies issues for the operator and university privacy contact to resolve; it is not a legal opinion or an AdSense approval prediction.

## Confirmed decisions after grill-me/grilling

The user confirmed the shared understanding and authorized updating the three planning/research documents. No application implementation, provisioning, deployment, ad activation or live-data collection is authorized.

Pilot: attendance core first, three classes with one main beadle each, 20-30 students per class, mostly Android/iPhone. John works alone at provisional five hours per week, operates support best-effort and has no university/sponsor backing. The monthly ceiling is ₱500. No pilot ads, promised revenue or automatic paid upgrade. Stop expansion if free resources/support cannot sustain it.

University Google authentication at `adnu.edu.ph` remains mandatory for every app user. Students can stay on an authorized roster without registering and use the existing correction/inquiry route; nonregistration never counts as absence and never creates a personal-email exception. This means a privacy notice/process must account for roster members who never encounter a signup screen. Allowing under-18 classmates remains the product intent, subject to appropriate live-data safeguards.

All development/demos use synthetic students and attendance. Real records wait for processing authority, notice, access, retention and correction/deletion arrangements. Excuse tracking, synthetic attachments, announcements and polished PDFs are later increments; real medical uploads have an additional separate gate. Professor authority remains final, with external decisions recorded by the beadle. AF classification waits for confirmed guidelines.

Evaluate six held meetings per class, first two in parallel with the existing method. Resolve discrepancies before continuation; stop expansion for unresolved confirmed exposure or silent loss of published records. The primary measures are accurate recording with less effort and students finding their history independently, not traffic/ad impressions. The [full revised plan](../planning/mvp-development-plan.md) owns milestone ordering. Source facts below retain their original research date; this revision does not certify legal compliance or reverify policy.

## Findings that change the proposed MVP

1. Build a useful attendance product with ads disabled for the pilot. Do not budget expected ad revenue as guaranteed operating income.
2. Remove the proposal to show ordinary AdSense ads during upload or PDF loading states from the recommended MVP. Google's policy excludes non-content and behavioral screens, and its placement rules prohibit preset ad waiting before content or downloads. Do not add artificial delays to create impressions. These are policy facts; treating the proposed loading screens as unsuitable inventory is this report's application of them. [Content policy](https://support.google.com/publisherpolicies/answer/11112688?hl=en), [placement policy](https://support.google.com/adsense/answer/1346295?hl=en).
3. Keep attendance/AF screens, excuse forms and attachments, class administration, reports, and private communications free of third-party advertising code. This broader exclusion is an architectural recommendation based on privacy, content evaluation, and accidental-click risks, rather than a Google rule stating that every attendance page is categorically forbidden.
4. Resolve who is authorized to process student records before a real-data pilot. Education and health information are sensitive personal information under Philippine law. A private bucket and Google login do not, by themselves, establish lawful processing. [DPA, Sections 3 and 13](https://privacy.gov.ph/data-privacy-act/).

## Google policy facts and project implications

### Content and placement

Google does not allow its ads on screens without publisher content, with low-value content, under construction, or used for alerts, navigation, or other behavioral purposes. The policy gives no-content error and confirmation screens as examples. A loading spinner and a short status message are therefore a poor candidate for display inventory. A class announcements page could have substantive content, but that alone does not resolve access, privacy, private-communication, or publisher-responsibility concerns. [Screens without publisher content](https://support.google.com/publisherpolicies/answer/11112688?hl=en).

Google's placement rules prohibit encouraging accidental clicks, ads that resemble controls, ads on screens primarily focused on private communication, unrequested refreshes, and preset ad exposure before content or downloads. Keep ads away from attendance buttons, upload controls, danger warnings, and report download buttons. Do not interpret an ordinary account's AdSense display code as permission to invent an interstitial or rewarded-ad implementation. [Ad placement policies](https://support.google.com/adsense/answer/1346295?hl=en).

The broader program policies prohibit artificial impressions, clicking one's own ads, and asking users to click or view ads as support for the project. A small, tightly connected class audience is not an exception. Development, automated tests, and demonstrations should use inert placeholders rather than live paid ads. [AdSense program policies](https://support.google.com/adsense/answer/48182?hl=en).

Do not promise that a particular word count, number of students, amount of traffic, or age of a website ensures approval. Google's eligibility page asks for original, high-quality content and policy compliance. The applicant must be at least 18, with a parent/guardian account route described for younger publishers. That publisher-account age rule is separate from the ages of student visitors. [AdSense eligibility](https://support.google.com/adsense/answer/9724/eligibility-requirements-for-adsense?hl=en-uk).

### Login-protected content

AdSense can serve behind a login after account activation if the publisher sets up crawler access and verifies the site. The documented flow requires a login URL, method, and credentials that return an authenticated cookie. It does not demonstrate a supported Google-OAuth-only crawler flow. This leaves a concrete feasibility question for this project's login design. [Login-protected pages](https://support.google.com/adsense/answer/161351?hl=en).

Do not create a public backdoor, expose class records, weaken Google-only sign-in, share a student's Google credentials, or feed a crawler sensitive records to solve monetization. A synthetic demo does not establish that Google can evaluate the actual private content beside an ad. Keep private views unmonetized until the access and data-disclosure issues have a genuinely acceptable solution.

### Sensitive data and targeting

Google prohibits using its ad platform or code for personalized targeting or audience collection based on sensitive information, including health/medical information. The policy also prohibits certain personalization based on known-under-13 activity or child-directed areas. Attendance risk, medical reasons, excuse categories, and attachment contents must never become ad-targeting or audience segments. [Personalized advertising policy](https://support.google.com/publisherpolicies/answer/15101728?hl=en).

Google prohibits passing data it could recognize as personally identifiable information. Do not send student names, school IDs, emails, class rosters, reasons, medical documents, or identifying URL parameters in ad requests. Avoid logging such content into analytics or error services as well, which is a project recommendation beyond this particular Google rule. [Identifying users policy](https://support.google.com/adsense/answer/10502938?hl=en).

Turning off personalized advertising does not mean that no tracking occurs. Google's documentation says non-personalized ads can still use cookies for frequency capping and aggregate reporting and can use contextual information. This does not resolve a sensitive page's content/access problem. [Personalized and non-personalized ads](https://support.google.com/adsense/answer/9007336?hl=en).

### Minors and consent geography

Google describes no personalization and restricted sensitive ad categories for under-18 Google Accounts in its teen protections policy. That page is not evidence that the app can infer a student's age from university enrollment or that every independent publisher is automatically covered without implementation work. Ask whether 16- or 17-year-olds are in scope before deciding the app's age policy. Do not collect full birth dates merely to make ad segmentation easier. [Teen protections](https://support.google.com/adspolicy/answer/12205906?hl=en).

The app's Philippine focus does not make every visitor geographically Philippine. Google documents certified CMP/TCF requirements for serving ads to visitors in the EEA, UK, and Switzerland. Review current requirements before enabling ads for those visitors; use a regional exclusion until the consent setup is tested if necessary. This is distinct from establishing Philippine lawful processing. [Google CMP requirements](https://support.google.com/adsense/answer/13554020?hl=en).

## Recommended advertising boundaries

| Area | Recommended MVP treatment | Reason |
| --- | --- | --- |
| Login, join flow, errors, loading, success dialogs | No ads or ad scripts | Low-content/behavioral inventory and friction |
| Student attendance and AF meter | No ads or ad scripts | Sensitive educational information and high-stakes interpretation |
| Excuse inbox, submission, medical attachments | No ads or ad scripts | Sensitive health data and private exchanges |
| Attendance entry, roll call, batch editor | No ads or ad scripts | Accidental clicks, keyboard focus, speed and privacy |
| Reports and exports | No ads or ad scripts | Student data and operational documents |
| Private class announcements | No ads in the pilot | Crawler access, private communications classification, content evaluation, and privacy remain unsettled |
| Public product information and useful original guides | Potential future test, after provider approval | Content is independently reviewable and can avoid student data |
| Fixed contextual campus sponsorship | Separate future proposal | Could use first-party assets without behavioral targeting, but still needs appropriate approval, labels and commercial/privacy review |

The user accepted an ad-free pilot, superseding the source brief's AF-meter, feed and loading placements for this pilot. Later advertising remains a separate evidence/eligibility decision; this acceptance does not authorize activation.

A future public content site can use a separate origin from the authenticated app, with no student session cookies, private API credentials, class IDs, join tokens, or student payloads shared into the advertising site. Merely hiding a component does not stop a globally injected script from running. Keep ad code out of the private app's build/layout entirely. If an external public link opens from the app, use a restrictive referrer policy to avoid leaking class routes and tokens. This is a technical recommendation, not a claimed provider mandate.

Do not insert ad revenue or ad engagement into AF messaging. A student should learn what the record says, when it was updated, how it was calculated, and how to request a correction. Do not use exaggerated danger copy to manufacture visits.

## Revenue and cost model

Google defines page RPM as estimated earnings divided by page views, multiplied by 1,000. Page RPM and ad-impression RPM use different denominators. Do not multiply page views by an ad-impression RPM or multiply a measured page RPM by the number of ad slots again. [RPM definition](https://support.google.com/adsense/answer/190515?hl=en).

For planning, use one consistent denominator:

```text
monthly ad revenue = measured monetizable page views × measured page RPM / 1000
break-even page views = monthly cash operating cost × 1000 / measured page RPM
```

Before actual approval and measurement, replace measured RPM with explicitly hypothetical values. For a hypothetical USD 25 monthly cash cost:

| Hypothetical page RPM, not a Philippine benchmark | Page views needed to cover USD 25 |
| --- | ---: |
| USD 0.25 | 100,000 |
| USD 1.00 | 25,000 |
| USD 3.00 | 8,334 |

These numbers are arithmetic sensitivity checks, not expected market rates or an assertion about hosting costs. No credible official source found here establishes the app's eventual Philippine student-traffic RPM.

For example, 1,000 users visiting on 10 days and viewing two pages each produce 20,000 monthly app page views. If only 10% are genuinely eligible and measured as monetizable page views, that is 2,000 relevant views. At a hypothetical USD 1 page RPM, that is USD 2. The 90% excluded here is an illustrative assumption, not a measured ad-blocking or policy exclusion rate. The important product risk is that the most valuable private screens may contribute no ad inventory.

Record at least these monthly figures after an approved ad test: eligible page views, actual earnings, measured page RPM, blocked/unfilled coverage using the provider's defined metrics, invalid-traffic adjustments, hosting/database/storage/egress spend, refunds/taxes if relevant, support time, data use, and user abandonment. Report cash margin separately from margin after developer labor. A favorable month does not demonstrate sustainability across semester breaks.

Set a cash ceiling before growth, keep core attendance independent of the ad service, and test a zero-ad-revenue operating scenario. Public content, transparent sponsorship, optional paid organization features, grants, or institutional support are possibilities for a later business decision, not approved MVP features or assured funding.

## Philippine privacy facts

The DPA includes information about a person's education and health in its definition of sensitive personal information. It requires purpose-limited, proportionate processing and limits retention to what is necessary. Sensitive processing requires an applicable condition under Section 13; a lawful basis for ordinary personal information under Section 12 is not automatically enough. [DPA, Sections 3, 11, 12, 13](https://privacy.gov.ph/data-privacy-act/).

The Education Sector Council's online-learning advisory discusses school accountability, educational information, notice, consent, and minors. It explicitly describes itself as recommendations rather than binding institutional policy. Use it as sector guidance, and obtain the actual university rules and privacy contact's advice. [Education sector advisory](https://www.privacy.gov.ph/wp-content/uploads/2020/10/DP-Council-Education-Sector-Advisory-No.-2020-1.pdf).

The DPA's implementing rules keep the controller accountable for outsourced or internationally transferred personal data and require comparable protection through contractual or other reasonable means. Selecting a nearby cloud region is useful for latency, but does not, by itself, resolve the operator's legal role or cross-border responsibilities. [IRR, Rule XII, Section 50](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/).

NPC Circular 2023-06 applies to government and private-sector processing. NPC describes requirements covering privacy impact assessment, privacy management, access controls, retention, personnel training, and business continuity. It replaced the narrower government-only Circular 16-01. Avoid designing the release checklist around that superseded circular. [NPC circular explanation](https://privacy.gov.ph/npc-issues-circulars-to-strengthen-personal-data-protection-in-ph/), [official FAQ](https://privacy.gov.ph/wp-content/uploads/2024/12/v12-19-2024_FAQ-NPC-Circular-2023-06_NNJ_JDN.pdf).

Registration cannot be dismissed just because the pilot has fewer than 1,000 students or fewer than 250 staff. Section 5 of Circular 2022-04 includes sensitive processing of 1,000 or more people, risk-based triggers, and a provision for automated decision-making/profiling systems. The NPC exemption guidance includes vulnerable subjects and relationship imbalances in its risk questions. Whether the AF calculation falls within those definitions must be assessed with the operator's university/privacy adviser; this report does not decide it. [Circular 2022-04, Section 5](https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf), [exemption guidance](https://privacy.gov.ph/pips-and-pics/exemption/).

NPC breach rules have notification criteria and a 72-hour timetable for qualifying breaches. A pilot needs a named incident owner and a short response procedure before live records. This is not a claim that every failed login or harmless security event requires a notification. [IRR, Rule IX, Section 38](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/), [NPC breach circular](https://privacy.gov.ph/wp-content/uploads/2022/01/sgd-npc-circular-16-03-personal-data-breach-management.pdf).

## Proposed real-data pilot gates

These are engineering/governance gates, not legal certification. Apply attendance/identity obligations before the first real-data trial. Excuse/file/report-specific gates apply to their later increments, not as a requirement to build those features before testing attendance. All development/demos remain synthetic.

1. John is the independent best-effort technical operator; main beadles own class-record decisions and professors decide excuses. Resolve the appropriate processing authority, purposes, recipients and privacy contact before actual records. No university endorsement or authority to appoint a cloud processor is established by the beadle role alone.
2. Establish and record the applicable basis for student attendance and health-document processing, including handling minors and student refusal. Provide an alternative for students who cannot use the app while authority is unresolved.
3. Prepare a short data inventory and privacy impact assessment. Include Google profile data, roster, membership, attendance, excuses, files, announcements, logs, exports, backups, and cloud regions/subprocessors.
4. Publish a comprehensible privacy notice before collection. Separate operational processing from optional advertising or analytics choices. Do not request unrelated contacts, location, or medical details.
5. Confirm report recipients, class roster visibility, beadle succession, staff access, support access, and removal rules. Students should not browse other students' attendance or excuses.
6. Keep excuse attachments private with authorized downloads, short-lived access, tight MIME/size limits, and no public bucket URLs. Do not include filenames, signed URLs, file contents, or medical reasons in analytics, ad requests, shared screenshots, or diagnostic logs. Document a malware/unsafe-file handling approach before uploads become public-use functionality.
7. Establish deletion and retention periods for attendance, attachments, audit records, departed memberships, exports, and backups. Retain medical evidence for the shortest justified period. Do not invent a universal 30-day or end-of-term legal requirement.
8. Support correction requests and human review. AF is an estimate from the configured policy and confirmed records, never a binding academic ruling. Show missing/configuration/stale-data states instead of a false green result.
9. Assess DPO/DPS registration and any exemption process with the actual operator/privacy adviser. Resolve provider agreements and data-subject contact routes.
10. Test permissions using synthetic accounts; test backup restoration, account removal, object deletion, log redaction, lost-device response, and the incident procedure. Keep the pilot synthetic if these gates are not yet ready.

## Settled choices and remaining gates

Settled: independent operation, three-class attendance-first trial, ₱500 monthly ceiling, no pilot ads, voluntary student registration with university-only app access, professor excuse authority, synthetic-first development and separate later medical-file gate. Do not reopen these as unanswered interview questions.

Remaining: actual processing authority and applicable privacy arrangements, including nonregistered roster members and under-18 students; retention/deletion and correction/appeal rules; university/professor guidelines for later AF and excuse effects; appropriate handover/recovery arrangements before dependent use. Public editorial content or contextual sponsorship remains only a future option, not approved work. Zero ad income remains the budgeting assumption, including vacations.

## Source ledger

All links below were consulted on November 13, 2026. Official support pages are changeable and often do not expose a useful publication date. Recheck them at ad activation and before collecting live sensitive records. Older laws/advisories are identified by their actual instrument dates rather than search-engine crawl dates.

| Source | Supports |
| --- | --- |
| [Google screens without publisher content](https://support.google.com/publisherpolicies/answer/11112688?hl=en) | Content/behavioral inventory restrictions |
| [Google ad placement](https://support.google.com/adsense/answer/1346295?hl=en) | Accidental clicks, private communications, refresh and timed exposure |
| [AdSense program policies](https://support.google.com/adsense/answer/48182?hl=en) | Invalid traffic, own clicks, encouraging ad engagement |
| [AdSense eligibility](https://support.google.com/adsense/answer/9724/eligibility-requirements-for-adsense?hl=en-uk) | Original content, applicant age, approval prerequisites |
| [Login-protected page access](https://support.google.com/adsense/answer/161351?hl=en) | Activation and crawler-login method |
| [Personalized advertising](https://support.google.com/publisherpolicies/answer/15101728?hl=en) | Sensitive targeting, child-related restrictions |
| [Publisher policies](https://support.google.com/adsense/answer/10502938?hl=en) | No PII passed to Google ad systems |
| [Non-personalized ads](https://support.google.com/adsense/answer/9007336?hl=en) | Context and remaining cookie use |
| [Teen ad protections](https://support.google.com/adspolicy/answer/12205906?hl=en) | Google's stated under-18 Google Account treatment |
| [CMP requirements](https://support.google.com/adsense/answer/13554020?hl=en) | EEA/UK/Switzerland consent integration |
| [RPM definition](https://support.google.com/adsense/answer/190515?hl=en) | Earnings/denominator formula |
| [DPA, Republic Act 10173](https://privacy.gov.ph/data-privacy-act/) | Sensitive data, lawful processing and privacy principles |
| [DPA implementing rules](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/) | International/outsource accountability; qualifying breach timetable |
| [Education Sector Advisory 2020-1](https://www.privacy.gov.ph/wp-content/uploads/2020/10/DP-Council-Education-Sector-Advisory-No.-2020-1.pdf) | Education guidance, institutional context and minors |
| [NPC Circular 2023-06 explanation](https://privacy.gov.ph/npc-issues-circulars-to-strengthen-personal-data-protection-in-ph/) | Current security requirements replacing 16-01 |
| [NPC Circular 2023-06 FAQ](https://privacy.gov.ph/wp-content/uploads/2024/12/v12-19-2024_FAQ-NPC-Circular-2023-06_NNJ_JDN.pdf) | Government/private scope and processor responsibility |
| [NPC Circular 2022-04](https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf) | Registration triggers, automated decisions/profiling |
| [NPC exemption guidance](https://privacy.gov.ph/pips-and-pics/exemption/) | Risk questions; exemption is not general noncompliance permission |
| [NPC breach circular 16-03](https://privacy.gov.ph/wp-content/uploads/2022/01/sgd-npc-circular-16-03-personal-data-breach-management.pdf) | Incident and qualifying notification procedures |
