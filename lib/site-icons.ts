/**
 * Site icons: the flat shush emoji from the top-left logo, baked to static
 * files in public/icons. The version is part of every filename, so a new
 * design means new URLs and no CDN or iOS cache can serve an old icon. Bump
 * ICON_VERSION and regenerate the files together (see public/icons/README.md).
 */
export const ICON_VERSION = "v2"

const iconPath = (name: string) => `/icons/${name}-${ICON_VERSION}`

export const SITE_ICON_SVG = `${iconPath("shush")}.svg`
export const SITE_FAVICON_ICO = `${iconPath("favicon")}.ico`
export const SITE_FAVICON_PNG = `${iconPath("favicon")}-32.png`
export const SITE_APPLE_TOUCH_ICON = `${iconPath("apple-touch-icon")}.png`

export const SITE_APP_ICONS = [
  { src: `${iconPath("icon")}-192.png`, sizes: "192x192", type: "image/png" },
  { src: `${iconPath("icon")}-512.png`, sizes: "512x512", type: "image/png" },
] as const

export const SITE_MASKABLE_ICON = {
  src: `${iconPath("icon-maskable")}-512.png`,
  sizes: "512x512",
  type: "image/png",
} as const

/** Square logo for structured data. */
export const SITE_LOGO_PATH = SITE_APP_ICONS[1].src

/**
 * Media Session artwork: what the iPhone Dynamic Island and lock screen show
 * while the site plays sound.
 */
export const SITE_MEDIA_ARTWORK = [
  { src: `${iconPath("icon")}-96.png`, sizes: "96x96", type: "image/png" },
  { src: `${iconPath("icon")}-192.png`, sizes: "192x192", type: "image/png" },
  { src: `${iconPath("icon")}-256.png`, sizes: "256x256", type: "image/png" },
  { src: `${iconPath("icon")}-512.png`, sizes: "512x512", type: "image/png" },
] as const

/** Every file the icon constants point at, for tests and checks. */
export const ALL_SITE_ICON_PATHS = [
  SITE_ICON_SVG,
  SITE_FAVICON_ICO,
  SITE_FAVICON_PNG,
  SITE_APPLE_TOUCH_ICON,
  SITE_MASKABLE_ICON.src,
  ...SITE_APP_ICONS.map((icon) => icon.src),
  ...SITE_MEDIA_ARTWORK.map((icon) => icon.src),
]
