// House lint pack. See rules.js for the rules and their messages.
// Source of truth: manglekuo/packages/eslint-config/house/.
// ssh.ldn keeps a verbatim copy in eslint-house-pack/ (edit here, then copy).

import fs from "node:fs"
import path from "node:path"

import * as r from "./rules.js"

/**
 * Legacy hits are recorded in `eslint-house-baseline.json` next to the eslint
 * config that is running (one file per app). A file may keep exactly the
 * recorded number of hits for a rule. One more hit, and every hit in that
 * file is reported. Fewer hits than recorded is reported too, so a cleanup is
 * locked in. Regenerate with `pnpm lint:house-baseline`. Set
 * HOUSE_BASELINE=off to ignore the baseline (the generator does this).
 */
const baselineCache = new Map()
function loadBaseline() {
  if (process.env.HOUSE_BASELINE === "off") return {}
  const file = path.join(process.cwd(), "eslint-house-baseline.json")
  if (!baselineCache.has(file)) {
    let data = {}
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"))
    } catch {
      // No baseline: every hit is reported.
    }
    baselineCache.set(file, data)
  }
  return baselineCache.get(file)
}

function withBaseline(ruleName, rule) {
  return {
    ...rule,
    create(context) {
      const reports = []
      const proxy = Object.create(context, {
        report: { value: (descriptor) => reports.push(descriptor) },
      })
      const visitors = rule.create(proxy)
      const rel = path.relative(process.cwd(), context.filename).split(path.sep).join("/")
      const allowed = loadBaseline()[rel]?.[`house/${ruleName}`]?.count ?? 0
      const flush = () => {
        if (reports.length === allowed) return
        if (reports.length > allowed) {
          reports.forEach((d) => context.report(d))
          return
        }
        context.report({
          loc: { line: 1, column: 0 },
          message:
            `house/${ruleName}: this file has ${reports.length} hit(s) but the baseline allows ${allowed}. ` +
            "Good, you fixed some. Fix: run `pnpm lint:house-baseline` at the repo root to lower the baseline.",
        })
      }
      const previousExit = visitors["Program:exit"]
      return {
        ...visitors,
        "Program:exit"(node) {
          if (previousExit) previousExit(node)
          flush()
        },
      }
    },
  }
}

const rawRules = {
  "no-eyebrow-caps": r.noEyebrowCaps,
  "min-input-font-size": r.minInputFontSize,
  "no-placeholder-text": r.noPlaceholderText,
  "no-unicode-back-arrow": r.noUnicodeBackArrow,
  "no-surface-shell-clip": r.noSurfaceShellClip,
  "dialkit-touch-css": r.dialkitTouchCss,
  "no-hardcoded-hex-class": r.noHardcodedHexClass,
  "no-adhoc-page-width": r.noAdhocPageWidth,
  "no-blur-scrim": r.noBlurScrim,
  "no-dash-in-copy": r.noDashInCopy,
  "no-stroke-opacity": r.noStrokeOpacity,
  "svg-stroke-token": r.svgStrokeToken,
}

export const plugin = {
  meta: { name: "eslint-plugin-house", version: "0.1.0" },
  rules: Object.fromEntries(
    Object.entries(rawRules).map(([name, rule]) => [name, withBaseline(name, rule)])
  ),
}

const SOURCE = ["**/*.{js,jsx,ts,tsx,mjs}"]

/** UI rules that apply to any of Mangle's apps. */
export const houseUi = [
  {
    files: SOURCE,
    plugins: { house: plugin },
    rules: {
      "house/no-eyebrow-caps": "error",
      "house/min-input-font-size": "error",
      "house/no-placeholder-text": "error",
      "house/no-dash-in-copy": "error",
      "house/no-stroke-opacity": "error",
      "house/svg-stroke-token": "error",
    },
  },
]

const TSL_FILES = [
  "**/*shader*.{ts,tsx,js,jsx}",
  "**/*tsl*.{ts,tsx,js,jsx}",
  "**/*three*.{ts,tsx,js,jsx}",
  "**/*globe*.{ts,tsx,js,jsx}",
  "**/*webgpu*.{ts,tsx,js,jsx}",
]

/** Obsolete Three.js TSL imports and timers (from the old tsl.mdc table). */
export const houseTsl = [
  {
    files: TSL_FILES,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "three/nodes",
              message: "`three/nodes` is gone. Fix: import from `three/tsl` instead.",
            },
            {
              name: "three",
              allowTypeImports: true,
              message:
                "TSL needs the WebGPU build. Fix: use `import * as THREE from \"three/webgpu\"` instead of `three`.",
            },
            {
              name: "three/tsl",
              importNames: ["timerGlobal", "timerLocal", "timerDelta"],
              message:
                "`timerGlobal` and `timerLocal` are obsolete: use `time`. `timerDelta` is obsolete: use `deltaTime`. " +
                "For example `oscSine(timerGlobal)` becomes `oscSine(time)` or `oscSine()`.",
            },
          ],
        },
      ],
    },
  },
]

/** Theme colours only: no `bg-[#hex]` style classes. */
export const houseColours = [
  {
    files: SOURCE,
    plugins: { house: plugin },
    rules: { "house/no-hardcoded-hex-class": "error" },
  },
]

/** Extra rules for the manglekuo monorepo (design system, DialKit, TSL). */
export const houseManglekuo = [
  ...houseUi,
  ...houseColours,
  ...houseTsl,
  {
    files: SOURCE,
    plugins: { house: plugin },
    rules: {
      "house/no-unicode-back-arrow": "error",
      "house/no-surface-shell-clip": "error",
      "house/dialkit-touch-css": "error",
    },
  },
  {
    files: ["**/app/**/page.tsx", "**/app/**/layout.tsx"],
    plugins: { house: plugin },
    rules: { "house/no-adhoc-page-width": "error" },
  },
  {
    files: ["**/app/tools/**/*.tsx"],
    plugins: { house: plugin },
    rules: { "house/no-blur-scrim": "error" },
  },
]
