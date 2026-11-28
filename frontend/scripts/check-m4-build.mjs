// Bounded local source/build scan. No credential values or Auth stores printed.
import assert from "node:assert/strict";
import {
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
const files = (directory) =>
  readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const assets = files("dist"),
  source = files("src");
assert.equal(
  assets.some((path) => path.endsWith(".map")),
  false,
  "Production source maps should not ship by default",
);
const text = assets.map((path) => readFileSync(path, "utf8")).join("\n");
for (const marker of [
  "SYN-A-001",
  "SYN-PILOT-A",
  "m3-native-1@adnu.edu.ph",
  "m4-recovery-1@adnu.edu.ph",
])
  assert.equal(
    text.includes(marker),
    false,
    "Synthetic test records must not ship",
  );
for (const previewMarker of [
  "beadle.dev-preview-role",
  "Local preview switcher",
  "beadle.demo@adnu.edu.ph",
  "student.demo@adnu.edu.ph",
  "applicant.demo@adnu.edu.ph",
  "createDevPreviewGateways",
  "resolveDevPreviewRole",
])
  assert.equal(
    text.includes(previewMarker),
    false,
    `Dev preview marker must not ship in production output: ${previewMarker}`,
  );
assert.equal(
  /sb_secret_[a-zA-Z0-9_-]{20,}/.test(text),
  false,
  "No secret-key-shaped build value",
);
assert.equal(
  /eyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]{10,}/.test(text),
  false,
  "No JWT-shaped build credential",
);
for (const path of source) {
  const body = readFileSync(path, "utf8");
  assert.equal(
    /console\.(log|debug|info|warn|error)\(/.test(body),
    false,
    `No app diagnostics in ${path}`,
  );
}
for (const path of files("src/features/attendance"))
  assert.equal(
    /localStorage|sessionStorage|indexedDB|caches\.open|serviceWorker\.register/.test(
      readFileSync(path, "utf8"),
    ),
    false,
    "No persistent private attendance cache",
  );
const dependencies = JSON.parse(readFileSync("../package.json", "utf8")),
  lock = JSON.parse(readFileSync("../package-lock.json", "utf8"));
for (const field of ["dependencies", "devDependencies"])
  for (const [name, version] of Object.entries(dependencies[field])) {
    assert.match(version, /^\d+\.\d+\.\d+$/);
    assert.equal(lock.packages[""][field][name], version);
  }
const jsAssets = assets.filter((path) => path.endsWith(".js"));
const totalDecodedJsBytes = jsAssets.reduce(
  (sum, path) => sum + Buffer.byteLength(readFileSync(path, "utf8"), "utf8"),
  0,
);
const result = {
  checkedAt: new Date().toISOString(),
  result: "PASS",
  totalDecodedJsBytes,
  jsAssetCount: jsAssets.length,
  assets: assets.map((path) => ({ path, bytes: statSync(path).size })),
  checks: [
    "no default source maps",
    "no fixture records",
    "no dev-preview harness or fictional preview markers",
    "no secret-key/JWT-shaped build values",
    "no app console logging",
    "no persistent attendance storage",
    "exact dependency pins match lockfile",
    "decoded JS bundle size recorded",
  ],
  limits:
    "Pattern scan only; not proof against every secret encoding or provider/browser cache behavior.",
};
mkdirSync("../docs/planning/evidence", { recursive: true });
writeFileSync(
  "../docs/planning/evidence/m4-build-scan.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(
  `PASS bounded app source/build/privacy scan (${totalDecodedJsBytes} decoded JS bytes); no private values printed.`,
);
