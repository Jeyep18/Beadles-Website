// Read-only public deployment/anonymous-denial checks. No user session is read.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
const origin = "https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev";
assert.equal(env.VITE_APP_ORIGIN, origin);
assert.equal(env.VITE_SUPABASE_URL, "https://riuqcidncnxfmlfnhrnx.supabase.co");
assert.match(env.VITE_SUPABASE_PUBLISHABLE_KEY, /^sb_publishable_/);
for (const path of ["/", "/access", "/access/classes", "/access/account", "/auth/callback", "/help"]) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200);
  console.log(`PASS public route ${path}`);
}
assert.equal((await fetch(origin + "/assets/not-present-m2.js")).status, 404);
const html = await (await fetch(origin + "/auth/callback")).text();
const asset = html.match(/src="([^"]+\.js)"/)?.[1];
assert.ok(asset);
const remote = Buffer.from(await (await fetch(origin + asset)).arrayBuffer());
const local = readFileSync(`dist${asset}`);
assert.equal(
  createHash("sha256").update(remote).digest("hex"),
  createHash("sha256").update(local).digest("hex"),
);
console.log("PASS hosted JavaScript equals the reviewed local staging build");
const headers = {
  apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
  "Content-Type": "application/json",
};
for (const table of [
  "classes",
  "enrollments",
  "join_requests",
  "class_invites",
]) {
  const response = await fetch(
    `${env.VITE_SUPABASE_URL}/rest/v1/${table}?select=id`,
    { headers },
  );
  assert.equal(response.status, 401);
  console.log(`PASS anonymous ${table} denied`);
}
// Intentionally invalid, non-bearer marker. No invitation or user credential sent.
const canary = "m2_logging_canary_20261114_synthetic_not_a_token";
for (const fn of ["m2_command", "activate_pilot_permission"]) {
  const body =
    fn === "m2_command"
      ? {
          p_action: "request_join",
          p_input: {
            token: canary,
            roster_name: "Synthetic canary",
            operation_id: "00000000-0000-4000-8000-000000000000",
          },
        }
      : {};
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.text()).includes(canary), false);
  console.log(`PASS anonymous ${fn} denied without reflecting input`);
}
console.log(
  "Staging smoke checks passed; no authenticated account or class data used.",
);
