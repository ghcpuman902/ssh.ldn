"use client"

import { useEffect, useState } from "react"

import { usePrefersReducedMotion } from "@/hooks/use-media-query"

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

export const useRevealProgress = (key: string, durationMs = 900) => {
  const reduceMotion = usePrefersReducedMotion()
  const [reveal, setReveal] = useState({ key, progress: 0 })

  // A new key restarts the reveal; reset during render instead of in the
  // effect so the stale value never paints.
  if (reveal.key !== key) {
    setReveal({ key, progress: 0 })
  }

  useEffect(() => {
    if (reduceMotion) return

    let frameId = 0
    const start = performance.now()

    const tick = (now: number) => {
      const elapsed = now - start
      const raw = Math.min(1, elapsed / durationMs)
      setReveal({ key, progress: easeOutCubic(raw) })

      if (raw < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [durationMs, key, reduceMotion])

  if (reduceMotion) return 1
  return reveal.key === key ? reveal.progress : 0
}
