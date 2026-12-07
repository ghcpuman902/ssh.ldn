import { bakedLayerName, type BakedNoiseKind } from "@/lib/map/noise-tiles"
import type { NoiseTimeSlot } from "@/lib/map/noise-time"
import { getNoiseGrid } from "@/lib/server/noise-grid"

export type ShareReading = {
  kind: BakedNoiseKind
  /** The map layer the reading is coloured with, for `bandColour`. */
  layer: string
  /** dB, 0.5 dB steps; null = below DEFRA's mapping threshold or no data. */
  db: number | null
  band: number
}

export const SHARE_READING_KINDS: BakedNoiseKind[] = ["road", "rail", "airport"]

const LOOKUP_TIMEOUT_MS = 2500

/**
 * Road, rail and air noise at a point for one time slot: the same three
 * numbers, from the same 10 m DEFRA cell, as the right-click menu (which gets
 * them from /api/noise/point). Read in-process from the baked archive: one
 * index fetch and one gzip chunk read, both memoised across warm invocations.
 * Null when the archive is unreachable, slow or the point is off the grid, so
 * the card still renders without the numbers.
 */
export const readShareReadings = async (
  latitude: number,
  longitude: number,
  timeSlot: NoiseTimeSlot
): Promise<ShareReading[] | null> => {
  const night = timeSlot.part === "night"
  const period = night ? "Lnight" : "Lday"
  try {
    const result = await Promise.race([
      getNoiseGrid().lookup(latitude, longitude),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS)
      ),
    ])
    if (!result?.inCoverage) return null
    return SHARE_READING_KINDS.map((kind) => {
      const hit = result[kind]?.[period]
      return {
        kind,
        layer: bakedLayerName(kind, night ? "night" : "day"),
        db: hit?.db ?? null,
        band: hit?.band ?? 0,
      }
    })
  } catch {
    return null
  }
}
