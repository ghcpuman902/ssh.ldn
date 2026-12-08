// Regenerate eslint-house-baseline.json for each app directory given.
// Usage (from the repo root): node packages/eslint-config/house/baseline.mjs apps/web packages/ui
// The baseline records how many house-rule hits each file already has, so old
// code does not block lint while every NEW hit is reported.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const dirs = process.argv.slice(2)
if (dirs.length === 0) {
  console.error("Pass the app directories to baseline, for example: apps/web packages/ui")
  process.exit(1)
}

for (const dir of dirs) {
  const cwd = path.resolve(dir)
  const run = spawnSync("pnpm", ["exec", "eslint", ".", "-f", "json"], {
    cwd,
    env: { ...process.env, HOUSE_BASELINE: "off" },
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  })
  let report
  try {
    report = JSON.parse(run.stdout)
  } catch {
    console.error(`${dir}: eslint did not return JSON.\n${run.stderr}`)
    process.exit(1)
  }
  const out = {}
  let total = 0
  for (const file of report) {
    const rel = path.relative(cwd, file.filePath).split(path.sep).join("/")
    for (const m of file.messages) {
      if (!m.ruleId || !m.ruleId.startsWith("house/")) continue
      out[rel] ??= {}
      out[rel][m.ruleId] ??= { count: 0 }
      out[rel][m.ruleId].count++
      total++
    }
  }
  const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]))
  const target = path.join(cwd, "eslint-house-baseline.json")
  if (total === 0) {
    fs.rmSync(target, { force: true })
  } else {
    fs.writeFileSync(target, JSON.stringify(sorted, null, 2) + "\n")
  }
  console.log(`${dir}: ${total} legacy hit(s) in ${Object.keys(sorted).length} file(s)`)
}
