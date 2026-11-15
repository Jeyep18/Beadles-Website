# Synthetic pilot fixture

**SYNTHETIC ONLY.** All people, identifiers, account references, dates, meetings, observations and decisions are invented. They are not actual class records, university policies or evidence that an application works. Coincidental resemblance to a real name does not identify a participant.

[synthetic-pilot-a.json](synthetic-pilot-a.json) contains one 24-person example class. [M0 readiness](../m0-pilot-readiness.md) explains the later pilot procedure; [revision 2](../mvp-development-plan.md) owns the requirements.

## Roster and identities

The roster has stable fictional identifiers `SYN-A-001` through `SYN-A-024`. These represent enrollment identity, not a requirement to collect school IDs. Match rows by enrollment ID, never by surname or row position. Amihan Cruz and Tomas Cruz deliberately share a surname. Peña, Quiñones and Ñolasco exercise ñ/Ñ display and search preservation.

The base snapshot has 16 registered members with approved synthetic account links and eight unregistered members with null account references. No email addresses, credentials or actual login identities are included. `SYN-ACCOUNT-*` labels cannot authenticate. A later real app still requires `adnu.edu.ph` Google authentication and approved access; the fixture provides no exception.

`later_link_example` is a separate event after H2. It does not mutate the base roster. Once SYN-A-017 registers and the main beadle approves the mapping, that member should see their existing H1/H2 published marks. Account creation must not create retroactive absences. Unregistered members already receive marks based on attendance.

## Comparison and correction exercises

Marks are P = Present, A = Absent and L = Late. Every snapshot explicitly lists all 24 enrollments, including unregistered members. Missing records in other exercises must remain Unknown, not default to P or A. The JSON is a planning example, not a migration, database schema or app seed command.

| Meeting/snapshot | P | A | L | Expected use |
| --- | ---: | ---: | ---: | --- |
| H1 existing snapshot | 20 | 3 | 1 | Contains an invented missing-signature error |
| H1 confirmed private draft | 21 | 2 | 1 | Wrong Cruz selected; draft is not shared |
| H1 agreed published | 21 | 2 | 1 | Correct Cruz and missing-signature decisions reconciled before publication |
| H2 existing snapshot | 21 | 1 | 2 | Includes the invented late-arrival observation |
| H2 initial published | 21 | 2 | 1 | SYN-A-018 incorrectly remains A |
| H2 corrected published | 21 | 1 | 2 | Audited A-to-L correction, revision published-2 |
| H3 confirmed private draft | 21 | 2 | 1 | No published history; recovery exercise only |

1. Compare H1 existing and confirmed draft by enrollment. Find SYN-D01, SYN-D02 and SYN-D03. The draft and agreed result have equal totals despite two wrong-person marks. This demonstrates why totals alone cannot validate attendance.
2. Reconcile both Cruz rows against the invented observations. Correct the draft and the existing process as specified in the discrepancy records. Unregistered SYN-A-017 is Present despite a missing signature; registration is unrelated to the mark. Compare every final row before accepting agreement.
3. In H2, check observed arrival at exactly 15 minutes for SYN-A-005, which remains P, and at 16 minutes for SYN-A-012, which is L. SYN-A-018 arrived at minute 18 but remained A in the first publication. Apply SYN-C01, retaining old/new value, fictional editor, timestamp, reason and revisions. The corrected publication must match the existing snapshot row for row.
4. In H3, read back confirmed draft-1 at 09:25 Asia/Manila, then make the specified unconfirmed in-memory edit while disconnected and close. Reopening should recover draft-1 with SYN-A-002 still A. Lost unsaved work is the disclosed limitation; losing confirmed draft-1 would be a defect. Recheck the attendance observation before reapplying an edit. H3 is private and contributes no student history or AF result.
5. Exercise the later-link event for SYN-A-017. Expected own published history is H1 P and H2 P; do not disclose classmates or the H3 draft. Nothing in this file proves actual account isolation or recovery. Those require M2-M4 implementation tests.

These three meetings are examples, not a completed six-meeting evaluation. H3 does not demonstrate a successful held-meeting publication. No measured effort, device result, support time, resource use, actual discrepancy resolution or pilot success is claimed. No attachment or AF classification is included. No lates are converted to absences and no excuse decision is inferred.
