// Synthetic browser-test configuration only. No hosted service is contacted.
import { spawn } from "node:child_process";
import process from "node:process";
const child = spawn(
  process.execPath,
  ["../node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "4174"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      VITE_SUPABASE_URL: "https://synthetic-project.supabase.co",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaa",
      VITE_APP_ORIGIN: "http://127.0.0.1:4174",
    },
  },
);
process.on("SIGTERM", () => child.kill());
process.on("SIGINT", () => child.kill());
child.on("exit", (code) => process.exit(code ?? 1));
