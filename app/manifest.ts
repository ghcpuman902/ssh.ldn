import type { MetadataRoute } from "next"

import { SITE_APP_ICONS, SITE_MASKABLE_ICON } from "@/lib/site-icons"
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_SHORT_NAME,
} from "@/lib/site"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_SHORT_NAME,
    description: SITE_DESCRIPTION,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "en-GB",
    categories: ["utilities", "maps"],
    icons: [
      ...SITE_APP_ICONS.map((icon) => ({ ...icon, purpose: "any" as const })),
      { ...SITE_MASKABLE_ICON, purpose: "maskable" as const },
    ],
  }
}
