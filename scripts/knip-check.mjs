// knip with a baseline: legacy findings pass, NEW findings fail.
// Usage (repo root):  pnpm knip           check against knip-baseline.json
//                     pnpm knip:baseline  rewrite the baseline (only with Mangle's OK)
// knip finds unused files, exports, types and dependencies. Config: knip.json.
// A finding is keyed `type|file|name`, with no line number, so moving code does not
// create "new" findings. Exit 0 = nothing new, 1 = new findings, 2 = knip did not run.

import { spawnSync } from "node:child_process"
import fs from "node:fs"

const BASELINE = "knip-baseline.json"
const update = process.argv.includes("--update")

const run = spawnSync("pnpm", ["exec", "knip", "--reporter", "json", "--no-exit-code"], {
  encoding: "utf8",
  maxBuffer: 256 * 1024 * 1024,
})
let report
try {
  report = JSON.parse(run.stdout)
} catch {
  console.error(`knip did not return JSON.\n${(run.stderr || run.stdout).slice(0, 2000)}`)
  process.exit(2)
}

const found = new Set()
for (const issue of report.issues) {
  for (const [type, items] of Object.entries(issue)) {
    if (!Array.isArray(items)) continue
    for (const item of items) found.add(`${type}|${issue.file}|${item.name}`)
  }
}

if (update) {
  fs.writeFileSync(BASELINE, JSON.stringify([...found].sort(), null, 2) + "\n")
  console.log(`knip: baseline written, ${found.size} legacy finding(s)`)
  process.exit(0)
}

const baseline = new Set(fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : [])
const fresh = [...found].filter((k) => !baseline.has(k)).sort()
const fixed = [...baseline].filter((k) => !found.has(k)).length

if (fresh.length > 0) {
  console.error("knip: new findings that are not in the baseline:")
  for (const key of fresh) {
    const [type, file, name] = key.split("|")
    console.error(`  ${type}: ${file}${name && name !== file ? ` (${name})` : ""}`)
  }
  console.error(
    `\nknip: ${fresh.length} new finding(s). Fix: use the code, delete it, or drop the export/dependency. ` +
      "If a file is loaded in a way knip cannot see (dynamic import path), add it to `entry` in knip.json. " +
      "Do not add findings to knip-baseline.json without Mangle's OK."
  )
  process.exit(1)
}
console.error(
  `knip: ok, no new findings (${found.size} legacy in the baseline` +
    (fixed > 0 ? `, ${fixed} baseline entries are fixed: run \`pnpm knip:baseline\` to lower it` : "") +
    ")"
)
