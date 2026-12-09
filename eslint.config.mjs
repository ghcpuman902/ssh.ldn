import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// House lint pack: Mangle's written UI rules (see eslint-house-pack/rules.js).
import { houseColours, houseTsl, houseUi } from "./eslint-house-pack/index.js";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...houseUi,
  ...houseColours,
  // eslint-plugin-react still auto-detects via context.getFilename(), removed in ESLint 10.
  // Pinning the version skips that path. See https://github.com/vercel/next.js/issues/89764
  {
    settings: {
      react: { version: "19.2.8" },
    },
  },
  {
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "three/nodes", message: "Use three/tsl instead." }] }],
    },
  },
  // After the repo-wide rule so TSL files get the full list (it includes three/nodes).
  ...houseTsl,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Stryker sandbox and report (pnpm mutate).
    ".stryker-tmp/**",
    "reports/**",
  ]),
]);

export default eslintConfig;
