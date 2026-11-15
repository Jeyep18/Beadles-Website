// Public static deployment and anonymous denials only. No user session or records.
// The existing M2 check also verifies routes and the deployed JS SHA-256.
import "./check-m2-staging.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.staging.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const at = line.indexOf("=");
      return [
        line.slice(0, at),
        line.slice(at + 1).replace(/^["']|["']$/g, ""),
      ];
    }),
);
assert.equal(env.VITE_SUPABASE_URL, "https://riuqcidncnxfmlfnhrnx.supabase.co");
assert.equal(
  env.VITE_APP_ORIGIN,
  "https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev",
);
const headers = {
  apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
  "Content-Type": "application/json",
};
for (const table of [
  "class_sessions",
  "attendance_drafts",
  "session_roster",
  "attendance_records",
  "attendance_corrections",
  "class_attendance_contacts",
]) {
  const response = await fetch(
    `${env.VITE_SUPABASE_URL}/rest/v1/${table}?select=*`,
    { headers },
  );
  assert.equal(response.status, 401, `Anonymous ${table} must be denied`);
  console.log(`PASS anonymous ${table} denied`);
}
const placeholder = "00000000-0000-4000-8000-000000000000";
for (const [fn, body] of [
  ["m3_workspace", { p_class: placeholder }],
  [
    "m3_command",
    {
      p_action: "publish",
      p_input: {
        class_id: placeholder,
        session_id: placeholder,
        operation_id: placeholder,
      },
    },
  ],
]) {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 401, `Anonymous ${fn} must be denied`);
  console.log(`PASS anonymous ${fn} denied`);
}
const shell = await fetch(`${env.VITE_APP_ORIGIN}/access`);
assert.equal(shell.headers.get("referrer-policy"), "no-referrer");
assert.equal(shell.headers.get("x-content-type-options"), "nosniff");
assert.equal(shell.headers.get("x-frame-options"), "DENY");
assert.ok(
  shell.headers
    .get("content-security-policy")
    ?.includes("frame-ancestors 'none'"),
);
console.log("PASS staging security headers");
console.log(
  "M3 staging smoke checks passed. Authenticated phone acceptance remains separate.",
);
