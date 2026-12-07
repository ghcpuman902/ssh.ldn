"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import {
  Beer,
  Car,
  Crosshair,
  Locate,
  MapPin,
  Plane,
  TrainFront,
  Volume2,
  VolumeX,
} from "lucide-react"

import { gridLayerPalette } from "@/lib/map/noise-grid-palette"
import { fetchLocalLevels } from "@/lib/map/noise-local-levels"
import {
  bakedLayerName,
  roadBandOf,
  roadLayerForSlot,
  type BakedNoiseKind,
  type LocalNoiseSlot,
} from "@/lib/map/noise-tiles"
import type { NoiseTimeSlot } from "@/lib/map/noise-time"
import { cn } from "@/lib/utils"

export type MapContextMenuPoint = {
  /** Viewport pixels of the click or press. */
  x: number
  y: number
  latitude: number
  longitude: number
  touch: boolean
}

type Reading = { db: number | null; band: number }
type Readings = Record<"road" | "rail" | "airport" | "local", Reading | null>

type PointApiBody = {
  results?: Array<
    Partial<
      Record<
        BakedNoiseKind,
        Partial<Record<"Lday" | "Lnight", { db: number | null; band: number } | null>> | null
      >
    >
  >
}

const MENU_WIDTH = 236
const EDGE = 8
/** Clear space between a fingertip and the menu edge, px. */
const TOUCH_GAP = 20
/** A touch release right after opening must not hit an item. */
const ARM_MS = 350

const slotOf = ({ week, part }: NoiseTimeSlot) =>
  `${week}-${part}` as LocalNoiseSlot

const fetchReadings = async (
  { latitude, longitude }: MapContextMenuPoint,
  timeSlot: NoiseTimeSlot,
  signal: AbortSignal
): Promise<Readings> => {
  const period = timeSlot.part === "night" ? "Lnight" : "Lday"
  const params = new URLSearchParams({
    lat: String(latitude),
    lng: String(longitude),
  })
  const [pointBody, local] = await Promise.all([
    fetch(`/api/noise/point?${params.toString()}`, { signal })
      .then((r) => (r.ok ? (r.json() as Promise<PointApiBody>) : null))
      .catch(() => null),
    fetchLocalLevels(latitude, longitude).catch(() => null),
  ])
  const first = pointBody?.results?.[0]
  const of = (kind: BakedNoiseKind): Reading | null => {
    const hit = first?.[kind]?.[period]
    return hit ? { db: hit.db, band: hit.band } : null
  }
  const slot = local?.[slotOf(timeSlot)]
  return {
    road: of("road"),
    rail: of("rail"),
    airport: of("airport"),
    local: slot
      ? {
          db: slot.db,
          band: slot.db === null ? 0 : roadBandOf(slot.db, timeSlot.part === "night"),
        }
      : null,
  }
}

/** The colour the map paints this band with, or null below the mapped range. */
const bandColour = (layer: string, band: number): string | null => {
  if (band <= 0) return null
  const rgba = gridLayerPalette(layer).subarray(band * 4, band * 4 + 4)
  if (rgba[3] === 0) return null
  return `rgb(${rgba[0]} ${rgba[1]} ${rgba[2]})`
}

const inkOn = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+/g)!.map(Number)
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#111827" : "#ffffff"
}

const MenuItem = ({
  icon,
  children,
  onClick,
}: {
  icon: ReactNode
  children: ReactNode
  onClick: () => void
}) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className="flex h-11 w-full touch-manipulation items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-medium text-foreground transition-colors hover:bg-foreground/8 focus-visible:bg-foreground/8 focus-visible:outline-none"
  >
    <span className="flex size-5 items-center justify-center text-foreground/80">
      {icon}
    </span>
    {children}
  </button>
)

const ReadingCell = ({
  icon,
  label,
  reading,
  layer,
}: {
  icon: ReactNode
  label: string
  reading: Reading | null | undefined
  layer: string
}) => {
  const colour =
    reading && reading.db !== null ? bandColour(layer, reading.band) : null
  return (
    <div className="flex flex-1 flex-col items-center gap-1" aria-label={label}>
      <span className="text-foreground/80">{icon}</span>
      <span
        className="min-w-9 rounded-full px-1.5 py-0.5 text-center text-[13px] font-semibold tabular-nums leading-4"
        style={
          colour
            ? { backgroundColor: colour, color: inkOn(colour) }
            : undefined
        }
        data-empty={colour ? undefined : "true"}
      >
        {reading === undefined
          ? "\u00a0"
          : reading && reading.db !== null
            ? Math.round(reading.db)
            : "0"}
      </span>
    </div>
  )
}

type MapContextMenuProps = {
  point: MapContextMenuPoint | null
  timeSlot: NoiseTimeSlot
  audioEnabled: boolean
  onClose: () => void
  onAnalyse: (point: MapContextMenuPoint) => void
  /** Touch menu only. */
  onAnalyseCentre: () => void
  /** Touch menu only: asks for the device location. */
  onAnalyseMyLocation: () => void
  /** Right-click menu only: the cursor sound toggle. */
  onAudioEnabledChange: (enabled: boolean) => void
}

export const MapContextMenu = ({
  point,
  timeSlot,
  audioEnabled,
  onClose,
  onAnalyse,
  onAnalyseCentre,
  onAnalyseMyLocation,
  onAudioEnabledChange,
}: MapContextMenuProps) => {
  const [readings, setReadings] = useState<Readings | null | undefined>(
    undefined
  )
  const [armed, setArmed] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!point) return
    const controller = new AbortController()
    let cancelled = false
    void fetchReadings(point, timeSlot, controller.signal)
      .then((next) => {
        if (!cancelled) setReadings(next)
      })
      .catch(() => {
        if (!cancelled) setReadings(null)
      })
    const arm = window.setTimeout(() => setArmed(true), ARM_MS)
    return () => {
      cancelled = true
      controller.abort()
      window.clearTimeout(arm)
      setReadings(undefined)
      setArmed(false)
    }
  }, [point, timeSlot])

  useEffect(() => {
    if (!point) return
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      onClose()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("keydown", onKey)
    window.addEventListener("blur", onClose)
    window.addEventListener("resize", onClose)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("blur", onClose)
      window.removeEventListener("resize", onClose)
    }
  }, [point, onClose])

  useLayoutEffect(() => {
    const el = menuRef.current
    if (!el || !point) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    let left = point.x
    let top = point.y
    if (point.touch) {
      // Above the finger, centred on it, so the hand does not cover the
      // menu; below only when there is no room above.
      left = point.x - w / 2
      top = point.y - h - TOUCH_GAP
      if (top < EDGE) top = point.y + TOUCH_GAP
    } else {
      if (left + w + EDGE > window.innerWidth) left = point.x - w
      if (top + h + EDGE > window.innerHeight) top = point.y - h
    }
    left = Math.max(EDGE, Math.min(left, window.innerWidth - w - EDGE))
    top = Math.max(EDGE, Math.min(top, window.innerHeight - h - EDGE))
    el.style.left = `${left}px`
    el.style.top = `${top}px`
  }, [point, readings])

  if (!point || typeof document === "undefined") return null

  const night = timeSlot.part === "night"
  const slot = slotOf(timeSlot)
  const layerOf = (kind: BakedNoiseKind) =>
    bakedLayerName(kind, night ? "night" : "day")

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Map point"
      data-map-context-menu
      className={cn(
        "map-context-menu fixed z-[70] rounded-2xl border border-border/60 p-1.5 shadow-lg",
        !armed && "pointer-events-none"
      )}
      style={{ left: point.x, top: point.y, width: MENU_WIDTH }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {point.touch ? (
        // Phones: three ways to pick the place, nearest first. The icons
        // repeat what the map already shows for each: the dropped pin, the
        // centre crosshair and the locate button. Sound has its own button.
        <>
          <MenuItem
            icon={<MapPin className="size-[18px]" aria-hidden />}
            onClick={() => onAnalyse(point)}
          >
            Analyse this spot
          </MenuItem>
          <MenuItem
            icon={<Crosshair className="size-[18px]" aria-hidden />}
            onClick={() => {
              onClose()
              onAnalyseCentre()
            }}
          >
            Analyse map centre
          </MenuItem>
          <MenuItem
            icon={<Locate className="size-[18px]" aria-hidden />}
            onClick={() => {
              onClose()
              onAnalyseMyLocation()
            }}
          >
            Analyse where I am
          </MenuItem>
        </>
      ) : (
        <>
          <MenuItem
            icon={<Crosshair className="size-[18px]" aria-hidden />}
            onClick={() => onAnalyse(point)}
          >
            Analyse here
          </MenuItem>
          <div className="map-context-menu-rule" role="separator" />
          <MenuItem
            icon={
              audioEnabled ? (
                <VolumeX className="size-[18px]" aria-hidden />
              ) : (
                <Volume2 className="size-[18px]" aria-hidden />
              )
            }
            onClick={() => {
              onAudioEnabledChange(!audioEnabled)
              onClose()
            }}
          >
            {audioEnabled ? "Mute cursor" : "Unmute cursor"}
          </MenuItem>
        </>
      )}
      <div className="map-context-menu-rule" role="separator" />
      <div className="flex gap-1 px-1 pb-1.5 pt-1" role="group" aria-label="Noise here">
        <ReadingCell
          icon={<Car className="size-[18px]" aria-hidden />}
          label="Road"
          reading={readings === null ? null : readings?.road}
          layer={layerOf("road")}
        />
        <ReadingCell
          icon={<TrainFront className="size-[18px]" aria-hidden />}
          label="Rail"
          reading={readings === null ? null : readings?.rail}
          layer={layerOf("rail")}
        />
        <ReadingCell
          icon={<Plane className="size-[18px]" aria-hidden />}
          label="Air"
          reading={readings === null ? null : readings?.airport}
          layer={layerOf("airport")}
        />
        <ReadingCell
          icon={<Beer className="size-[18px]" aria-hidden />}
          label="Local"
          reading={readings === null ? null : readings?.local}
          layer={roadLayerForSlot(slot)}
        />
      </div>
    </div>,
    document.body
  )
}
