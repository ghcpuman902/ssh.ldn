import type { TubeLineFeatureCollection } from "@/lib/map/geojson-types"

type CoordPair = [number, number]

/**
 * The committed unique-track geometry is simplified at source to keep the
 * files small, so curves arrive as short straight runs with visible corners.
 * This rounds those corners on the client, once per loaded collection
 * (about 3 ms for the tube): a bounded Chaikin corner cut, halving the cut
 * each round, so the curve stays within 2 × CUT_METERS of the old corner,
 * only where the line actually turns. End points never move, so
 * junction-welded lines still meet, and straight runs gain no vertices.
 */
const ROUNDS = 3
/** Longest cut back from a corner, m, in the first round. */
const CUT_METERS = 70
/** Corners that turn less than this are left alone (radians, about 2.5°). */
const MIN_TURN = 0.045
/** Cuts shorter than this, m, are skipped: too small to see at any zoom. */
const MIN_CUT_METERS = 3

const M_PER_DEG = 111_320

const cutRound = (line: CoordPair[], cutMeters: number): CoordPair[] => {
  if (line.length < 3) return line
  const lonScale = M_PER_DEG * Math.cos((line[0]![1] * Math.PI) / 180)
  const toward = (a: CoordPair, b: CoordPair, len: number): CoordPair => {
    const t = Math.min(0.25, cutMeters / len)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }

  const out: CoordPair[] = [line[0]!]
  for (let i = 1; i < line.length - 1; i++) {
    const prev = line[i - 1]!
    const corner = line[i]!
    const next = line[i + 1]!
    const ax = (corner[0] - prev[0]) * lonScale
    const ay = (corner[1] - prev[1]) * M_PER_DEG
    const bx = (next[0] - corner[0]) * lonScale
    const by = (next[1] - corner[1]) * M_PER_DEG
    const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by))
    const lenA = Math.hypot(ax, ay)
    const lenB = Math.hypot(bx, by)
    // Gentle bends and already-dense runs gain nothing from another cut.
    if (
      turn < MIN_TURN ||
      Math.min(lenA * 0.25, lenB * 0.25, cutMeters) < MIN_CUT_METERS
    ) {
      out.push(corner)
      continue
    }
    out.push(toward(corner, prev, lenA), toward(corner, next, lenB))
  }
  out.push(line[line.length - 1]!)
  return out
}

export const smoothLineCoordinates = (coordinates: CoordPair[]): CoordPair[] => {
  let line = coordinates
  for (let round = 0; round < ROUNDS; round++) {
    line = cutRound(line, CUT_METERS / 2 ** round)
  }
  return line
}

const cache = new WeakMap<TubeLineFeatureCollection, TubeLineFeatureCollection>()

/** Same collection, corners rounded. Cached by reference, so a re-render reuses it. */
export const smoothTransitLines = (
  lines: TubeLineFeatureCollection
): TubeLineFeatureCollection => {
  const cached = cache.get(lines)
  if (cached) return cached
  const smooth: TubeLineFeatureCollection = {
    ...lines,
    features: lines.features.map((feature) => ({
      ...feature,
      geometry: {
        ...feature.geometry,
        coordinates: smoothLineCoordinates(feature.geometry.coordinates),
      },
    })),
  }
  cache.set(lines, smooth)
  return smooth
}
