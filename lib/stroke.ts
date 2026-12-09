/**
 * SVG stroke weights, in SVG user units. Use these instead of loose numbers in `strokeWidth`
 * (the house/svg-stroke-token lint rule enforces it), so a stroke next to a border or a hairline
 * rule looks like the same weight.
 *
 * For a figure with its own units (a diagram drawn at 0.02 of its viewBox, say) keep a named
 * constant in that file instead. Same scale as manglekuo's `@workspace/ui/lib/stroke`.
 */
export const STROKE = {
  faint: 0.5,
  thin: 0.75,
  hairline: 1,
  light: 1.25,
  fine: 1.5,
  medium: 1.75,
  regular: 2,
  strong: 2.5,
  heavy: 3,
  bold: 4,
} as const
