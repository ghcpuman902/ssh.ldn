"use client"

import type { ControlPosition, IControl, Map as MapLibreMap } from "maplibre-gl"
import { useControl } from "react-map-gl/maplibre"

import {
  COMPASS_FLAT_EPSILON as FLAT_EPSILON,
  COMPASS_TAP_EASE_MS as TAP_EASE_MS,
  compassTapTarget,
} from "@/lib/map/compass-tap"

const SVG_NS = "http://www.w3.org/2000/svg"

const buildDial = () => {
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("viewBox", "0 0 40 40")
  svg.setAttribute("aria-hidden", "true")
  svg.classList.add("map-compass-svg")

  const needle = document.createElementNS(SVG_NS, "g")
  needle.classList.add("map-compass-needle")
  const north = document.createElementNS(SVG_NS, "path")
  north.setAttribute("d", "M20 7 L25 20 L15 20 Z")
  north.classList.add("map-compass-north")
  const south = document.createElementNS(SVG_NS, "path")
  south.setAttribute("d", "M20 33 L25 20 L15 20 Z")
  south.classList.add("map-compass-south")
  needle.append(north, south)
  svg.append(needle)
  return { svg, needle }
}

/**
 * Compass button for the left control stack. The needle follows the bearing,
 * the dial leans back with the pitch, and a tilt badge shows the angle. One
 * tap points north; a second tap (already north) removes the tilt.
 */
class CompassControl implements IControl {
  private container: HTMLDivElement | null = null
  private map: MapLibreMap | null = null
  private frame = 0
  private cleanup: Array<() => void> = []

  onAdd(map: MapLibreMap) {
    this.map = map
    const container = document.createElement("div")
    container.className = "maplibregl-ctrl map-compass"

    const button = document.createElement("button")
    button.type = "button"
    button.className = "map-compass-button"

    const dial = document.createElement("span")
    dial.className = "map-compass-dial"
    const { svg, needle } = buildDial()
    dial.append(svg)

    const badge = document.createElement("span")
    badge.className = "map-compass-tilt"
    badge.setAttribute("aria-hidden", "true")

    button.append(dial, badge)
    container.append(button)
    this.container = container

    const sync = () => {
      this.frame = 0
      const bearing = map.getBearing()
      const pitch = map.getPitch()
      needle.style.transform = `rotate(${-bearing}deg)`
      needle.style.transformOrigin = "20px 20px"
      dial.style.transform = `perspective(120px) rotateX(${Math.min(pitch, 60)}deg)`
      badge.textContent = pitch > FLAT_EPSILON ? `${Math.round(pitch)}°` : ""
      badge.dataset.visible = pitch > FLAT_EPSILON ? "true" : "false"
      const next = compassTapTarget(bearing, pitch)
      container.dataset.state = next?.action ?? "idle"
      button.setAttribute(
        "aria-label",
        next?.action === "north"
          ? "Point the map north"
          : next?.action === "flat"
            ? "Remove the 3D tilt"
            : "North is up, map is flat"
      )
    }
    const schedule = () => {
      if (!this.frame) this.frame = requestAnimationFrame(sync)
    }

    map.on("rotate", schedule)
    map.on("pitch", schedule)
    map.on("move", schedule)
    this.cleanup.push(() => {
      map.off("rotate", schedule)
      map.off("pitch", schedule)
      map.off("move", schedule)
    })
    sync()

    const onClick = () => {
      const next = compassTapTarget(map.getBearing(), map.getPitch())
      if (!next) return
      map.easeTo({
        bearing: next.bearing,
        ...(next.pitch === undefined ? {} : { pitch: next.pitch }),
        duration: TAP_EASE_MS,
        essential: true,
      })
    }
    button.addEventListener("click", onClick)
    this.cleanup.push(() => button.removeEventListener("click", onClick))

    return container
  }

  onRemove() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    for (const dispose of this.cleanup) dispose()
    this.cleanup = []
    this.container?.remove()
    this.container = null
    this.map = null
  }
}

export const MapCompassControl = ({
  position = "bottom-left",
}: {
  position?: ControlPosition
}) => {
  useControl(() => new CompassControl(), { position })
  return null
}
