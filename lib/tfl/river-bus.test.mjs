import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "../../")
const sequences = JSON.parse(
  readFileSync(join(root, "data/transit/river/river-sequences.json"), "utf8")
)
const piers = JSON.parse(
  readFileSync(join(root, "data/transit/river/river-piers.json"), "utf8")
)

test("tfl-ts 2.17 river-bus lines are rb1, rb4, rb6 and the Woolwich ferry", () => {
  const ids = Object.values(sequences)
    .filter((sequence) => sequence.modeName === "river-bus")
    .map((sequence) => sequence.lineId)
    .sort((a, b) => a.localeCompare(b, "en"))
  assert.deepEqual(ids, ["rb1", "rb4", "rb6", "woolwich-ferry"])
  assert.equal(ids.includes("rb2"), false)
})

test("parent pier ids are 930G…, berths are not", () => {
  const isPort = (id) => /^930G/i.test(id.trim())
  assert.equal(isPort("930GWWC"), true)
  assert.equal(isPort("9300WWS"), false)
})

test("the pier snapshot has coordinates for every river-bus stop", () => {
  const ids = new Set()
  for (const sequence of Object.values(sequences)) {
    for (const station of sequence.stations) ids.add(station.id)
  }
  const pierIds = new Set(piers.piers.map((pier) => pier.id))
  assert.deepEqual([...ids].sort(), [...pierIds].sort())
  assert.equal(ids.size, 26)
  for (const pier of piers.piers) {
    assert.equal(typeof pier.lat, "number")
    assert.equal(typeof pier.lon, "number")
  }
})
