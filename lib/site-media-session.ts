import { SITE_MEDIA_ARTWORK } from "@/lib/site-icons"
import { SITE_NAME } from "@/lib/site"

/**
 * Names the page in the system media controls (iPhone Dynamic Island, lock
 * screen, Control Centre) with the ssh-ldn icon while the site plays sound.
 * Without it iOS falls back to a generic page icon. Safe to call repeatedly,
 * and a no-op where the Media Session API is missing.
 */
export const applySiteMediaSession = () => {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
  if (typeof MediaMetadata === "undefined") return

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: "London noise",
      artist: SITE_NAME,
      album: "London Noise Map",
      artwork: SITE_MEDIA_ARTWORK.map((icon) => ({ ...icon })),
    })
  } catch {
    // Metadata is cosmetic; sound must never fail because of it.
  }
}
