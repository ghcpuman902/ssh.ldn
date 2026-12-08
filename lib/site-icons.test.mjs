import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"

const publicIcons = new URL("../public/icons/", import.meta.url)

test("every versioned icon file exists", () => {
  for (const file of [
    "shush-v2.svg",
    "favicon-v2.ico",
    "favicon-v2-32.png",
    "apple-touch-icon-v2.png",
    "icon-v2-96.png",
    "icon-v2-192.png",
    "icon-v2-256.png",
    "icon-v2-512.png",
    "icon-maskable-v2-512.png",
  ]) {
    assert.ok(existsSync(new URL(file, publicIcons)), `${file} exists`)
  }
})
