import assert from "node:assert/strict"
import { test } from "node:test"

import { compassTapTarget } from "./compass-tap.ts"

test("a rotated map points north first, keeping its tilt", () => {
  assert.deepEqual(compassTapTarget(40, 55), { action: "north", bearing: 0, pitch: undefined })
  assert.deepEqual(compassTapTarget(-170, 0), { action: "north", bearing: 0, pitch: undefined })
})

test("a north map that is tilted flattens on the second tap", () => {
  assert.deepEqual(compassTapTarget(0, 45), { action: "flat", bearing: 0, pitch: 0 })
  assert.deepEqual(compassTapTarget(360, 45), { action: "flat", bearing: 0, pitch: 0 })
  assert.deepEqual(compassTapTarget(0.2, 45), { action: "flat", bearing: 0, pitch: 0 })
})

test("north and flat does nothing", () => {
  assert.equal(compassTapTarget(0, 0), null)
  assert.equal(compassTapTarget(-0.3, 0.2), null)
})
