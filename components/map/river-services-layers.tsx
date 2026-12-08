"use client"

import { useMemo } from "react"
import type { ExpressionSpecification } from "maplibre-gl"
import { Layer, Source } from "react-map-gl/maplibre"

import {
  BASEMAP_LABELS_LAYER_ID,
  BASEMAP_TEXT_FONT,
  type MapTheme,
} from "@/lib/map/config"
import { mapLineColorForBasemap } from "@/lib/tfl/dark-line-colours"
import {
  buildRiverRouteLines,
  riverParallelOffsetPx,
  THAMES_RIVER_LANES_ATTRIBUTION,
  type RiverRouteLine,
} from "@/lib/tfl/river-route-map"
import riverPiers from "@/data/transit/river/river-piers.json"

/** London River Services blue (TfL PMS 299), the pier disc. */
const PIER_FILL = "#039BE5"

const PIERS = (
  riverPiers as { piers: { id: string; name: string; lat: number; lon: number }[] }
).piers

/**
 * Route width, px, by zoom. Thinner than the River editor's stops
 * (RIVER_ROUTE_WIDTH_STOPS, 2 to 3.5 px): here the routes are context under
 * the noise read, not the subject, and there are no direction arrows.
 */
const WIDTH_STOPS = [
  [11, 1.5],
  [14, 2.5],
] as const

const LINE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  ...WIDTH_STOPS.flat(),
] as unknown as ExpressionSpecification

const LINE_OFFSET = [
  "interpolate",
  ["linear"],
  ["zoom"],
  ...WIDTH_STOPS.flatMap(([zoom, width]) => [
    zoom,
    ["*", ["get", "side"], riverParallelOffsetPx(width)],
  ]),
] as unknown as ExpressionSpecification

const buildData = (lines: readonly RiverRouteLine[], dark: boolean) => ({
  type: "FeatureCollection" as const,
  features: lines.map((line) => ({
    type: "Feature" as const,
    properties: {
      id: line.id,
      color: mapLineColorForBasemap(line.color, dark),
      dash: line.dashed ? "yes" : "no",
      side: line.side ?? 0,
    },
    geometry: {
      type: "LineString" as const,
      coordinates: line.coordinates.map((p) => [p[0], p[1]]),
    },
  })),
})

const pierData = {
  type: "FeatureCollection" as const,
  features: PIERS.map((pier) => ({
    type: "Feature" as const,
    properties: { id: pier.id, name: pier.name },
    geometry: { type: "Point" as const, coordinates: [pier.lon, pier.lat] },
  })),
}

/** River-bus tracks and piers, drawn after the river-services slot, so above TfL lines and stations (which sit before the slot). */
export const RiverServicesLayers = ({
  theme,
  visible = true,
}: {
  theme: MapTheme
  visible?: boolean
}) => {
  const dark = theme === "dark"
  const lines = useMemo(() => buildRiverRouteLines(PIERS), [])
  const data = useMemo(() => buildData(lines, dark), [lines, dark])

  const visibility = visible ? "visible" : "none"

  return (
    <>
      <Source id="river-routes" type="geojson" data={data}>
        <Layer
          id="river-routes-solid"
          type="line"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          filter={["==", ["get", "dash"], "no"]}
          layout={{ visibility, "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": LINE_WIDTH,
            "line-offset": LINE_OFFSET,
          }}
        />
        <Layer
          id="river-routes-dashed"
          type="line"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          filter={["==", ["get", "dash"], "yes"]}
          layout={{ visibility, "line-join": "round", "line-cap": "butt" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": LINE_WIDTH,
            "line-offset": LINE_OFFSET,
            "line-dasharray": [2, 1.5],
          }}
        />
      </Source>
      <Source id="river-piers" type="geojson" data={pierData}>
        <Layer
          id="river-piers-circle"
          type="circle"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          minzoom={10}
          layout={{ visibility }}
          paint={{
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              3,
              14,
              5,
              17,
              7,
            ],
            "circle-color": PIER_FILL,
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              0.8,
              14,
              1.2,
              17,
              1.6,
            ],
            "circle-pitch-alignment": "map",
          }}
        />
        <Layer
          id="river-piers-label"
          type="symbol"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          minzoom={12.5}
          layout={{
            visibility,
            "text-field": ["get", "name"],
            "text-font": [...BASEMAP_TEXT_FONT],
            "text-size": 11,
            "text-radial-offset": 0.8,
            "text-variable-anchor": ["bottom", "top", "left", "right"],
            "text-max-width": 7,
            "text-optional": true,
          }}
          paint={{
            "text-color": dark ? "#ffffff" : "#111827",
            "text-halo-color": dark ? "#111827" : "#ffffff",
            "text-halo-width": 1.6,
          }}
        />
      </Source>
    </>
  )
}

export { THAMES_RIVER_LANES_ATTRIBUTION }
