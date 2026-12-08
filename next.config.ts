import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";

import { SITE_APPLE_TOUCH_ICON, SITE_FAVICON_ICO, SITE_FAVICON_PNG } from "./lib/site-icons";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // No links use prefetch={true}, so nothing relied on the legacy full prefetch.
  partialPrefetching: true,
  outputFileTracingExcludes: {
    "/api/map/defra/**": ["./data/noise/tiles/**"],
  },
  outputFileTracingIncludes: {
    "/api/map/poi-density/**": [
      "./public/poi-density/tiles/**",
      "./public/poi-density/empty.png",
    ],
    "/api/map/tube-geometry/**": ["./data/transit/**"],
    "/api/map/overground-geometry/**": ["./data/transit/**"],
    "/api/map/elizabeth-geometry/**": ["./data/transit/**"],
    "/api/map/dlr-geometry/**": ["./data/transit/**"],
    "/api/map/tram-geometry/**": ["./data/transit/**"],
    "/api/discovery/osm/nightlife/**": ["./data/osm-static/nightlife/**"],
    "/api/discovery/osm/rail-visual/**": [
      "./data/osm-static/rail-lines/**",
      "./data/osm-static/rail-stations/**",
    ],
    "/og/**": ["./lib/map/share-card-assets/**"],
    "/api/discovery/osm/green-spaces/**": ["./data/osm-static/green-spaces/**"],
  },
  // Old and default icon URLs that browsers and iOS probe on their own. They
  // land on the versioned icons, so a cached or guessed URL never shows a
  // template or stale icon. Temporary on purpose: the target changes with the
  // icon version.
  async redirects() {
    return [
      { source: "/favicon.ico", destination: SITE_FAVICON_ICO, permanent: false },
      { source: "/icon", destination: SITE_FAVICON_PNG, permanent: false },
      { source: "/apple-icon", destination: SITE_APPLE_TOUCH_ICON, permanent: false },
      { source: "/apple-touch-icon.png", destination: SITE_APPLE_TOUCH_ICON, permanent: false },
      { source: "/apple-touch-icon-precomposed.png", destination: SITE_APPLE_TOUCH_ICON, permanent: false },
    ]
  },
  turbopack: {
    ignoreIssue: [
      {
        path: "**/lib/server/local-noise-tile.ts",
        description: /Overly broad patterns/,
      },
      {
        path: "**/app/api/map/poi-density/**/route.ts",
        description: /Overly broad patterns/,
      },
      {
        path: "**/lib/server/static-transit-geometry.ts",
        description: /Overly broad patterns/,
      },
      {
        path: "**/lib/server/static-osm-cells.ts",
        description: /Overly broad patterns/,
      },
    ],
  },
};

export default withBotId(nextConfig);
