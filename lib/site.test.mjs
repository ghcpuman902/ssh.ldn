import assert from "node:assert/strict"
import { test } from "node:test"

import { getMetadataBase, SITE_URL } from "./site.ts"

test("production, local and unknown environments use the production origin", () => {
  assert.equal(getMetadataBase({}).origin, SITE_URL)
  assert.equal(getMetadataBase({ VERCEL_ENV: "production", VERCEL_URL: "x-abc.vercel.app" }).origin, SITE_URL)
  assert.equal(getMetadataBase({ VERCEL_ENV: "development" }).origin, SITE_URL)
})

test("a preview deploy uses its branch URL, then its deployment URL", () => {
  assert.equal(
    getMetadataBase({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "ssh-ldn-git-fix.vercel.app", VERCEL_URL: "ssh-ldn-abc.vercel.app" }).origin,
    "https://ssh-ldn-git-fix.vercel.app"
  )
  assert.equal(
    getMetadataBase({ VERCEL_ENV: "preview", VERCEL_URL: "ssh-ldn-abc.vercel.app" }).origin,
    "https://ssh-ldn-abc.vercel.app"
  )
})

test("a preview with no URL falls back to production", () => {
  assert.equal(getMetadataBase({ VERCEL_ENV: "preview" }).origin, SITE_URL)
})
