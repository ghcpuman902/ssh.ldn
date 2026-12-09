import { readFile } from "node:fs/promises"
import path from "node:path"

import { ImageResponse } from "next/og"

import { bandColour, inkOn } from "@/lib/map/noise-band-colour"
import { DEFAULT_NOISE_TIME_SLOT } from "@/lib/map/noise-time"
import {
  layoutSharePlace,
  layoutShareStreet,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_MAP_WIDTH,
  SHARE_CARD_WIDTH,
  splitShareAddress,
  type ShareCardInput,
} from "@/lib/map/share-card"
import { readShareReadings, type ShareReading } from "@/lib/map/share-card-readings"
import { STROKE } from "@/lib/stroke"
import { SITE_URL } from "@/lib/site"

const ASSETS = path.join(process.cwd(), "lib", "map", "share-card-assets")

type ShareFont = {
  name: string
  data: Buffer
  weight: 400 | 600 | 700
  style: "normal"
}

/** Read once per server instance. Bundled in the repo: no font fetch at render time. */
let assetsPromise: Promise<{ fonts: ShareFont[]; frame: string }> | null = null

const loadAssets = () => {
  assetsPromise ??= Promise.all([
    readFile(path.join(ASSETS, "inter-latin-400-normal.ttf")),
    readFile(path.join(ASSETS, "inter-latin-600-normal.ttf")),
    readFile(path.join(ASSETS, "geist-mono-latin-700-normal.ttf")),
    readFile(path.join(ASSETS, "london-frame.png")),
  ]).then(([regular, semibold, mono, frame]) => ({
    fonts: [
      { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "Inter", data: semibold, weight: 600 as const, style: "normal" as const },
      { name: "Geist Mono", data: mono, weight: 700 as const, style: "normal" as const },
    ],
    frame: `data:image/png;base64,${frame.toString("base64")}`,
  }))
  assetsPromise.catch(() => {
    assetsPromise = null
  })
  return assetsPromise
}

// The map menu's icons (lucide), inline because the card is not React DOM.
const ICONS = {
  road: [
    "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2",
    "M9 17h6",
  ],
  rail: [
    "M8 3.1V7a4 4 0 0 0 8 0V3.1",
    "m9 15-1-1",
    "m15 15 1-1",
    "M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z",
    "m8 19-2 3",
    "m16 19 2 3",
  ],
  airport: [
    "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z",
  ],
} as const

const LABELS = { road: "Road", rail: "Rail", airport: "Air" } as const

const SLOT_LABELS = {
  weekday: "Weekday",
  weekend: "Weekend",
  day: "day",
  night: "night",
} as const

const INK = "#1c1c1c"
const MUTED = "#737373"
const PANEL_TOP = 56
const PANEL_BOTTOM = 52

const ReadingCell = ({ reading, kind }: { reading: ShareReading | null; kind: keyof typeof ICONS }) => {
  const colour = reading && reading.db !== null ? bandColour(reading.layer, reading.band) : null
  const value = !reading ? "–" : reading.db !== null ? String(Math.round(reading.db)) : "0"
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={STROKE.regular} strokeLinecap="round" strokeLinejoin="round">
        {ICONS[kind].map((d) => (
          <path key={d} d={d} />
        ))}
        {kind === "road" ? (
          <>
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
          </>
        ) : null}
      </svg>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          marginTop: 12,
          minWidth: 84,
          padding: "6px 14px",
          borderRadius: 999,
          fontSize: 34,
          lineHeight: "40px",
          fontWeight: 600,
          backgroundColor: colour ?? "#f4f4f5",
          color: colour ? inkOn(colour) : MUTED,
        }}
      >
        {value}
      </div>
      <div style={{ display: "flex", marginTop: 10, fontSize: 20, color: MUTED }}>
        {LABELS[kind]}
      </div>
    </div>
  )
}

export const createShareCardImage = async (input: ShareCardInput) => {
  const timeSlot = input.timeSlot ?? DEFAULT_NOISE_TIME_SLOT
  const [{ fonts, frame }, readings] = await Promise.all([
    loadAssets(),
    readShareReadings(input.latitude, input.longitude, timeSlot),
  ])
  const lines = splitShareAddress(input.address)
  const street = layoutShareStreet(lines.street)
  const place = lines.place ? layoutSharePlace(lines.place, street.width) : ""
  const slotLabel = `${SLOT_LABELS[timeSlot.week]} ${SLOT_LABELS[timeSlot.part]}`
  const host = SITE_URL.replace(/^https?:\/\//, "")

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#ffffff",
          fontFamily: "Inter",
          color: INK,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          src={frame}
          width={SHARE_CARD_MAP_WIDTH}
          height={SHARE_CARD_HEIGHT}
          style={{ width: SHARE_CARD_MAP_WIDTH, height: SHARE_CARD_HEIGHT }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: SHARE_CARD_WIDTH - SHARE_CARD_MAP_WIDTH,
            height: SHARE_CARD_HEIGHT,
            padding: `${PANEL_TOP}px 44px ${PANEL_BOTTOM}px 24px`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                width: street.width,
                fontSize: street.fontSize,
                fontWeight: 600,
                lineHeight: `${street.lineHeight}px`,
                letterSpacing: -0.8,
                whiteSpace: street.lines === 1 ? "nowrap" : "normal",
              }}
            >
              {street.text}
            </div>
            {place ? (
              <div
                style={{
                  display: "flex",
                  marginTop: 8,
                  fontSize: 24,
                  lineHeight: "30px",
                  color: MUTED,
                  whiteSpace: "nowrap",
                }}
              >
                {place}
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 22 }}>
              <div style={{ display: "flex", fontSize: 22, fontWeight: 600 }}>Noise here</div>
              <div style={{ display: "flex", fontSize: 18, color: MUTED }}>{slotLabel} · dB</div>
            </div>
            <div style={{ display: "flex", borderTop: "1px solid #e4e4e7", paddingTop: 26 }}>
              {(["road", "rail", "airport"] as const).map((kind) => (
                <ReadingCell key={kind} kind={kind} reading={readings?.find((r) => r.kind === kind) ?? null} />
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Geist Mono", fontWeight: 700, fontSize: 30, letterSpacing: -1 }}>
              {host}
            </div>
            <div style={{ display: "flex", marginTop: 6, fontSize: 16, color: MUTED }}>
              DEFRA Round 4 strategic noise maps, annual average
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: SHARE_CARD_WIDTH,
      height: SHARE_CARD_HEIGHT,
      fonts,
      headers: {
        // A card without numbers (archive slow or down) should not stick for a week.
        "Cache-Control": readings
          ? "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"
          : "public, max-age=300, s-maxage=300",
      },
    }
  )
}
