"use client"

import { useSyncExternalStore } from "react"
import type { ExpressionSpecification } from "maplibre-gl"
import { Layer } from "react-map-gl/maplibre"

import { TRANSIT_OVERLAY_SLOT_ID, type MapTheme } from "@/lib/map/config"

const HEIGHT: ExpressionSpecification = [
  "coalesce",
  ["get", "render_height"],
  ["case", ["==", ["get", "class"], "house"], 7, 12],
]

const BASE: ExpressionSpecification = ["coalesce", ["get", "render_min_height"], 0]

/**
 * EXPERIMENT (?buildings=1): extruded buildings under the TfL lines and above
 * the noise layer, so a tilted view can be judged against the flat one. Off
 * unless the query asks for it.
 */
export const ExperimentalBuildings = ({ theme }: { theme: MapTheme }) => {
  const on = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("buildings") === "1",
    () => false,
  )
  if (!on) return null
  return (
    <Layer
      id="buildings-3d"
      type="fill-extrusion"
      source="openmaptiles"
      source-layer="building"
      minzoom={14.5}
      beforeId={TRANSIT_OVERLAY_SLOT_ID}
      paint={{
        "fill-extrusion-height": HEIGHT,
        "fill-extrusion-base": BASE,
        "fill-extrusion-color": theme === "dark" ? "#4a4d57" : "#c9c6c2",
        "fill-extrusion-opacity": 0.82,
        "fill-extrusion-vertical-gradient": true,
      }}
    />
  )
}
