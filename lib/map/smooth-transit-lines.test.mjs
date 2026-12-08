import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  smoothLineCoordinates,
  smoothTransitLines,
} from "./smooth-transit-lines.ts"

test("a straight line keeps its vertices", () => {
  const line = [
    [-0.1, 51.5],
    [-0.09, 51.5],
    [-0.08, 51.5],
  ]
  assert.deepEqual(smoothLineCoordinates(line), line)
})

test("a corner is rounded but the ends never move", () => {
  const line = [
    [-0.1, 51.5],
    [-0.09, 51.5],
    [-0.09, 51.51],
  ]
  const smooth = smoothLineCoordinates(line)
  assert.deepEqual(smooth[0], line[0])
  assert.deepEqual(smooth.at(-1), line.at(-1))
  assert.ok(smooth.length > line.length)
  // The sharp corner itself is cut away.
  assert.ok(!smooth.some(([x, y]) => x === -0.09 && y === 51.5))
})

test("the rounded curve stays within 140 m of the corner", () => {
  const corner = [-0.09, 51.5]
  const smooth = smoothLineCoordinates([[-0.2, 51.5], corner, [-0.09, 51.6]])
  const lonScale = 111_320 * Math.cos((51.5 * Math.PI) / 180)
  for (const [x, y] of smooth.slice(1, -1)) {
    const meters = Math.hypot((x - corner[0]) * lonScale, (y - corner[1]) * 111_320)
    assert.ok(meters <= 140, `${meters} m from the corner`)
  }
})

test("the committed tube geometry stays light after smoothing", () => {
  const tube = JSON.parse(
    readFileSync(new URL("../../data/transit/tube/full.json", import.meta.url), "utf8")
  )
  const count = (lines) =>
    lines.features.reduce((sum, f) => sum + f.geometry.coordinates.length, 0)
  const smooth = smoothTransitLines(tube.lines)
  assert.equal(smoothTransitLines(tube.lines), smooth, "cached by reference")
  // About 2.4k vertices in, about 10.7k out: still light for MapLibre.
  assert.ok(count(smooth) <= count(tube.lines) * 6)
})
