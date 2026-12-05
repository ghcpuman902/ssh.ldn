"use client"

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"

import { usePrefersReducedMotion } from "@/hooks/use-media-query"

import {
  buildSpectrometerFlatFill,
  getSpectrometerGeometry,
  INSTANT_OPACITY,
  PEAK_OPACITY,
  spectrometerLevelToTop,
  updateSpectrometerMeter,
  type MeterPair,
} from "@/lib/map/spectrometer-meter"
import { cn } from "@/lib/utils"

type SpectrometerMeterFillProps = {
  active: boolean
  level?: number
  color?: string
  phase?: number
  size?: number
  className?: string
}

type MotionState = MeterPair

export const SpectrometerMeterFill = ({
  active,
  level = 0,
  color = "var(--foreground)",
  phase = 0,
  size = 29,
  className,
}: SpectrometerMeterFillProps) => {
  const clipId = useId()
  const geometry = getSpectrometerGeometry(size)
  const [motionState, setMotionState] = useState<MotionState>({
    instant: 0,
    peak: 0,
  })
  const reduceMotion = usePrefersReducedMotion()
  const levelRef = useRef(level)
  const meterRef = useRef<MeterPair>({ instant: 0, peak: 0 })
  const lastFrameRef = useRef<number | null>(null)

  // The animation loop reads the latest level without restarting.
  useLayoutEffect(() => {
    levelRef.current = level
  }, [level])

  useEffect(() => {
    if (!active) return

    let frameId = 0

    const tick = (now: number) => {
      const lastFrame = lastFrameRef.current ?? now
      const deltaSeconds = Math.min(0.05, (now - lastFrame) / 1000)
      lastFrameRef.current = now
      const timeSeconds = now / 1000

      meterRef.current = updateSpectrometerMeter(
        meterRef.current,
        levelRef.current,
        timeSeconds,
        phase,
        deltaSeconds,
        reduceMotion
      )

      setMotionState({ ...meterRef.current })
      frameId = window.requestAnimationFrame(tick)
    }

    frameId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(frameId)
      lastFrameRef.current = null
      // Start from empty next time the meter turns on.
      meterRef.current = { instant: 0, peak: 0 }
      setMotionState({ instant: 0, peak: 0 })
    }
  }, [active, phase, reduceMotion])

  if (!active) {
    return null
  }

  const { instant, peak } = motionState
  const hasSignal = instant > 0 || peak > 0 || level > 0

  if (!hasSignal) {
    return null
  }

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${geometry.size} ${geometry.size}`}
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      <defs>
        <clipPath id={clipId}>
          <circle
            cx={geometry.center}
            cy={geometry.center}
            r={geometry.innerRadius}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {peak > 0.5 ? (
          <path
            d={buildSpectrometerFlatFill(
              spectrometerLevelToTop(peak, geometry),
              geometry.fillBottom,
              geometry
            )}
            fill={color}
            opacity={PEAK_OPACITY}
          />
        ) : null}
        {instant > 0.5 ? (
          <path
            d={buildSpectrometerFlatFill(
              spectrometerLevelToTop(instant, geometry),
              geometry.fillBottom,
              geometry
            )}
            fill={color}
            opacity={INSTANT_OPACITY}
          />
        ) : null}
      </g>
    </svg>
  )
}
