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

run(
  "no-stroke-opacity",
  [
    `const a = <svg opacity={0.6}><path d="M0 0" stroke="currentColor" /></svg>`,
    `const a = <g className="opacity-60"><path stroke="#fff" /></g>`,
    `const a = <path stroke="#ffffff" />`,
    `const a = <path stroke="#fff" strokeOpacity={1} />`,
    `const a = <path stroke="transparent" />`,
    `const a = <path stroke="rgb(0 0 0)" />`,
    `const a = <path stroke="rgba(0, 0, 0, 1)" />`,
    `const a = <path className="stroke-foreground stroke-border" />`,
    `const a = <path className="stroke-foreground/100" />`,
    `const a = <path className="stroke-[#ffffff] stroke-2" />`,
    `const s = { stroke: "currentColor" }`,
    `const line = new google.maps.Polyline({ strokeColor: "#fff", strokeOpacity: 0.5 })`,
    `const s = { strokeOpacity: 0.5 }`,
  ],
  [
    bad(`const a = <path stroke="currentColor" strokeOpacity={0.5} />`),
    bad(`const a = <path strokeOpacity="0.4" />`),
    bad(`const a = <path stroke-opacity="0.4" />`),
    bad(`const a = <path stroke="rgba(0,0,0,0.5)" />`),
    bad(`const a = <path stroke="hsla(10 20% 30% / 0.5)" />`),
    bad(`const a = <path stroke="rgb(0 0 0 / 50%)" />`),
    bad(`const a = <path stroke="#ffffff80" />`),
    bad(`const a = <path stroke="#fff8" />`),
    bad(`const a = <path stroke={dark ? "#fff" : "rgba(255,255,255,.4)"} />`),
    bad(`const a = <ArrowRight className="stroke-foreground/45" />`),
    bad(`const a = <path className="stroke-foreground/[0.07]" />`),
    bad(`const a = <path className="md:${"stroke-" + "border/50"}" />`),
    bad(`const a = <path className="stroke-[#ffffff80]" />`),
    bad(`const a = <path className="stroke-[rgba(0,0,0,0.5)]" />`),
    bad(`const a = <path className="stroke-opacity-50" />`),
    bad(`const a = <path className="[stroke-opacity:0.5]" />`),
    bad(`const a = <path style={{ strokeOpacity: 0.5 }} />`),
    bad(`const a = <path style={{ stroke: "rgba(0,0,0,.5)" }} />`),
    bad(`const a = <path className={cn("w-4", cond && "stroke-foreground/35")} />`),
  ]
)

run(
  "svg-stroke-token",
  [
    `const a = <path strokeWidth="var(--stroke-width)" />`,
    `const a = <path strokeWidth={STROKE_WIDTH} />`,
    `const a = <path strokeWidth={strokeWidth} />`,
    `const a = <path strokeWidth={tokens.hairline * 2} />`,
    `const a = <path strokeWidth={0} />`,
    `const a = <path strokeWidth="inherit" />`,
    `const a = <path className="stroke-[var(--stroke-width)]" />`,
    `const a = <path className="stroke-foreground stroke-0" />`,
    `const a = <path className="stroke-[#fff]" />`,
    `const s = { strokeWidth: 3 }`,
    `const a = <div style={{ strokeWidth: HAIRLINE }} />`,
  ],
  [
    bad(`const a = <path strokeWidth={2} />`),
    bad(`const a = <path strokeWidth="1.5" />`),
    bad(`const a = <path stroke-width="2" />`),
    bad(`const a = <ArrowRight strokeWidth={1.75} />`),
    bad(`const a = <path strokeWidth={active ? 2 : STROKE} />`),
    bad(`const a = <path strokeWidth={width ?? 3} />`),
    bad(`const a = <path strokeWidth={1 + 1} />`),
    bad(`const a = <path className="stroke-2" />`),
    bad(`const a = <path className="md:${"stroke-" + "3"} stroke-foreground" />`),
    bad(`const a = <path className="stroke-[2.5]" />`),
    bad(`const a = <path className="stroke-[1.25px]" />`),
    bad(`const a = <path style={{ strokeWidth: 2 }} />`),
  ]
)
