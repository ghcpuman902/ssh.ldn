/**
 * Official London River Services colours and on-map route geometry for the
 * River boats Customise editor. Colours come from TfL's published river map
 * (https://content.tfl.gov.uk/riverservices-map.pdf) and are not Colour
 * Standard tokens — the registry still has one River Services blue for the
 * mode. Lane geometry is derived from OpenStreetMap (ODbL).
 */

/**
 * ssh-ldn copy of tfl-components lib/tfl/river-route-map.ts (main a00e629).
 * Changes: tfl-ts is not a dependency here, so the RB1 sequence is a JSON
 * snapshot of its LINE_STATION_SEQUENCES entry
 * (data/transit/river/rb1-sequence.json); ExplorerPoint is a minimal local
 * type. RB4, RB6 and the ferry have no sequence here, so only RB1 is drawn.
 */
const LINE_STATION_SEQUENCES: Record<
  string,
  {
    lineId: string
    modeName: string
    orderedRoutes: { direction?: string; stationIds: string[] }[]
  }
> = { rb1: rb1Sequence as never }
import { mapLineColorForBasemap } from "@/lib/tfl/dark-line-colours"
type ExplorerPoint = { id: string; lat?: number | null; lon?: number | null }
import thamesRiverLanes from "../../data/transit/river/thames-river-lanes.json"
import rb1Sequence from "../../data/transit/river/rb1-sequence.json"

/**
 * Per-route colours from TfL's official London River Services map:
 * https://content.tfl.gov.uk/riverservices-map.pdf
 */
export const RIVER_ROUTE_MAP_COLOURS = {
  rb1: "#4B4EAA",
  rb1OffPeak: "#8A83C9",
  rb4: "#9C533F",
  rb6: "#FBC63D",
  woolwichFerry: "#C61745",
} as const

export const WESTMINSTER_PIER_ID = "930GWMR"
export const BATTERSEA_POWER_STATION_PIER_ID = "930GBSP"

export type LngLat = readonly [number, number]

export type RiverRouteLine = {
  id: string
  color: string
  dashed?: boolean
  /** Direction arrows along the line; off for short ferry crossings. */
  arrows?: boolean
  /**
   * Which side of a shared river centreline this route is painted on: -1
   * left of its direction of travel (north, as routes run west to east), +1
   * right. Omitted: drawn on its own line, no offset.
   */
  side?: -1 | 1
  /**
   * Shared line the arrows are spaced along (with `arrowPhase`, a share of a
   * step), so routes on one centreline interleave their arrows.
   */
  arrowGrid?: readonly LngLat[]
  arrowPhase?: number
  /**
   * Piers this route calls at in one direction only, with that direction:
   * +1 along the line (eastbound), -1 against it. The arrows next to them
   * point that way only.
   */
  oneWayPiers?: { coord: LngLat; direction: 1 | -1 }[]
  coordinates: LngLat[]
}

type LaneFeature = {
  properties: { role: string; fraction: number }
  geometry: { type: string; coordinates: number[][] }
}

const laneFeatures = (thamesRiverLanes as { features: LaneFeature[] }).features

const coordsOf = (fraction: number): LngLat[] => {
  const feature = laneFeatures.find(
    (lane) => Math.abs(lane.properties.fraction - fraction) < 1e-6
  )
  if (!feature) {
    throw new Error(`Missing Thames lane at fraction ${fraction}`)
  }
  return feature.geometry.coordinates.map(([lon, lat]) => [lon, lat] as LngLat)
}

/** OSM-derived lane at one-third of the bank-to-bank width (ODbL). */
export const THAMES_LANE_ONE_THIRD = coordsOf(1 / 3)
/** OSM-derived lane at two-thirds of the bank-to-bank width (ODbL). */
export const THAMES_LANE_TWO_THIRDS = coordsOf(2 / 3)

export const THAMES_RIVER_LANES_ATTRIBUTION = (
  thamesRiverLanes as { attribution: string }
).attribution

type XY = readonly [number, number]

const LAT0 = 51.49
const M_PER_DEG_LAT = 111_320
const M_PER_DEG_LON = 111_320 * Math.cos((LAT0 * Math.PI) / 180)

const toXY = ([lon, lat]: LngLat): XY => [
  lon * M_PER_DEG_LON,
  (lat - LAT0) * M_PER_DEG_LAT,
]
const toLngLat = ([x, y]: XY): LngLat => [
  x / M_PER_DEG_LON,
  y / M_PER_DEG_LAT + LAT0,
]

const hypot = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])

const lerp = (a: XY, b: XY, t: number): XY => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
]

const cumulative = (line: readonly XY[]): number[] => {
  const along = [0]
  for (let i = 1; i < line.length; i++) {
    along.push(along[i - 1]! + hypot(line[i - 1]!, line[i]!))
  }
  return along
}

const pointAt = (
  line: readonly XY[],
  along: readonly number[],
  d: number
): XY => {
  if (line.length === 0) return [0, 0]
  const total = along[along.length - 1] ?? 0
  const target = Math.min(Math.max(d, 0), total)
  for (let i = 1; i < line.length; i++) {
    if (along[i]! >= target) {
      const span = along[i]! - along[i - 1]!
      const t = span <= 0 ? 0 : (target - along[i - 1]!) / span
      return lerp(line[i - 1]!, line[i]!, t)
    }
  }
  return line[line.length - 1]!
}

export type ProjectedPoint = {
  along: number
  closest: XY
  offset: number
}

export const projectPointOnLine = (
  line: readonly XY[],
  along: readonly number[],
  point: XY
): ProjectedPoint => {
  let best: ProjectedPoint = {
    along: 0,
    closest: line[0] ?? [0, 0],
    offset: Number.POSITIVE_INFINITY,
  }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!
    const b = line[i]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len2 = dx * dx + dy * dy
    const t =
      len2 === 0
        ? 0
        : Math.min(
            1,
            Math.max(
              0,
              ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / len2
            )
          )
    const closest: XY = [a[0] + dx * t, a[1] + dy * t]
    const offset = hypot(point, closest)
    if (offset < best.offset) {
      best = {
        along: (along[i - 1] ?? 0) + Math.sqrt(len2) * t,
        closest,
        offset,
      }
    }
  }
  return best
}

/**
 * The river's centreline (half the bank-to-bank width): the midpoint between
 * the one-third and two-thirds lanes. RB1 and RB6 share it, painted either
 * side of it with a small even gap (riverParallelOffsetPx).
 */
export const THAMES_LANE_CENTRE: LngLat[] = (() => {
  const other = THAMES_LANE_TWO_THIRDS.map(toXY)
  const otherAlong = cumulative(other)
  return THAMES_LANE_ONE_THIRD.map((point) => {
    const a = toXY(point)
    const b = projectPointOnLine(other, otherAlong, a).closest
    return toLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
  })
})()

/** Route line width, px, by zoom: the stops the River editor map paints with. */
export const RIVER_ROUTE_WIDTH_STOPS = [
  [11, 2],
  [14, 3.5],
] as const

/** Clear gap between two routes painted side by side on one centreline, px. */
export const RIVER_PARALLEL_GAP_PX = 1.5

/**
 * How far either side of the shared centreline a route is painted, px, for a
 * line `widthPx` wide: half a line plus half the gap, so the two lines never
 * touch and the gap between them stays RIVER_PARALLEL_GAP_PX at every zoom.
 * Painted with MapLibre `line-offset`, the screen-space parallel offset the
 * map geometry's `lineOffset` corridor convention is drawn with.
 */
export const riverParallelOffsetPx = (widthPx: number): number =>
  (widthPx + RIVER_PARALLEL_GAP_PX) / 2

const distanceToSegment = (point: XY, a: XY, b: XY): number => {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return hypot(point, a)
  const t = Math.min(
    1,
    Math.max(0, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / len2)
  )
  return hypot(point, [a[0] + dx * t, a[1] + dy * t])
}

/** Douglas–Peucker: drop vertices within `tolerance` metres of the chord. */
const simplifyLine = (line: readonly XY[], tolerance: number): XY[] => {
  if (line.length < 3) return [...line]
  const keep = new Uint8Array(line.length)
  keep[0] = 1
  keep[line.length - 1] = 1
  const stack: [number, number][] = [[0, line.length - 1]]
  while (stack.length > 0) {
    const [from, to] = stack.pop()!
    let worst = 0
    let index = -1
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(line[i]!, line[from]!, line[to]!)
      if (d > worst) {
        worst = d
        index = i
      }
    }
    if (index > 0 && worst > tolerance) {
      keep[index] = 1
      stack.push([from, index], [index, to])
    }
  }
  return line.filter((_, i) => keep[i] === 1)
}

/** Chaikin corner cutting; keeps both end points. */
const chaikin = (line: readonly XY[], iterations: number): XY[] => {
  let current = [...line]
  for (let round = 0; round < iterations && current.length > 2; round++) {
    const next: XY[] = [current[0]!]
    for (let i = 0; i < current.length - 1; i++) {
      next.push(lerp(current[i]!, current[i + 1]!, 0.25))
      next.push(lerp(current[i]!, current[i + 1]!, 0.75))
    }
    next.push(current[current.length - 1]!)
    current = next
  }
  return current
}

/** Evenly spaced points along `line`, about `step` metres apart. */
const resampleLine = (line: readonly XY[], step: number): XY[] => {
  const along = cumulative(line)
  const total = along[along.length - 1] ?? 0
  const count = Math.max(1, Math.ceil(total / step))
  const out: XY[] = []
  let segment = 1
  for (let i = 0; i <= count; i++) {
    const target = (total * i) / count
    while (segment < line.length - 1 && along[segment]! < target) segment++
    const span = along[segment]! - along[segment - 1]!
    const t = span <= 0 ? 0 : (target - along[segment - 1]!) / span
    out.push(
      lerp(line[segment - 1]!, line[segment]!, Math.min(1, Math.max(0, t)))
    )
  }
  return out
}

/**
 * Gaussian blur along an evenly spaced line, `sigma` in samples. The window
 * shrinks symmetrically near the ends so both end points stay put.
 */
const gaussianSmooth = (line: readonly XY[], sigma: number): XY[] => {
  const reach = Math.ceil(sigma * 3)
  const weights = Array.from({ length: reach + 1 }, (_, k) =>
    Math.exp(-(k * k) / (2 * sigma * sigma))
  )
  return line.map((point, i) => {
    const r = Math.min(reach, i, line.length - 1 - i)
    if (r === 0) return point
    let x = 0
    let y = 0
    let total = 0
    for (let k = -r; k <= r; k++) {
      const w = weights[Math.abs(k)]!
      const q = line[i + k]!
      x += q[0] * w
      y += q[1] * w
      total += w
    }
    return [x / total, y / total]
  })
}

const LANE_SIMPLIFY_METERS = 6
const LANE_CHAIKIN_ROUNDS = 3
const LANE_STEP_METERS = 10
/** Blur radius (one sigma) along the lane: irons out short OSM jogs. */
const LANE_BLUR_METERS = 35

type SmoothLane = {
  points: XY[]
  along: number[]
  normals: XY[]
}

const smoothLaneCache = new WeakMap<readonly LngLat[], SmoothLane>()

/**
 * The OSM lane with its polyline corners removed: simplified, Chaikin-smoothed,
 * resampled every few metres and blurred, with a unit normal at each sample.
 */
const smoothLaneOf = (lane: readonly LngLat[]): SmoothLane => {
  const cached = smoothLaneCache.get(lane)
  if (cached) return cached
  const points = gaussianSmooth(
    resampleLine(
      chaikin(
        simplifyLine(lane.map(toXY), LANE_SIMPLIFY_METERS),
        LANE_CHAIKIN_ROUNDS
      ),
      LANE_STEP_METERS
    ),
    LANE_BLUR_METERS / LANE_STEP_METERS
  )
  const normals = points.map((_, i): XY => {
    const a = points[Math.max(0, i - 1)]!
    const b = points[Math.min(points.length - 1, i + 1)]!
    const len = hypot(a, b) || 1
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
  })
  const smooth = { points, along: cumulative(points), normals }
  smoothLaneCache.set(lane, smooth)
  return smooth
}

/** Smoothed lane as lon/lat, for tests and debugging. */
export const smoothThamesLane = (lane: readonly LngLat[]): LngLat[] =>
  smoothLaneOf(lane).points.map(toLngLat)

const laneFrameAt = (lane: SmoothLane, s: number) => {
  const { points, along, normals } = lane
  const total = along[along.length - 1] ?? 0
  const target = Math.min(Math.max(s, 0), total)
  let lo = 1
  let hi = points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (along[mid]! < target) lo = mid + 1
    else hi = mid
  }
  const span = along[lo]! - along[lo - 1]!
  const t = span <= 0 ? 0 : (target - along[lo - 1]!) / span
  const normal = lerp(normals[lo - 1]!, normals[lo]!, t)
  const len = Math.hypot(normal[0], normal[1]) || 1
  return {
    point: lerp(points[lo - 1]!, points[lo]!, t),
    normal: [normal[0] / len, normal[1] / len] as XY,
  }
}

const offsetPoint = (lane: SmoothLane, s: number, d: number): XY => {
  const { point, normal } = laneFrameAt(lane, s)
  return [point[0] + normal[0] * d, point[1] + normal[1] * d]
}

/** Signed distance of `point` from the smoothed lane, and where it projects. */
const laneCoordinates = (lane: SmoothLane, point: XY) => {
  const at = projectPointOnLine(lane.points, lane.along, point)
  const { normal } = laneFrameAt(lane, at.along)
  const d =
    (point[0] - at.closest[0]) * normal[0] +
    (point[1] - at.closest[1]) * normal[1]
  return { s: at.along, d }
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)

/** How far along the lane a route takes to bend in to a pier `offset` metres away. */
export const pierRampMeters = (offset: number) =>
  Math.min(450, Math.max(160, Math.abs(offset) * 3))

export type RouteStop = {
  coord: LngLat
  /**
   * Bend length along the lane. Pass the same value to every route that
   * serves the pier so their bends stay parallel and never cross.
   */
  ramp?: number
}

/**
 * Draw a route along a smoothed Thames lane from its first pier to its last.
 *
 * The route's sideways offset from the lane is eased (smoothstep) between
 * key points: zero on open river, the pier's own offset at each pier. So it
 * starts exactly at its first pier, bends out to the lane, bends in through
 * each pier it serves (level with the bank as it passes), and stops exactly
 * at its last pier: no tails past a terminus. Piers too close together to
 * return to the lane are joined directly; two piers almost facing each other
 * across the river (a ferry crossing) are joined by a straight line.
 */
export const traceRouteAlongLane = (
  lane: readonly LngLat[],
  stops: readonly RouteStop[]
): LngLat[] => {
  if (lane.length < 2 || stops.length === 0) return []
  const smooth = smoothLaneOf(lane)
  const keys: { s: number; d: number; xy: XY; ramp: number }[] = []
  for (const stop of stops) {
    const xy = toXY(stop.coord)
    const { s, d } = laneCoordinates(smooth, xy)
    const last = keys[keys.length - 1]
    if (last && hypot(last.xy, xy) < 25) continue
    keys.push({ s, d, xy, ramp: stop.ramp ?? pierRampMeters(d) })
  }
  keys.sort((a, b) => a.s - b.s)
  if (keys.length === 1) return [toLngLat(keys[0]!.xy)]

  const path: XY[] = [keys[0]!.xy]
  const push = (point: XY) => {
    const last = path[path.length - 1]
    if (last && hypot(last, point) < 0.5) return
    path.push(point)
  }
  const ease = (s0: number, d0: number, s1: number, d1: number) => {
    const span = s1 - s0
    if (span <= 0) return
    const steps = Math.max(12, Math.ceil(span / LANE_STEP_METERS))
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      push(offsetPoint(smooth, s0 + span * t, d0 + (d1 - d0) * smoothstep(t)))
    }
  }
  const follow = (s0: number, s1: number) => {
    const steps = Math.max(1, Math.ceil((s1 - s0) / LANE_STEP_METERS))
    for (let i = 1; i <= steps; i++) {
      push(offsetPoint(smooth, s0 + ((s1 - s0) * i) / steps, 0))
    }
  }

  for (let i = 0; i < keys.length - 1; i++) {
    const from = keys[i]!
    const to = keys[i + 1]!
    const gap = to.s - from.s
    if (gap < 0.6 * Math.abs(to.d - from.d)) {
      push(to.xy)
      continue
    }
    if (gap > from.ramp + to.ramp + 40) {
      ease(from.s, from.d, from.s + from.ramp, 0)
      follow(from.s + from.ramp, to.s - to.ramp)
      ease(to.s - to.ramp, 0, to.s, to.d)
    } else {
      ease(from.s, from.d, to.s, to.d)
    }
    // Land exactly on the pier (the eased point is within a metre of it).
    path[path.length - 1] = to.xy
  }
  return simplifyLine(path, 0.5).map(toLngLat)
}

/** Arrows stop this far short of a terminus, clear of the pier and its labels. */
const ARROW_END_MARGIN_METERS = 150

/** Arrows sit this far apart along a route at the closest zoom. */
export const ROUTE_ARROW_STEP_METERS = 300
/** Coarsest arrow level: every 16th arrow, shown at every zoom. */
export const ROUTE_ARROW_MAX_LEVEL = 4

export type RouteArrowPoint = {
  coordinate: LngLat
  /** Clockwise degrees from east: the route's direction at this point. */
  rotate: number
  /**
   * 0 to ROUTE_ARROW_MAX_LEVEL: the further out the view, the higher the
   * level an arrow needs to show, so arrows stay about as far apart on
   * screen at every zoom (each level doubles the gap).
   */
  level: number
  /**
   * One-way arrow next to a pier served in one direction only: a single
   * chevron pointing along `rotate` (always shown).
   */
  oneWay?: boolean
}

/** One-way arrows sit this far either side of a one-direction pier along the route. */
const ONE_WAY_ARROW_METERS = 120
/** Two-way arrows give way within this distance of a one-direction pier. */
const ONE_WAY_CLEAR_METERS = 300

const headingAt = (
  line: readonly XY[],
  along: readonly number[],
  d: number
) => {
  const total = along[along.length - 1] ?? 0
  const a = pointAt(line, along, Math.max(0, d - 10))
  const b = pointAt(line, along, Math.min(total, d + 10))
  return Number(
    ((-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI).toFixed(1)
  )
}

/**
 * Arrow positions along a route: every ROUTE_ARROW_STEP_METERS from one end
 * to the other, stopping short of each terminus so no arrow sits on an end
 * pier. Boats run both ways, so each arrow is a pair of chevrons
 * (ROUTE_ARROW_CHEVRONS), one pointing to each end.
 */
export const routeArrowPoints = (
  coordinates: readonly LngLat[],
  stepMeters = ROUTE_ARROW_STEP_METERS,
  options: {
    /** Shift every arrow by this share of a step (0 to 1). */
    phase?: number
    /**
     * Shared reference line: arrows sit every step along it (plus `phase`),
     * not along this route, so two routes on one centreline keep their arrows
     * apart wherever they run together.
     */
    grid?: readonly LngLat[]
    oneWayPiers?: readonly { coord: LngLat; direction: 1 | -1 }[]
  } = {}
): RouteArrowPoint[] => {
  if (coordinates.length < 2) return []
  const line = coordinates.map(toXY)
  const along = cumulative(line)
  const total = along[along.length - 1] ?? 0
  const margin = Math.min(ARROW_END_MARGIN_METERS, total / 4)
  const usable = total - 2 * margin
  if (usable <= 0) return []
  const oneWay = (options.oneWayPiers ?? []).map((pier) => ({
    along: projectPointOnLine(line, along, toXY(pier.coord)).along,
    direction: pier.direction,
  }))
  const phase = (options.phase ?? 0) * stepMeters
  if (options.grid && options.grid.length >= 2) {
    return [
      ...gridArrowPoints(
        line,
        along,
        margin,
        stepMeters,
        phase,
        options.grid,
        oneWay
      ),
      ...oneWayArrowPoints(line, along, margin, oneWay),
    ]
  }
  const count = Math.floor((usable - phase) / stepMeters) + 1
  // Centre the arrows between the two margins.
  const start =
    margin + phase + Math.max(0, usable - phase - (count - 1) * stepMeters) / 2
  const points: RouteArrowPoint[] = []
  for (let i = 0; i < count; i++) {
    const d = start + i * stepMeters
    if (d > total - margin) break
    if (oneWay.some((pier) => Math.abs(pier.along - d) < ONE_WAY_CLEAR_METERS))
      continue
    let level = 0
    while (level < ROUTE_ARROW_MAX_LEVEL && i % 2 ** (level + 1) === 0) level++
    points.push({
      coordinate: toLngLat(pointAt(line, along, d)),
      rotate: headingAt(line, along, d),
      level,
    })
  }
  return [...points, ...oneWayArrowPoints(line, along, margin, oneWay)]
}

type OneWayAlong = { along: number; direction: 1 | -1 }

const oneWayArrowPoints = (
  line: readonly XY[],
  along: readonly number[],
  margin: number,
  oneWay: readonly OneWayAlong[]
): RouteArrowPoint[] => {
  const total = along[along.length - 1] ?? 0
  const points: RouteArrowPoint[] = []
  for (const pier of oneWay) {
    for (const delta of [-ONE_WAY_ARROW_METERS, ONE_WAY_ARROW_METERS]) {
      const d = pier.along + delta
      if (d < margin || d > total - margin) continue
      const heading = headingAt(line, along, d)
      points.push({
        coordinate: toLngLat(pointAt(line, along, d)),
        rotate: pier.direction === 1 ? heading : heading + 180,
        level: ROUTE_ARROW_MAX_LEVEL,
        oneWay: true,
      })
    }
  }
  return points
}

/** Sampling step when matching a route to a shared arrow grid, m. */
const GRID_SAMPLE_METERS = 15

const gridArrowPoints = (
  line: readonly XY[],
  along: readonly number[],
  margin: number,
  stepMeters: number,
  phase: number,
  grid: readonly LngLat[],
  oneWay: readonly OneWayAlong[]
): RouteArrowPoint[] => {
  const total = along[along.length - 1] ?? 0
  const gridLine = grid.map(toXY)
  const gridAlong = cumulative(gridLine)
  const slot = (d: number) =>
    (projectPointOnLine(gridLine, gridAlong, pointAt(line, along, d)).along -
      phase) /
    stepMeters
  const points: RouteArrowPoint[] = []
  let previous = slot(margin)
  for (
    let d = margin + GRID_SAMPLE_METERS;
    d <= total - margin;
    d += GRID_SAMPLE_METERS
  ) {
    const current = slot(d)
    // A grid mark lies between the last sample and this one (either way).
    const lo = Math.min(previous, current)
    const hi = Math.max(previous, current)
    const mark = Math.ceil(lo)
    if (mark <= hi && hi - lo < 1 && !(mark === lo && points.length > 0)) {
      const t = hi === lo ? 0 : (mark - previous) / (current - previous)
      const at = d - GRID_SAMPLE_METERS + t * GRID_SAMPLE_METERS
      if (
        !oneWay.some((pier) => Math.abs(pier.along - at) < ONE_WAY_CLEAR_METERS)
      ) {
        let level = 0
        while (level < ROUTE_ARROW_MAX_LEVEL && mark % 2 ** (level + 1) === 0)
          level++
        points.push({
          coordinate: toLngLat(pointAt(line, along, at)),
          rotate: headingAt(line, along, at),
          level,
        })
      }
    }
    previous = current
  }
  // Keep at least one arrow at every zoom: lift the middle one to the top level.
  if (
    points.length > 0 &&
    !points.some((p) => p.level === ROUTE_ARROW_MAX_LEVEL)
  ) {
    points[Math.floor(points.length / 2)]!.level = ROUTE_ARROW_MAX_LEVEL
  }
  return points
}

/**
 * Collision settings for the route arrows: an arrow never blocks anything,
 * so pier names place as if it were not there, and it draws beneath the
 * names and pier circles, so names never give way to arrows.
 */
export const ROUTE_ARROW_COLLISION = {
  "icon-allow-overlap": true,
  "icon-ignore-placement": true,
} as const

/** Width and height of one route arrow, px: a pair of chevrons along the line. */
export const ROUTE_ARROW_SIZE = { width: 20, height: 10 } as const

/**
 * The chevrons in one route arrow, in its own box (x runs along the line).
 * One points back along the route and one forward, so every arrow shows
 * travel in both directions, towards each end.
 */
export const ROUTE_ARROW_CHEVRONS: readonly {
  /** Tip x, px. */
  tipX: number
  /** +1 points forward along the line, -1 points back. */
  direction: 1 | -1
}[] = [
  { tipX: 3, direction: -1 },
  { tipX: 17, direction: 1 },
]

const riverLineStationIds = (lineId: string): string[] => {
  const sequence = Object.values(LINE_STATION_SEQUENCES).find(
    (entry) => entry.lineId === lineId && entry.modeName === "river-bus"
  )
  if (!sequence) return []
  const ids = new Set<string>()
  for (const route of sequence.orderedRoutes) {
    for (const id of route.stationIds) ids.add(id)
  }
  return [...ids]
}

/**
 * Piers a river line calls at in one direction only, from the TfL route
 * sequences (outbound and inbound stop lists). London Eye (Waterloo), for
 * example, is on the outbound (eastbound) RB1 and RB6 lists only.
 */
export const riverOneDirectionPiers = (
  lineId: string
): { outboundOnly: string[]; inboundOnly: string[] } => {
  const sequence = Object.values(LINE_STATION_SEQUENCES).find(
    (entry) => entry.lineId === lineId && entry.modeName === "river-bus"
  )
  const outbound = new Set<string>()
  const inbound = new Set<string>()
  for (const route of sequence?.orderedRoutes ?? []) {
    const into =
      (route as { direction?: string }).direction === "inbound"
        ? inbound
        : outbound
    for (const id of route.stationIds) into.add(id)
  }
  if (inbound.size === 0 || outbound.size === 0) {
    return { outboundOnly: [], inboundOnly: [] }
  }
  return {
    outboundOnly: [...outbound].filter((id) => !inbound.has(id)),
    inboundOnly: [...inbound].filter((id) => !outbound.has(id)),
  }
}

/**
 * Which way along a west-to-east route line the outbound boats run: +1 when
 * the first outbound stop lies further west along the river than the last.
 */
const outboundDirection = (
  lineId: string,
  coords: ReadonlyMap<string, LngLat>
): 1 | -1 => {
  const sequence = Object.values(LINE_STATION_SEQUENCES).find(
    (entry) => entry.lineId === lineId && entry.modeName === "river-bus"
  )
  const route = sequence?.orderedRoutes.find(
    (entry) => (entry as { direction?: string }).direction !== "inbound"
  )
  const ids = route?.stationIds ?? []
  const first = ids.map((id) => coords.get(id)).find(Boolean)
  const last = [...ids]
    .reverse()
    .map((id) => coords.get(id))
    .find(Boolean)
  if (!first || !last) return 1
  const lane = THAMES_LANE_CENTRE.map(toXY)
  const along = cumulative(lane)
  const a = projectPointOnLine(lane, along, toXY(first)).along
  const b = projectPointOnLine(lane, along, toXY(last)).along
  return a <= b ? 1 : -1
}

const oneWayPiersFor = (
  lineId: string,
  coords: ReadonlyMap<string, LngLat>,
  onRoute: readonly OrderedPier[]
): { coord: LngLat; direction: 1 | -1 }[] => {
  const { outboundOnly, inboundOnly } = riverOneDirectionPiers(lineId)
  const out = outboundDirection(lineId, coords)
  const served = new Set(onRoute.map((pier) => pier.id))
  const rows: { coord: LngLat; direction: 1 | -1 }[] = []
  for (const id of outboundOnly) {
    const coord = coords.get(id)
    if (coord && served.has(id)) rows.push({ coord, direction: out })
  }
  for (const id of inboundOnly) {
    const coord = coords.get(id)
    if (coord && served.has(id))
      rows.push({ coord, direction: out === 1 ? -1 : 1 })
  }
  return rows
}

const coordsById = (piers: readonly ExplorerPoint[]): Map<string, LngLat> => {
  const map = new Map<string, LngLat>()
  for (const pier of piers) {
    if (typeof pier.lat !== "number" || typeof pier.lon !== "number") continue
    map.set(pier.id, [pier.lon, pier.lat])
  }
  return map
}

export type OrderedPier = { id: string; along: number; coord: LngLat }

export const orderPiersAlongLane = (
  ids: readonly string[],
  coords: ReadonlyMap<string, LngLat>,
  lane: readonly LngLat[]
): OrderedPier[] => {
  if (lane.length < 2) return []
  const line = lane.map(toXY)
  const along = cumulative(line)
  const rows: OrderedPier[] = []
  for (const id of ids) {
    const coord = coords.get(id)
    if (!coord) continue
    const at = projectPointOnLine(line, along, toXY(coord))
    if (at.offset > 800) continue
    rows.push({ id, along: at.along, coord })
  }
  rows.sort((a, b) => a.along - b.along)
  return rows
}

/**
 * Official map: RB1 daily is Westminster to Barking Riverside; the weekday
 * off-peak extension is Westminster to Battersea Power Station. Topology does
 * not mark off-peak separately, so the split is those piers on the RB1
 * sequences that sit at or west of Westminster along the river (Battersea
 * Power Station, Vauxhall St George Wharf, Millbank, plus Westminster) versus
 * Westminster and every RB1 pier at or east of it.
 */
export const splitRb1AtWestminster = (
  ordered: readonly OrderedPier[]
): { daily: OrderedPier[]; offPeak: OrderedPier[] } => {
  const west = ordered.find((row) => row.id === WESTMINSTER_PIER_ID)
  if (!west) return { daily: [...ordered], offPeak: [] }
  return {
    daily: ordered.filter((row) => row.along >= west.along - 1),
    offPeak: ordered.filter((row) => row.along <= west.along + 1),
  }
}

/**
 * One bend length per pier, from its offset to whichever lane is further
 * away, so every route serving the pier bends in parallel.
 */
const pierRamps = (coords: ReadonlyMap<string, LngLat>) => {
  const lanes = [
    THAMES_LANE_ONE_THIRD,
    THAMES_LANE_CENTRE,
    THAMES_LANE_TWO_THIRDS,
  ].map(smoothLaneOf)
  const ramps = new Map<string, number>()
  for (const [id, coord] of coords) {
    const xy = toXY(coord)
    const offset = Math.max(
      ...lanes.map((lane) => Math.abs(laneCoordinates(lane, xy).d))
    )
    ramps.set(id, pierRampMeters(offset))
  }
  return ramps
}

const pathFor = (
  lane: readonly LngLat[],
  piers: readonly OrderedPier[],
  ramps: ReadonlyMap<string, number>
): LngLat[] =>
  traceRouteAlongLane(
    lane,
    piers.map((pier) => ({ coord: pier.coord, ramp: ramps.get(pier.id) }))
  )

const woolwichFerryPath = (coords: ReadonlyMap<string, LngLat>): LngLat[] => {
  const north = coords.get("930GWWC")
  const south = coords.get("930GWWS")
  if (!north || !south) return []
  return [north, south]
}

/** Underline colour for a river route chip (`rb1`, `woolwich-ferry`, …). */
export const riverRouteUnderlineColour = (lineId: string): string => {
  const id = lineId.trim().toLowerCase()
  if (id === "rb1") return RIVER_ROUTE_MAP_COLOURS.rb1
  if (id === "rb4") return RIVER_ROUTE_MAP_COLOURS.rb4
  if (id === "rb6") return RIVER_ROUTE_MAP_COLOURS.rb6
  if (id === "woolwich-ferry" || id === "wf") {
    return RIVER_ROUTE_MAP_COLOURS.woolwichFerry
  }
  return RIVER_ROUTE_MAP_COLOURS.rb1
}

/**
 * Chip underline colours as CSS custom properties: the official hex in light
 * mode and, in dark mode, the same night OKLCH mapping the tube line tokens
 * and map lines use (`mapLineColorForBasemap`).
 */
export const riverRouteUnderlineVars = (
  lineId: string
): Record<"--river-line-day" | "--river-line-night", string> => {
  const day = riverRouteUnderlineColour(lineId)
  return {
    "--river-line-day": day,
    "--river-line-night": mapLineColorForBasemap(day, true),
  }
}

/** Route polylines for the River editor map, or an empty list until coords are ready. */
export const buildRiverRouteLines = (
  piers: readonly ExplorerPoint[]
): RiverRouteLine[] => {
  const coords = coordsById(piers)
  if (coords.size === 0) return []

  // RB1 and RB6 share the river's centreline, painted either side of it.
  const rb1 = orderPiersAlongLane(
    riverLineStationIds("rb1"),
    coords,
    THAMES_LANE_CENTRE
  )
  const { daily, offPeak } = splitRb1AtWestminster(rb1)
  const rb4 = orderPiersAlongLane(
    riverLineStationIds("rb4"),
    coords,
    THAMES_LANE_ONE_THIRD
  )
  const rb6 = orderPiersAlongLane(
    riverLineStationIds("rb6"),
    coords,
    THAMES_LANE_CENTRE
  )
  const rb1OneWay = oneWayPiersFor("rb1", coords, rb1)
  const rb6OneWay = oneWayPiersFor("rb6", coords, rb6)
  const ferry = woolwichFerryPath(coords)

  const lines: RiverRouteLine[] = []
  const ramps = pierRamps(coords)
  const dailyPath = pathFor(THAMES_LANE_CENTRE, daily, ramps)
  if (dailyPath.length >= 2) {
    lines.push({
      id: "rb1",
      color: RIVER_ROUTE_MAP_COLOURS.rb1,
      side: -1,
      arrowGrid: THAMES_LANE_CENTRE,
      oneWayPiers: rb1OneWay,
      coordinates: dailyPath,
    })
  }
  const offPeakPath = pathFor(THAMES_LANE_CENTRE, offPeak, ramps)
  if (offPeakPath.length >= 2) {
    lines.push({
      id: "rb1-off-peak",
      color: RIVER_ROUTE_MAP_COLOURS.rb1OffPeak,
      dashed: true,
      side: -1,
      arrowGrid: THAMES_LANE_CENTRE,
      oneWayPiers: rb1OneWay,
      coordinates: offPeakPath,
    })
  }
  const rb4Path = pathFor(THAMES_LANE_ONE_THIRD, rb4, ramps)
  if (rb4Path.length >= 2) {
    lines.push({
      id: "rb4",
      color: RIVER_ROUTE_MAP_COLOURS.rb4,
      arrows: false,
      coordinates: rb4Path,
    })
  }
  const rb6Path = pathFor(THAMES_LANE_CENTRE, rb6, ramps)
  if (rb6Path.length >= 2) {
    lines.push({
      id: "rb6",
      color: RIVER_ROUTE_MAP_COLOURS.rb6,
      side: 1,
      arrowGrid: THAMES_LANE_CENTRE,
      arrowPhase: 0.5,
      oneWayPiers: rb6OneWay,
      coordinates: rb6Path,
    })
  }
  if (ferry.length >= 2) {
    lines.push({
      id: "woolwich-ferry",
      color: RIVER_ROUTE_MAP_COLOURS.woolwichFerry,
      dashed: true,
      arrows: false,
      coordinates: ferry,
    })
  }
  return lines
}

/**
 * Pier label priority for the River editor map: lower places first. Termini
 * and piers served by more routes win when two names cannot both fit.
 */
export const riverPierLabelRanks = (
  piers: readonly ExplorerPoint[]
): Map<string, number> => {
  const coords = coordsById(piers)
  const routes = new Map<string, number>()
  const termini = new Set<string>()
  const lanes = [
    ["rb1", THAMES_LANE_CENTRE],
    ["rb4", THAMES_LANE_ONE_THIRD],
    ["rb6", THAMES_LANE_CENTRE],
  ] as const
  for (const [lineId, lane] of lanes) {
    const ordered = orderPiersAlongLane(
      riverLineStationIds(lineId),
      coords,
      lane
    )
    for (const pier of ordered) {
      routes.set(pier.id, (routes.get(pier.id) ?? 0) + 1)
    }
    const first = ordered[0]
    const last = ordered[ordered.length - 1]
    if (first) termini.add(first.id)
    if (last) termini.add(last.id)
  }
  const ranks = new Map<string, number>()
  for (const id of coords.keys()) {
    const served = routes.get(id) ?? 0
    ranks.set(id, 10 - 2 * served - (termini.has(id) ? 3 : 0))
  }
  return ranks
}
