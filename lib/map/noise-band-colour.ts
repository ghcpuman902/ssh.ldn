import { gridLayerPalette } from "@/lib/map/noise-grid-palette"

/** The colour the map paints this band with, or null below the mapped range. */
export const bandColour = (layer: string, band: number): string | null => {
  if (band <= 0) return null
  const rgba = gridLayerPalette(layer).subarray(band * 4, band * 4 + 4)
  if (rgba[3] === 0) return null
  return `rgb(${rgba[0]} ${rgba[1]} ${rgba[2]})`
}

/** Dark or white text, whichever reads on this `rgb(r g b)` colour. */
export const inkOn = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+/g)!.map(Number)
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#111827" : "#ffffff"
}
