"use client"

import { useEffect, useState, type RefObject } from "react"
import type { MapRef } from "react-map-gl/maplibre"

import { usePrefersReducedMotion } from "@/hooks/use-media-query"

export type NoiseRevealStage = "basemap" | "center" | "spiral" | "complete"

const SPIRAL_HOLD_MS = 700

type NoiseRevealState = {
  stage: NoiseRevealStage
  coverageBounds: undefined
  lineUpgrade: boolean
  rasterFadeMs: number
}

/**
 * Cached z12 heatmaps paint as soon as the map is ready.
 * Nightlife / POI rasters and unique-track line upgrades wait until the
 * spiral hold so they do not race first paint.
 */
export const useNoiseReveal = (
  mapRef: RefObject<MapRef | null>,
  mapReady: boolean
): NoiseRevealState => {
  const reduceMotion = usePrefersReducedMotion()
  const [spiralDone, setSpiralDone] = useState(false)

  useEffect(() => {
    if (!mapReady || reduceMotion || spiralDone) return
    if (!mapRef.current?.getMap()) return

    const completeTimer = window.setTimeout(
      () => setSpiralDone(true),
      SPIRAL_HOLD_MS
    )

    return () => window.clearTimeout(completeTimer)
  }, [mapReady, mapRef, reduceMotion, spiralDone])

  // Once complete, the reveal stays complete.
  const complete = spiralDone || (mapReady && reduceMotion)
  const stage: NoiseRevealStage = complete
    ? "complete"
    : mapReady
      ? "spiral"
      : "basemap"

  return {
    stage,
    coverageBounds: undefined,
    lineUpgrade: complete,
    rasterFadeMs: mapReady && reduceMotion ? 0 : 250,
  }
}
