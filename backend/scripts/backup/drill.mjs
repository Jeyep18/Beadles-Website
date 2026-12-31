// Times a full restore of an encrypted backup into a temporary database, then deletes it.
// Usage: node backend/scripts/backup/drill.mjs --file <backup.gpg> --ledger <deletions.json>
// Ledger: {"classes": ["<class uuid>"], "students": [{"class_id": "...", "enrollment_id": "...", "user_ids": ["..."]}]}
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { gpg, restoreAndVerify, restoredSql, unpackArchive, withPostgres } from "./database.mjs";

const { values } = parseArgs({ options: { file: { type: "string" }, ledger: { type: "string" } } });
if (!values.file || !values.ledger) throw new Error("--file and --ledger are required.");
const ledger = JSON.parse(await readFile(values.ledger, "utf8"));
const quote = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

const started = performance.now();
const archive = await gpg(["--quiet", "--decrypt", values.file]);
await withPostgres(async (container) => {
  const manifest = await unpackArchive(container, archive);
  await restoreAndVerify(container, manifest);
  const [classes, students] = (await restoredSql(container, `
    select private.reapply_deletion_tombstones(
      array(select jsonb_array_elements_text(${quote(ledger.classes)}))::uuid[], null);
    select private.reapply_student_erasures(${quote(ledger.students)});`)).split("\n").map((line) => JSON.parse(line));
  if (classes.failed_count || classes.remaining_expired) throw new Error("Some expired classes could not be deleted after the restore.");
  const remaining = await restoredSql(container, `select count(*) from public.classes
    where id in (select jsonb_array_elements_text(${quote(ledger.classes)})::uuid)`);
  if (remaining !== "0") throw new Error("A deleted class came back after the restore.");
  const returned = await restoredSql(container, `select count(*) from jsonb_to_recordset(${quote(ledger.students)})
    as erased(class_id uuid, enrollment_id uuid) join public.enrollments e on e.id = erased.enrollment_id and e.class_id = erased.class_id`);
  if (returned !== "0") throw new Error("An erased student came back after the restore.");
  const age = (Date.now() - Date.parse(manifest.createdAt)) / 3_600_000;
  console.log(`RESTORE OK in ${((performance.now() - started) / 1000).toFixed(1)} s: ${Object.keys(manifest.tables).length} tables matched, backup is ${age.toFixed(1)} hours old, ledger deletions reapplied: ${classes.tombstones_reapplied} classes, ${students.reapplied} students (${students.skipped} not in this backup).`);
});
