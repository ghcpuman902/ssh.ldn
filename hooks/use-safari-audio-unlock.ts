"use client"

import { useEffect, useRef } from "react"

import {
  hasTransientUserActivation,
  SAFARI_AUDIO_UNLOCK_EVENTS,
} from "@/lib/map/noise-audio-engine"

/**
 * Safari / WebKit autoplay: AudioContext must be created or resumed inside a
 * trusted user gesture (tap, click, key) anywhere on the page, not only the
 * speaker button. MapLibre `movestart` / `dragstart` do not count, and events
 * the browser did not count as activation are skipped, so they cannot use up
 * the unlock before a tap that does count.
 */
export const useSafariAudioUnlock = (
  enabled: boolean,
  onUnlock: () => void
) => {
  const onUnlockRef = useRef(onUnlock)

  useEffect(() => {
    onUnlockRef.current = onUnlock
  }, [onUnlock])

  useEffect(() => {
    if (!enabled) return

    const handleUnlock = (event: Event) => {
      if (!event.isTrusted || !hasTransientUserActivation()) return
      onUnlockRef.current()
    }

    for (const type of SAFARI_AUDIO_UNLOCK_EVENTS) {
      document.addEventListener(type, handleUnlock, {
        capture: true,
        passive: true,
      })
    }

    return () => {
      for (const type of SAFARI_AUDIO_UNLOCK_EVENTS) {
        document.removeEventListener(type, handleUnlock, true)
      }
    }
  }, [enabled])
}
