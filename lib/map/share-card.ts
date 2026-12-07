import {
  decodeNoiseTimeSlot,
  encodeNoiseTimeSlot,
  type NoiseTimeSlot,
} from "@/lib/map/noise-time"

/** Link-preview card size: the 1.91:1 ratio platforms keep. */
export const SHARE_CARD_WIDTH = 1200
export const SHARE_CARD_HEIGHT = 630

/**
 * The card is a static framed London map (the app's own frame and logo, a
 * prebuilt PNG) in the left 4/7, with the place's details in the right 3/7.
 */
export const SHARE_CARD_MAP_WIDTH = 686

/** Width of the address text in the right column, px. */
const STREET_WIDTH = 430
const META_TITLE_MAX = 42

const LONDON_BOUNDS = {
  west: -0.57,
  south: 51.24,
  east: 0.36,
  north: 51.73,
} as const

export const describeNoiseScore = (score: number) => {
  if (score >= 75) return "ssh has left the chat"
  if (score >= 55) return "ssh is a suggestion"
  if (score >= 35) return "ssh-able, most days"
  return "a rare London hush"
}

export type ShareCardInput = {
  address: string
  latitude: number
  longitude: number
  score?: number
  /** The time slot the card's readings are for; weekday day when absent. */
  timeSlot?: NoiseTimeSlot
}

export type ShareAddressLines = {
  street: string
  place: string
}

const readParam = (value: string | string[] | undefined) => {
  const raw = Array.isArray(value) ? value[0] : value
  return raw?.trim() ?? ""
}

const isWithinShareBounds = (latitude: number, longitude: number) =>
  longitude >= LONDON_BOUNDS.west &&
  longitude <= LONDON_BOUNDS.east &&
  latitude >= LONDON_BOUNDS.south &&
  latitude <= LONDON_BOUNDS.north

export const parseShareCardSearchParams = (
  input: Record<string, string | string[] | undefined>
): ShareCardInput | null => {
  const address = readParam(input.address).slice(0, 200)
  const latitude = Number(readParam(input.lat))
  const longitude = Number(readParam(input.lng))

  if (!address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null
  }

  if (!isWithinShareBounds(latitude, longitude)) return null

  const timeSlot = decodeNoiseTimeSlot(readParam(input.timeSlot)) ?? undefined
  const base = { address, latitude, longitude, ...(timeSlot ? { timeSlot } : {}) }

  const score = Number(readParam(input.score))
  if (!readParam(input.score) || !Number.isFinite(score)) return base

  return { ...base, score: Math.max(0, Math.min(100, Math.round(score))) }
}

export const buildShareQuery = ({
  address,
  latitude,
  longitude,
  timeSlot,
  score,
}: {
  address: string
  latitude: number
  longitude: number
  timeSlot?: NoiseTimeSlot
  score?: number
}) => {
  const params = new URLSearchParams()
  params.set("address", address)
  params.set("lat", latitude.toFixed(6))
  params.set("lng", longitude.toFixed(6))
  if (timeSlot) params.set("timeSlot", encodeNoiseTimeSlot(timeSlot))
  if (score !== undefined) params.set("score", String(score))
  return params.toString()
}

/**
 * The card image URL. The score is left out on purpose: the card does not show
 * it, and leaving it out lets every share of one place and time slot hit the
 * same cached image.
 */
export const buildShareCardPath = (input: ShareCardInput) => {
  const params = new URLSearchParams()
  params.set("address", input.address)
  params.set("lat", input.latitude.toFixed(6))
  params.set("lng", input.longitude.toFixed(6))
  if (input.timeSlot) params.set("timeSlot", encodeNoiseTimeSlot(input.timeSlot))
  return `/og?${params.toString()}`
}

const tidyAddress = (address: string) =>
  address
    .replace(/\s+/g, " ")
    .trim()
    .replace(/,\s*(UK|United Kingdom|Great Britain|England)$/i, "")
    .trim()

const isLondonSegment = (value: string) => /^london\b/i.test(value)

const isLocatorSegment = (value: string) =>
  /^(flat|apartment|apt|unit|suite|block)\b/i.test(value)

/** Street on the first line, the rest underneath, so a long address is not one cut-off title. */
export const splitShareAddress = (address: string): ShareAddressLines => {
  const tidy = tidyAddress(address)
  const dropped = /^Dropped pin \((.+)\)$/i.exec(tidy)

  if (dropped) {
    return { street: "Dropped pin", place: dropped[1] ?? "London" }
  }

  if (/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(tidy)) {
    return { street: tidy, place: "London" }
  }

  const parts = tidy
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length === 0) return { street: "London", place: "" }
  if (parts.length === 1) return { street: parts[0] ?? "London", place: "" }

  const streetParts = [parts[0] ?? "London"]
  let index = 1

  while (index < parts.length && !isLondonSegment(parts[index] ?? "")) {
    const current = streetParts.join(", ")
    const next = parts[index]
    if (!next) break
    if (current.length >= 12 && !streetParts.every(isLocatorSegment)) break

    streetParts.push(next)
    index += 1
  }

  return {
    street: streetParts.join(", "),
    place: parts.slice(index).join(", "),
  }
}

export const truncateAtWord = (value: string, max: number) => {
  const text = value.replace(/\s+/g, " ").trim()
  if (text.length <= max) return text

  const slice = text.slice(0, Math.max(1, max - 1))
  const lastSpace = slice.lastIndexOf(" ")
  const cut =
    lastSpace > Math.floor(max * 0.55) ? slice.slice(0, lastSpace) : slice

  return `${cut.replace(/[,\s]+$/, "")}…`
}

/**
 * Link-preview title. Kept to one short line: street, score when we have it,
 * and the brand only when the street is already short enough not to wrap.
 */
export const formatShareMetaTitle = (
  lines: ShareAddressLines,
  score?: number
) => {
  const scoreSuffix = score !== undefined ? ` · ${score}` : ""
  const brandSuffix = " · ssh-ldn"
  const withBrandBudget = META_TITLE_MAX - scoreSuffix.length - brandSuffix.length
  const scoreBudget = META_TITLE_MAX - scoreSuffix.length

  if (lines.street.length <= withBrandBudget) {
    return `${lines.street}${scoreSuffix}${brandSuffix}`
  }

  if (lines.street.length <= scoreBudget) {
    return `${lines.street}${scoreSuffix}`
  }

  return `${truncateAtWord(lines.street, scoreBudget)}${scoreSuffix}`
}

export const formatShareDescription = (
  lines: ShareAddressLines,
  score?: number
) => {
  const phrase =
    score !== undefined
      ? describeNoiseScore(score)
      : "London noise for this address"
  const location = lines.place ? `${lines.street}, ${lines.place}` : lines.street
  const full = `${location}. ${phrase}.`

  if (full.length <= 150) return full

  const short = `${lines.street}. ${phrase}.`
  if (short.length <= 150) return short
  return truncateAtWord(short, 150)
}

const lineCapacity = (width: number, fontSize: number, lines: number) =>
  Math.floor(width / (fontSize * 0.58)) * lines

export const layoutShareStreet = (street: string) => {
  const width = STREET_WIDTH

  if (street.length <= lineCapacity(width, 44, 1)) {
    return { text: street, fontSize: 44, lineHeight: 50, lines: 1 as const, width }
  }

  if (street.length <= lineCapacity(width, 38, 2)) {
    return { text: street, fontSize: 38, lineHeight: 44, lines: 2 as const, width }
  }

  return {
    text: truncateAtWord(street, lineCapacity(width, 32, 3)),
    fontSize: 32,
    lineHeight: 38,
    lines: 3 as const,
    width,
  }
}

export const layoutSharePlace = (place: string, width: number) =>
  truncateAtWord(place, lineCapacity(width, 24, 1))
