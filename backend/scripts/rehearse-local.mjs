// Google sign-in cannot run locally, so sessions are signed with a one-time local secret.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const DB_CONTAINER = "supabase_db_Beadle_WebApp";
const API_CONTAINER = "supabase_rest_Beadle_WebApp";
const BACKEND_PORT = 4191;
const APP_ORIGIN = "http://127.0.0.1:4190";
const frontend = fileURLToPath(new URL("../../frontend/", import.meta.url));
const migrations = new URL("../supabase/migrations/", import.meta.url);

const suffix = randomUUID().replaceAll("-", "");
const database = `beadle_rehearsal_${suffix}`;
const apiContainer = `beadle-rehearsal-${suffix.slice(0, 12)}`;
const jwtSecret = randomBytes(32).toString("hex");

const people = Object.fromEntries(
  ["operator", "beadle", "otherBeadle", "student", "outsider"].map((name, index) => [
    name,
    {
      id: `99000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      email: `rehearsal-${name.toLowerCase()}@adnu.edu.ph`,
    },
  ]),
);

function run(command, args, { input = "", ...options } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, options);
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => { stdout += chunk; });
    child.stderr?.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(stdout.trim()) : reject(new Error(stderr.trim() || `${command} exited with ${code}`)));
    child.stdin?.on("error", () => { /* The exit code reports the failure. */ });
    child.stdin?.end(input);
  });
}
const docker = (args, input) => run("docker", args, { input });
const psql = (sql) =>
  docker(["exec", "-i", DB_CONTAINER, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database], sql);

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (body) => createHmac("sha256", jwtSecret).update(body).digest("base64url");
function accessToken({ id }) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    aud: "authenticated", role: "authenticated", sub: id, iat: now, exp: now + 3600,
  })}`;
  return `${body}.${sign(body)}`;
}
function personFor(authorization = "") {
  const [head, payload, signature] = authorization.replace(/^Bearer /, "").split(".");
  if (!signature || sign(`${head}.${payload}`) !== signature) return undefined;
  const { sub } = JSON.parse(Buffer.from(payload, "base64url").toString());
  return Object.values(people).find((person) => person.id === sub);
}
const authUser = ({ id, email }) => ({
  id, email, aud: "authenticated", role: "authenticated",
  app_metadata: { provider: "google" }, user_metadata: {}, created_at: "2027-01-01T00:00:00Z",
});

async function createDatabase() {
  await docker(["exec", DB_CONTAINER, "createdb", "-U", "postgres", "-T", "template0", database]);
  await psql(`
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb,
      is_anonymous boolean default false, banned_until timestamptz
    );
    create table auth.identities (
      user_id uuid references auth.users, provider text, identity_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `);
  const files = (await readdir(migrations)).filter((file) => file.endsWith(".sql")).sort();
  await psql((await Promise.all(files.map((file) => readFile(new URL(file, migrations), "utf8")))).join("\n"));
  await psql(`
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
      ${Object.values(people).map(({ id, email }) => `('${id}','${email}',now(),'{"provider":"google"}')`).join(",")};
    insert into auth.identities(user_id,provider,identity_data)
      select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
    update private.beta_settings
      set operator_user_id='${people.operator.id}', operator_email='${people.operator.email}';
    insert into public.pilot_beadles(user_id) values('${people.otherBeadle.id}');
  `);
}

async function startApi() {
  const [details] = JSON.parse(await docker(["inspect", API_CONTAINER]));
  const uri = details.Config.Env.find((entry) => entry.startsWith("PGRST_DB_URI=")).slice("PGRST_DB_URI=".length);
  assert.ok(URL.canParse(uri), "The local API container has no usable database address.");
  const target = new URL(uri);
  target.pathname = `/${database}`;
  await run("docker", [
    "run", "--rm", "-d", "--name", apiContainer,
    "--network", Object.keys(details.NetworkSettings.Networks)[0],
    "-p", "127.0.0.1::3000",
    "-e", "PGRST_DB_URI", "-e", "PGRST_JWT_SECRET",
    "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon", "-e", "PGRST_DB_MAX_ROWS=1000",
    details.Config.Image,
  ], { env: { ...process.env, PGRST_DB_URI: target.href, PGRST_JWT_SECRET: jwtSecret } });
  const address = (await docker(["port", apiContainer, "3000/tcp"])).split("\n")[0];
  let lastProblem;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const ready = await fetch(`http://${address}/rpc/launch_status`);
      if (ready.ok) return `http://${address}`;
      lastProblem = new Error(`HTTP ${ready.status}`);
    } catch (error) {
      lastProblem = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The local API did not become ready.", { cause: lastProblem });
}

function startBackend(apiUrl) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, `http://127.0.0.1:${BACKEND_PORT}`);
    const cors = {
      "access-control-allow-origin": APP_ORIGIN,
      "access-control-allow-headers": request.headers["access-control-request-headers"] ?? "*",
      "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
    };
    const reply = (status, body) => {
      response.writeHead(status, { ...cors, "content-type": "application/json" });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    try {
      if (request.method === "OPTIONS" || url.pathname === "/auth/v1/logout") return reply(204);
      if (url.pathname === "/auth/v1/user") {
        const person = personFor(request.headers.authorization);
        return person ? reply(200, authUser(person)) : reply(401, { message: "Invalid session" });
      }
      if (!url.pathname.startsWith("/rest/v1/")) return reply(404, { message: "Not part of the rehearsal" });
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const headers = Object.fromEntries(
        ["accept", "authorization", "content-type", "prefer", "range", "accept-profile", "content-profile"]
          .filter((name) => request.headers[name])
          .map((name) => [name, request.headers[name]]),
      );
      if (headers.authorization?.startsWith("Bearer sb_publishable_")) delete headers.authorization;
      const upstream = await fetch(`${apiUrl}${url.pathname.slice("/rest/v1".length)}${url.search}`, {
        method: request.method,
        headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      response.writeHead(upstream.status, {
        ...cors, "content-type": upstream.headers.get("content-type") ?? "application/json",
      });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      console.error("Rehearsal backend request failed:", error);
      if (response.headersSent) response.destroy();
      else reply(502, { message: "Rehearsal backend request failed." });
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(BACKEND_PORT, "127.0.0.1", () => resolve(server));
  });
}

for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => console.error("Stopping. Removing the temporary database first."));

let server;
try {
  await createDatabase();
  server = await startBackend(await startApi());
  const sessions = Object.fromEntries(
    Object.entries(people).map(([name, person]) => [name, { token: accessToken(person), user: authUser(person) }]),
  );
  const code = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["../node_modules/@playwright/test/cli.js", "test", "--config", "playwright.rehearsal.config.ts"],
      {
        cwd: frontend,
        stdio: "inherit",
        env: {
          ...process.env,
          VITE_SUPABASE_URL: `http://127.0.0.1:${BACKEND_PORT}`,
          VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_localrehearsalonly000000",
          VITE_APP_ORIGIN: APP_ORIGIN,
          VITE_LAUNCH_HOLD_OPERATOR_EMAILS: people.operator.email,
          REHEARSAL_DATABASE: database,
          REHEARSAL_SESSIONS: JSON.stringify(sessions),
        },
      },
    );
    child.on("error", reject);
    child.on("close", resolve);
  });
  assert.equal(code, 0, "The rehearsal found a problem. See the test output above.");
  console.log("PASS local launch rehearsal. Hosted Google sign-in, email delivery and physical phones are not covered.");
} finally {
  server?.close();
  for (const cleanup of [
    ["rm", "-f", apiContainer],
    ["exec", DB_CONTAINER, "dropdb", "-U", "postgres", "--if-exists", "--force", database],
  ]) {
    try {
      await docker(cleanup);
    } catch (error) {
      process.exitCode = 1;
      console.error(`Cleanup failed: docker ${cleanup.join(" ")}`, error);
    }
  }
}
