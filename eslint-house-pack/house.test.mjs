// Run with: node --test house/house.test.mjs  (from packages/eslint-config)
// Test code is plain JS plus JSX, so the default parser is enough.
import { describe, it } from "node:test"
import { RuleTester } from "eslint"

import { plugin } from "./index.js"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const tester = new RuleTester({
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
    sourceType: "module",
  },
})

const run = (name, valid, invalid) => tester.run(name, plugin.rules[name], { valid, invalid })
const bad = (code, n = 1) => ({ code, errors: n })

run(
  "no-eyebrow-caps",
  [
    `const a = <p className="text-sm font-medium text-muted-foreground" />`,
    `const a = <abbr className="uppercase" />`,
    `const a = <p className="tracking-wide text-sm" />`,
    `const a = <p className="uppercase tracking-tight" />`,
    `const a = <p className="uppercase tracking-[-0.02em]" />`,
    `const a = cn("uppercase", "tracking-tight")`,
    `const s = { textTransform: "uppercase" }`,
    `const s = { textTransform: "uppercase", letterSpacing: 0 }`,
  ],
  [
    bad(`const a = <p className="text-xs font-medium tracking-wide uppercase" />`),
    bad(`const a = <p className="uppercase tracking-widest" />`),
    bad(`const a = <p className="md:uppercase md:tracking-wider" />`),
    bad(`const a = <p className="uppercase tracking-[0.08em]" />`),
    bad(`const a = <p className={cn("text-xs", "uppercase", cond && "tracking-wide")} />`),
    bad("const a = `uppercase ${x} tracking-wide`"),
    bad(`const s = { textTransform: "uppercase", letterSpacing: "0.1em" }`),
  ]
)

run(
  "min-input-font-size",
  [
    `const a = <input className="text-[17px]" />`,
    `const a = <input className="text-lg md:text-xl" />`,
    `const a = <Input className="text-[1.0625rem]" />`,
    `const a = <input type="checkbox" className="text-sm" />`,
    `const a = <p className="text-sm" />`,
    `const a = <input style={{ fontSize: 17 }} />`,
    `const a = <input className="text-muted-foreground" />`,
  ],
  [
    bad(`const a = <input className="text-sm" />`),
    bad(`const a = <Input className={cn("w-full", "text-base md:text-sm")} />`),
    bad(`const a = <textarea className="text-[16px]" />`),
    bad(`const a = <Textarea className="text-[1rem]" />`),
    bad(`const a = <input className="text-xs/6" />`),
    bad(`const a = <input style={{ fontSize: 14 }} />`),
  ]
)

run(
  "no-placeholder-text",
  [
    `const a = <input aria-label="Name" />`,
    `const a = <input placeholder="" />`,
    `const a = <input placeholder=" " />`,
    `const a = <input placeholder={undefined} />`,
  ],
  [
    bad(`const a = <input placeholder="Search" />`),
    bad(`const a = <Input placeholder={"Type here"} />`),
    bad("const a = <Input placeholder={`Type here`} />"),
  ]
)

run(
  "no-unicode-back-arrow",
  [`const a = <BackLink label="Tools" />`, `const a = <p>Next →</p>`],
  [bad(`const a = <a>← Back</a>`), bad(`const a = "← Back"`), bad("const a = `← ${x}`")]
)

run(
  "no-surface-shell-clip",
  [
    `const a = <div className="surface-shell p-4" />`,
    `const a = <div className="surface-media-well overflow-hidden" />`,
    `const a = <div className="surface-shell shadow-none" />`,
    `const a = <div className="surface-shell-glass overflow-hidden" />`,
    `const a = cn("surface-shell", "p-4")`,
  ],
  [
    bad(`const a = <div className="surface-shell overflow-hidden" />`),
    bad(`const a = <div className="surface-shell md:overflow-clip" />`),
    bad(`const a = <div className="surface-shell [content-visibility:auto]" />`),
    bad(`const a = <div className="surface-shell shadow-lg" />`),
    bad(`const a = <div className={cn("surface-shell", cond && "x", "overflow-hidden")} />`),
  ]
)

run(
  "dialkit-touch-css",
  [
    `import "dialkit/styles.css"\nimport "@workspace/ui/dialkit-touch.css"\nimport x from "y"`,
    `import "other.css"`,
  ],
  [
    bad(`import "dialkit/styles.css"\nimport x from "y"`),
    bad(`import "dialkit/styles.css"`),
    bad(`import "dialkit/styles.css"\nimport "./local.css"\nimport "@workspace/ui/dialkit-touch.css"`),
  ]
)

run(
  "no-hardcoded-hex-class",
  [
    `const a = <div className="bg-primary text-[0.8rem] border-border/60" />`,
    `const a = <div className="bg-[var(--x)]" />`,
  ],
  [
    bad(`const a = <div className="bg-[#ff0000]" />`),
    bad(`const a = <div className="md:text-[#333]/50" />`),
    bad(`const a = <div className="hover:border-[#abcdef12]" />`),
  ]
)

run(
  "no-adhoc-page-width",
  [`const a = <div className="max-w-2xl" />`, `const a = <div className="max-w-6xl" />`],
  [bad(`const a = <div className="mx-auto max-w-4xl px-4" />`), bad(`const a = <div className="lg:max-w-7xl" />`)]
)

run(
  "no-blur-scrim",
  [
    `const a = <div className="fixed inset-0 bg-black/40" />`,
    `const a = <div className="absolute inset-0 backdrop-blur-sm" />`,
  ],
  [bad(`const a = <div className="fixed inset-0 z-50 backdrop-blur-md" />`)]
)

run(
  "no-dash-in-copy",
  [
    `const a = <p>Open the map, then pick a line.</p>`,
    `const a = <p>2020–2024</p>`,
    `const a = <p>well-known</p>`,
    `const a = <img alt="A quiet street" />`,
  ],
  [
    bad(`const a = <p>Open the map — then pick a line.</p>`),
    bad(`const a = <p>Open the map – then pick a line.</p>`),
    bad(`const a = <img alt="A street — at night" />`),
  ]
)
