// Creates one encrypted, restore-tested backup. Reads the source only.
// Usage: BACKUP_SOURCE_URL=<url> node backend/scripts/backup/create.mjs --key <public-key.asc> --out <file.gpg> [--ca <root.crt>]
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { exportSource, gpg, packArchive, restoreAndVerify, withPostgres } from "./database.mjs";

const { values } = parseArgs({ options: { key: { type: "string" }, out: { type: "string" }, ca: { type: "string" } } });
const sourceUrl = process.env.BACKUP_SOURCE_URL;
if (!sourceUrl || !values.key || !values.out) throw new Error("BACKUP_SOURCE_URL, --key and --out are required.");
const ca = values.ca && (await readFile(values.ca));

await withPostgres(async (container) => {
  const manifest = await exportSource(container, sourceUrl, ca);
  await restoreAndVerify(container, manifest);
  const archive = await packArchive(container, manifest);
  await gpg(["--batch", "--yes", "--trust-model", "always", "--recipient-file", values.key, "--output", values.out, "--encrypt"], { input: archive });
  console.log(`BACKUP OK: ${Object.keys(manifest.tables).length} tables and account lists restored and matched, migration ${manifest.latestMigration}.`);
});
