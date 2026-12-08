import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono, Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"

import "./globals.css"
import { SiteJsonLd } from "@/components/site-json-ld"
import { ThemeColorSync } from "@/components/theme-color-sync"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  SITE_DESCRIPTION,
  SITE_GITHUB_URL,
  getMetadataBase,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_OG_IMAGE,
  SITE_TITLE,
  SITE_TITLE_PREFIX,
  SITE_URL,
} from "@/lib/site"
import {
  SITE_APP_ICONS,
  SITE_APPLE_TOUCH_ICON,
  SITE_FAVICON_ICO,
  SITE_FAVICON_PNG,
  SITE_ICON_SVG,
} from "@/lib/site-icons"
import { THEME_COLOR_SCRIPT, THEME_COLORS } from "@/lib/theme-color"
import { cn } from "@/lib/utils"

const inter = Inter({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

// The site theme follows the OS (prefers-color-scheme); ThemeColorSync keeps
// the status bar in step with live changes.
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
}

// Canonical URLs are set per page; a layout-level canonical would leak onto
// every child route. The default share image is set here (and on the pages
// that define their own openGraph) rather than in `opengraph-image.tsx`: a
// file-based image would override the per-place card from `app/page.tsx`.
export const metadata: Metadata = {
  title: { default: SITE_TITLE, template: `${SITE_TITLE_PREFIX}%s` },
  description: SITE_DESCRIPTION,
  metadataBase: getMetadataBase(),
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  category: "utilities",
  authors: [{ name: SITE_NAME, url: SITE_GITHUB_URL }],
  creator: SITE_NAME,
  // Static, versioned files in public/icons (no app/icon or app/favicon.ico
  // file conventions), so a new design is a new URL and no cache reuses it.
  icons: {
    icon: [
      { url: SITE_ICON_SVG, type: "image/svg+xml" },
      { url: SITE_FAVICON_PNG, sizes: "32x32", type: "image/png" },
      { url: SITE_FAVICON_ICO, sizes: "any" },
      ...SITE_APP_ICONS.map(({ src, sizes, type }) => ({ url: src, sizes, type })),
    ],
    shortcut: [{ url: SITE_FAVICON_ICO }],
    apple: [{ url: SITE_APPLE_TOUCH_ICON, sizes: "180x180", type: "image/png" }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "en_GB",
    type: "website",
    images: [SITE_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_OG_IMAGE.url],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "bg-background antialiased",
        fontMono.variable,
        "font-sans",
        inter.variable
      )}
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_COLOR_SCRIPT }} />
        <SiteJsonLd />
        <ThemeProvider>
          <ThemeColorSync />
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster position="top-center" />
        </ThemeProvider>
        {/* `/_vercel/insights` is only injected on Vercel — skip local `next start`. */}
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  )
}
