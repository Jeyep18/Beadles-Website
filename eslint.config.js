import js from "@eslint/js";
import tseslint from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";
import refresh from "eslint-plugin-react-refresh";
import globals from "globals";

const commandOnlyIn = (command, gateway) => ({
  selector: `CallExpression[callee.property.name='rpc'][arguments.0.value='${command}']`,
  message: `Send ${command} through ${gateway} so retries, revisions and receipts keep working.`,
});
const m2Command = commandOnlyIn("m2_command", "features/classes/gateway.ts");
const m3Command = commandOnlyIn("m3_command", "features/attendance/gateway.ts");
const sharedClient = {
  name: "@supabase/supabase-js",
  importNames: ["createClient"],
  message: "Read the shared client from BackendClientContext in lib/backend-client-context.ts.",
};

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "node_modules/**",
      "**/.wrangler/**",
      "**/test-results/**",
      "**/playwright-report/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": hooks, "react-refresh": refresh },
    rules: {
      ...hooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "error",
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", m2Command, m3Command],
      "max-lines-per-function": ["error", { max: 200 }],
    },
  },
  {
    files: ["frontend/src/features/classes/gateway.ts"],
    rules: { "no-restricted-syntax": ["error", m3Command] },
  },
  {
    files: ["frontend/src/features/attendance/gateway.ts"],
    rules: { "no-restricted-syntax": ["error", m2Command] },
  },
  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    ignores: [
      "frontend/src/features/auth/gateway.ts",
      "frontend/src/features/demo/demo-runtime.tsx",
    ],
    rules: { "no-restricted-imports": ["error", { paths: [sharedClient] }] },
  },
  {
    files: ["frontend/src/features/attendance/**/*.{ts,tsx}"],
    ignores: ["frontend/src/features/attendance/use-attendance-draft.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            sharedClient,
            {
              name: "react",
              importNames: ["useReducer"],
              message: "Attendance drafts have one reducer, owned by use-attendance-draft.ts.",
            },
          ],
        },
      ],
    },
  },
);
