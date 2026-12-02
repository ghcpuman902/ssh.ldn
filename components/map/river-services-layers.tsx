"use client"

import { useEffect, useMemo } from "react"
import type { ExpressionSpecification, Map as MapLibreMap } from "maplibre-gl"
import { Layer, Source, useMap } from "react-map-gl/maplibre"

import {
  BASEMAP_LABELS_LAYER_ID,
  BASEMAP_TEXT_FONT,
  type MapTheme,
} from "@/lib/map/config"
import { mapLineColorForBasemap } from "@/lib/tfl/dark-line-colours"
import {
  buildRiverRouteLines,
  riverParallelOffsetPx,
  routeArrowPoints,
  ROUTE_ARROW_CHEVRONS,
  ROUTE_ARROW_COLLISION,
  ROUTE_ARROW_SIZE,
  RIVER_ROUTE_WIDTH_STOPS,
  THAMES_RIVER_LANES_ATTRIBUTION,
  type RiverRouteLine,
} from "@/lib/tfl/river-route-map"
import riverPiers from "@/data/transit/river/river-piers.json"

/** London River Services blue (TfL PMS 299), the pier disc. */
const PIER_FILL = "#039BE5"
const ARROW_RATIO = 2

const PIERS = (
  riverPiers as { piers: { id: string; name: string; lat: number; lon: number }[] }
).piers

const arrowImageId = (color: string, dark: boolean, oneWay: boolean) =>
  `river-arrow${oneWay ? "-one-way" : ""}-${dark ? "dark" : "light"}-${color}`

const addArrowImage = (
  map: MapLibreMap,
  color: string,
  dark: boolean,
  oneWay: boolean
) => {
  const id = arrowImageId(color, dark, oneWay)
  if (map.hasImage(id)) return
  const { width, height } = ROUTE_ARROW_SIZE
  const canvas = document.createElement("canvas")
  canvas.width = width * ARROW_RATIO
  canvas.height = height * ARROW_RATIO
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.scale(ARROW_RATIO, ARROW_RATIO)
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  const chevrons = () => {
    const marks = oneWay
      ? [{ tipX: width / 2 + 1.75, direction: 1 }]
      : ROUTE_ARROW_CHEVRONS
    for (const { tipX, direction } of marks) {
      ctx.beginPath()
      ctx.moveTo(tipX - direction * 3.5, height / 2 - 3)
      ctx.lineTo(tipX, height / 2)
      ctx.lineTo(tipX - direction * 3.5, height / 2 + 3)
      ctx.stroke()
    }
  }
  ctx.strokeStyle = dark ? "#111827" : "#ffffff"
  ctx.lineWidth = 4
  chevrons()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.75
  chevrons()
  map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), {
    pixelRatio: ARROW_RATIO,
  })
}

const widthStops = RIVER_ROUTE_WIDTH_STOPS as readonly (readonly [number, number])[]

const LINE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  ...widthStops.flat(),
] as unknown as ExpressionSpecification

const LINE_OFFSET = [
  "interpolate",
  ["linear"],
  ["zoom"],
  ...widthStops.flatMap(([zoom, width]) => [
    zoom,
    ["*", ["get", "side"], riverParallelOffsetPx(width)],
  ]),
] as unknown as ExpressionSpecification

const ARROW_OFFSET = [
  "interpolate",
  ["linear"],
  ["zoom"],
  ...widthStops.flatMap(([zoom, width]) => [
    zoom,
    [
      "case",
      ["<", ["get", "side"], 0],
      ["literal", [0, -riverParallelOffsetPx(width)]],
      [">", ["get", "side"], 0],
      ["literal", [0, riverParallelOffsetPx(width)]],
      ["literal", [0, 0]],
    ],
  ]),
] as unknown as ExpressionSpecification

/** One more arrow level shows at each of these zooms, as in tfl-components. */
const ARROW_LEVEL_ZOOMS = [11, 12, 13] as const

const arrowImageByZoom = (): ExpressionSpecification => {
  const atLevel = (min: number) => [
    "case",
    [">=", ["get", "level"], min],
    ["get", "arrow"],
    "",
  ]
  const top = ARROW_LEVEL_ZOOMS.length
  return [
    "step",
    ["zoom"],
    atLevel(top),
    ...ARROW_LEVEL_ZOOMS.flatMap((zoom, i) => [zoom, atLevel(top - 1 - i)]),
  ] as unknown as ExpressionSpecification
}

const buildData = (lines: readonly RiverRouteLine[], dark: boolean) => ({
  type: "FeatureCollection" as const,
  features: lines.flatMap((line) => {
    const color = mapLineColorForBasemap(line.color, dark)
    const route = {
      type: "Feature" as const,
      properties: {
        id: line.id,
        kind: "line",
        color,
        dash: line.dashed ? "yes" : "no",
        side: line.side ?? 0,
      },
      geometry: {
        type: "LineString" as const,
        coordinates: line.coordinates.map((p) => [p[0], p[1]]),
      },
    }
    if (line.arrows === false) return [route]
    const arrows = routeArrowPoints(line.coordinates, undefined, {
      phase: line.arrowPhase,
      grid: line.arrowGrid,
      oneWayPiers: line.oneWayPiers,
    }).map((point) => ({
      type: "Feature" as const,
      properties: {
        id: line.id,
        kind: "arrow",
        color,
        oneWay: point.oneWay === true,
        arrow: arrowImageId(color, dark, point.oneWay === true),
        rotate: point.rotate,
        level: point.level,
        dash: "no",
        side: line.side ?? 0,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [point.coordinate[0], point.coordinate[1]],
      },
    }))
    return [route, ...arrows]
  }),
})

const pierData = {
  type: "FeatureCollection" as const,
  features: PIERS.map((pier) => ({
    type: "Feature" as const,
    properties: { id: pier.id, name: pier.name },
    geometry: { type: "Point" as const, coordinates: [pier.lon, pier.lat] },
  })),
}

/** The RB1 river bus track and its piers: layer 5 of 5: drawn after the river-services slot, so above TfL lines and stations (which sit before the slot). */
export const RiverServicesLayers = ({
  theme,
  visible = true,
}: {
  theme: MapTheme
  visible?: boolean
}) => {
  const { current: mapRef } = useMap()
  const dark = theme === "dark"
  const lines = useMemo(() => buildRiverRouteLines(PIERS), [])
  const data = useMemo(() => buildData(lines, dark), [lines, dark])

  // Arrow images are added on demand, so they survive style swaps.
  useEffect(() => {
    const map = mapRef?.getMap()
    if (!map) return
    const onMissing = (event: { id: string }) => {
      const match = /^river-arrow(-one-way)?-(dark|light)-(.+)$/.exec(event.id)
      if (!match) return
      addArrowImage(map, match[3], match[2] === "dark", Boolean(match[1]))
    }
    map.on("styleimagemissing", onMissing)
    for (const f of data.features) {
      if (f.properties.kind === "arrow") {
        addArrowImage(map, f.properties.color, dark, "oneWay" in f.properties && f.properties.oneWay === true)
      }
    }
    return () => {
      map.off("styleimagemissing", onMissing)
    }
  }, [mapRef, data, dark])

  const visibility = visible ? "visible" : "none"

  return (
    <>
      <Source id="river-routes" type="geojson" data={data}>
        <Layer
          id="river-routes-solid"
          type="line"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          filter={["all", ["==", ["get", "kind"], "line"], ["==", ["get", "dash"], "no"]]}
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
          filter={["all", ["==", ["get", "kind"], "line"], ["==", ["get", "dash"], "yes"]]}
          layout={{ visibility, "line-join": "round", "line-cap": "butt" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": LINE_WIDTH,
            "line-offset": LINE_OFFSET,
            "line-dasharray": [2, 1.5],
          }}
        />
        <Layer
          id="river-routes-arrows"
          type="symbol"
          beforeId={BASEMAP_LABELS_LAYER_ID}
          filter={["==", ["get", "kind"], "arrow"]}
          layout={{
            visibility,
            "icon-image": arrowImageByZoom(),
            "icon-rotate": ["get", "rotate"],
            "icon-offset": ARROW_OFFSET,
            "icon-rotation-alignment": "map",
            "icon-keep-upright": false,
            "icon-padding": 2,
            ...ROUTE_ARROW_COLLISION,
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
