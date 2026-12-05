import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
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
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
