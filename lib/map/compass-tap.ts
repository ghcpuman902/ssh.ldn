/** Degrees within which the map counts as pointing north. */
export const COMPASS_NORTH_EPSILON = 0.5
/** Degrees of pitch below which the map counts as flat. */
export const COMPASS_FLAT_EPSILON = 0.5
export const COMPASS_TAP_EASE_MS = 500

export type CompassTap =
  | { action: "north"; bearing: 0; pitch: undefined }
  | { action: "flat"; bearing: 0; pitch: 0 }

/**
 * What the next compass tap does: face north first; once north, remove the
 * tilt; null when the map is already north and flat.
 */
export const compassTapTarget = (
  bearing: number,
  pitch: number
): CompassTap | null => {
  const normalized = ((((bearing + 180) % 360) + 360) % 360) - 180
  if (Math.abs(normalized) > COMPASS_NORTH_EPSILON) {
    return { action: "north", bearing: 0, pitch: undefined }
  }
  if (pitch > COMPASS_FLAT_EPSILON) {
    return { action: "flat", bearing: 0, pitch: 0 }
  }
  return null
}
