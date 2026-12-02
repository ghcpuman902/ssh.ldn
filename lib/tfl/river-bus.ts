/**
 * ssh-ldn copy of tfl-components lib/tfl/river-bus.ts (main a00e629).
 * LINE_STATION_SEQUENCES comes from a tfl-ts 2.17 snapshot
 * (data/transit/river/river-sequences.json): rb1, rb4, rb6, woolwich-ferry.
 * There is no RB2.
 */
import riverSequences from "../../data/transit/river/river-sequences.json"

/** Live river-bus line ids from the tfl-ts sequence snapshot. */
export const RIVER_BUS_LINE_IDS = Object.values(riverSequences)
  .filter((sequence) => sequence.modeName === "river-bus")
  .map((sequence) => sequence.lineId)
  .sort((a, b) => a.localeCompare(b, "en"))

export type RiverBusLineId = (typeof RIVER_BUS_LINE_IDS)[number]

export const RIVER_BUS_LINE_ID_SET: ReadonlySet<string> = new Set(
  RIVER_BUS_LINE_IDS
)

export const FERRY_PORT_STOP_TYPE = "NaptanFerryPort"

/** Parent pier ids (`930G…`). Berths (`9300…`) return no arrivals. */
export const isFerryPortId = (id: string): boolean => /^930G/i.test(id.trim())

/** Trim, lower-case, spaces → hyphens. `"Woolwich Ferry"` → `woolwich-ferry`. */
export const canonicalRiverLineId = (lineId: string): string =>
  lineId.trim().toLowerCase().replace(/\s+/g, "-")

export const isRiverBusLineId = (lineId: string): boolean =>
  RIVER_BUS_LINE_ID_SET.has(canonicalRiverLineId(lineId))

export const filterRiverBusLineIds = (
  lineIds: readonly string[] | undefined
): string[] =>
  [...new Set((lineIds ?? []).map(canonicalRiverLineId))].filter((id) =>
    RIVER_BUS_LINE_ID_SET.has(id)
  )
