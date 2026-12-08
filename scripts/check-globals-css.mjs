// House check: no new styles in globals.css.
// Compares the working tree with the point where this branch left main
// (or master), and fails if any globals.css gained real lines.
//
//   node scripts/check-globals-css.mjs           branch plus uncommitted work
//   node scripts/check-globals-css.mjs --staged  staged changes only
//   HOUSE_BASE=origin/main node scripts/check-globals-css.mjs
//
// Same file lives in manglekuo/scripts and ssh.ldn/scripts.

import { execFileSync } from "node:child_process"

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
const refExists = (ref) => {
  try {
    git("rev-parse", "--verify", "--quiet", ref)
    return true
  } catch {
    return false
  }
}

const staged = process.argv.includes("--staged")
let diff
if (staged) {
  diff = git("diff", "--cached", "-U0", "--no-color", "--", "*globals.css")
} else {
  const candidates = [process.env.HOUSE_BASE, "main", "master", "origin/main", "origin/master"].filter(Boolean)
  const base = candidates.find(refExists)
  if (!base) {
    console.error("check-globals-css: no main or master branch found. Set HOUSE_BASE to the branch to compare with.")
    process.exit(2)
  }
  diff = git("diff", "-U0", "--no-color", git("merge-base", "HEAD", base).trim(), "--", "*globals.css")
}

const problems = []
let file = null
for (const line of diff.split("\n")) {
  if (line.startsWith("+++ b/")) file = line.slice(6)
  else if (line.startsWith("+") && !line.startsWith("+++")) {
    const text = line.slice(1).trim()
    const isComment = text === "" || text.startsWith("/*") || text.startsWith("*") || text.endsWith("*/")
    if (!isComment) {
      problems.push(file ?? "globals.css")
    }
  }
}

if (problems.length > 0) {
  const counts = new Map()
  problems.forEach((f) => counts.set(f, (counts.get(f) ?? 0) + 1))
  console.error("No new styles in globals.css (Mangle's rule). These files gained lines:")
  for (const [f, n] of counts) console.error(`  ${f}: +${n} line(s)`)
  console.error(
    "\nFix: remove the added lines and style the element with Tailwind classes, or with a CSS file that sits next to " +
      "the component. If a new shared design token is truly needed, stop and ask Mangle first."
  )
  process.exit(1)
}
console.log("globals.css: no new styles.")
