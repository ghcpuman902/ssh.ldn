"use client"

import { useEffect, type RefObject } from "react"
import type { MapRef } from "react-map-gl/maplibre"

type ContextMenuPoint = {
  latitude: number
  longitude: number
  clientX: number
  clientY: number
}

/** Right-click on the map canvas (desktop). Touch uses use-map-long-press. */
export const useMapContextMenu = (
  mapRef: RefObject<MapRef | null>,
  enabled: boolean,
  onOpen: (point: ContextMenuPoint) => void
) => {
  useEffect(() => {
    if (!enabled) return
    const map = mapRef.current?.getMap()
    if (!map) return
    const container = map.getCanvasContainer()

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault()
      // A long press on touch also fires contextmenu on some browsers; the
      // long-press hook owns that case.
      if ((event as PointerEvent).pointerType === "touch") return
      const rect = container.getBoundingClientRect()
      const lngLat = map.unproject([
        event.clientX - rect.left,
        event.clientY - rect.top,
      ])
      onOpen({
        latitude: lngLat.lat,
        longitude: lngLat.lng,
        clientX: event.clientX,
        clientY: event.clientY,
      })
    }

    container.addEventListener("contextmenu", handleContextMenu)
    return () => container.removeEventListener("contextmenu", handleContextMenu)
  }, [enabled, mapRef, onOpen])
}
