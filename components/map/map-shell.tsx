"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react"
import dynamic from "next/dynamic"
import Map, {
  GeolocateControl,
  Marker,
  NavigationControl,
  type GeolocateErrorEvent,
  type MapLayerMouseEvent,
  type MapRef,
} from "react-map-gl/maplibre"
import { toast } from "sonner"
import { X } from "lucide-react"
import { useCursorNoise } from "@/hooks/use-cursor-noise"
import { useMapContextMenu } from "@/hooks/use-map-context-menu"
import { useMapLongPress } from "@/hooks/use-map-long-press"
import {
  MapContextMenu,
  type MapContextMenuPoint,
} from "@/components/map/map-context-menu"
import { useMapTypeToSearch } from "@/hooks/use-map-type-to-search"
import { useMapWindowClip } from "@/hooks/use-map-window-clip"
import { fetchNoiseLevels } from "@/lib/map/noise-levels"
import { fetchLocalLevels } from "@/lib/map/noise-local-levels"
import { snapReadingAtLngLat } from "@/lib/map/noise-tap-snap"
import { useNoisePrefetch } from "@/hooks/use-noise-prefetch"
import { useMapZoomControlStyles } from "@/hooks/use-map-zoom-control-styles"
import { useIsMobile } from "@/hooks/use-mobile"
import { useShiftDragRotate } from "@/hooks/use-shift-drag-rotate"
import { useViewportNightlifeGeoJson } from "@/hooks/use-viewport-nightlife-geojson"
import { useNoiseReveal } from "@/hooks/use-noise-reveal"
import { useBasemapLighting } from "@/hooks/use-basemap-lighting"
import { useSafariAudioUnlock } from "@/hooks/use-safari-audio-unlock"
import type { AnalyseState } from "@/components/map/map-analyse-panel"
// Voice mode is temporarily unwired so ElevenLabs stays off the map load path.
// import { VoiceModeButton } from "@/components/map/voice-mode-button"
import { NoiseMapLayers } from "@/components/map/noise-map-layers"
import { MapCenterCrosshair } from "@/components/map/map-center-crosshair"
import { SelectedLocationPin } from "@/components/map/selected-location-pin"
import { MapDataCredits } from "@/components/map/map-data-credits"
import {
  MapSearchBar,
  type MapSearchBarHandle,
  type MapSearchSelection,
} from "@/components/map/map-search-bar"
import { ExperimentalBuildings } from "@/components/map/experimental-buildings"
import { RiverServicesLayers } from "@/components/map/river-services-layers"
import { MapCompassControl } from "@/components/map/map-compass-control"
import { MapHelpControl } from "@/components/map/map-help-control"
import { MapLayerHelpSheet } from "@/components/map/map-layer-help-sheet"
import { NoiseLayerControls } from "@/components/map/noise-layer-controls"
import { MapTimeFrame, MapTimeVeil } from "@/components/map/map-time-frame"
import { VisualMapLayers } from "@/components/map/visual-map-layers"
import { useVisualLayerData } from "@/hooks/use-visual-layer-data"
import type { MapTheme } from "@/lib/map/config"
import { buildGeocodeResultFromCoordinates } from "@/lib/map/build-geocode-result"
import {
  DEFAULT_NOISE_TIME_SLOT,
  decodeNoiseTimeSlot,
  getCurrentNoiseTimeSlot,
  mapThemeForTimeSlot,
} from "@/lib/map/noise-time"
import { buildShareQuery } from "@/lib/map/share-card"
// import { locationContextFromAnalyse } from "@/lib/voice/location-context"
// import { isVoiceModeEnabledClient } from "@/lib/voice/voice-mode"
import { estimateClientNoiseScore } from "@/lib/map/client-noise-score"
import {
  fetchNearbyNoisyPois,
  getNoisyPoiStyle,
  type NearbyNoisyPoiSummary,
} from "@/lib/map/google-nearby-noisy-poi"
import type { GeocodeResult } from "@/lib/server/geocode-types"
import {
  getMapPixelRatio,
  getMapStyle,
  isWithinLondonBounds,
  LONDON_BOUNDS,
  LONDON_VIEWPORT,
  MAP_CONFIG,
} from "@/lib/map/config"
import {
  bindNightlifeEmojiImages,
  refreshNightlifeEmojiImages,
} from "@/lib/map/nightlife-emoji-images"
import {
  readNoiseLayerVisibility,
  readSoundMuted,
  readVisualLayerVisibility,
  writeNoiseLayerVisibility,
  writeSoundMuted,
  writeVisualLayerVisibility,
} from "@/lib/map/layer-visibility-storage"
import { noiseAudioEngine } from "@/lib/map/noise-audio-engine"
import { cn } from "@/lib/utils"

import "maplibre-gl/dist/maplibre-gl.css"
import "@/components/map/map-controls.css"

const MapAnalysePanel = dynamic(
  () =>
    import("@/components/map/map-analyse-panel").then(
      (mod) => mod.MapAnalysePanel
    ),
  { ssr: false }
)

const MapAnalyseSheet = dynamic(
  () =>
    import("@/components/map/map-analyse-sheet").then(
      (mod) => mod.MapAnalyseSheet
    ),
  { ssr: false }
)

const SEARCH_RESULT_ZOOM = 15
const GEOLOCATE_POSITION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 12_000,
  maximumAge: 60_000,
} as const
const GEOLOCATE_FIT_BOUNDS_OPTIONS = {
  maxZoom: SEARCH_RESULT_ZOOM,
  duration: 1200,
} as const
const PANEL_WIDTH = "26rem"
const PANEL_TRANSITION_MS = 300
/** Wait after nightlife settles before warming visual layers. */
const VISUAL_PREFETCH_SETTLE_MS = 400
/** If nightlife never settles, still warm visual layers after this. */
const VISUAL_PREFETCH_FALLBACK_MS = 3500

type PlanningApplicationResponse = {
  applicationId: string | null
  reference: string | null
  description: string | null
  status: string | null
  decisionType: string | null
  applicationTypeFull: string | null
  developmentType: string | null
  decisionDate: string | null
  distanceMeters: number | null
  planningAuthority: string | null
  url: string | null
  linkKind: "direct" | "entity" | "portal" | null
}

const parseShareCoordinates = (
  latParam: string | null,
  lngParam: string | null
) => {
  if (latParam === null || lngParam === null) {
    return null
  }

  const latitude = Number(latParam)
  const longitude = Number(lngParam)

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null
  }

  return { latitude, longitude }
}

const getShareSearchParams = () =>
  new URLSearchParams(
    typeof window === "undefined" ? "" : window.location.search
  )

/** The shared link's time slot, else the current one. Client only. */
const readInitialTimeSlot = () =>
  typeof window === "undefined"
    ? DEFAULT_NOISE_TIME_SLOT
    : (decodeNoiseTimeSlot(getShareSearchParams().get("timeSlot") ?? "") ??
      getCurrentNoiseTimeSlot())

const subscribeNever = () => () => {}

const replaceShareUrl = (query: string) => {
  if (typeof window === "undefined") return

  const nextUrl = query
    ? `${window.location.pathname}?${query}`
    : window.location.pathname
  const currentUrl = `${window.location.pathname}${window.location.search}`

  if (currentUrl === nextUrl) return

  window.history.replaceState(window.history.state, "", nextUrl)
}

export const MapShell = () => {
  const isMobile = useIsMobile()
  // False for the server render and hydration, true on the client after.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  )
  const [layerVisibility, setLayerVisibility] = useState(
    readNoiseLayerVisibility
  )
  const [visualLayerVisibility, setVisualLayerVisibility] = useState(
    readVisualLayerVisibility
  )
  // Only the placeholder renders until mounted, so reading the URL here
  // cannot cause a hydration mismatch.
  const [timeSlot, setTimeSlot] = useState(readInitialTimeSlot)
  // The Map keeps the style it mounted with; later day/night swaps go through
  // useBasemapLighting so runtime layers survive the diff.
  const [initialMapTheme] = useState<MapTheme>(() =>
    mapThemeForTimeSlot(timeSlot)
  )
  const [mapReady, setMapReady] = useState(false)
  const [mapHasIdled, setMapHasIdled] = useState(false)
  const [backgroundPrefetchReady, setBackgroundPrefetchReady] = useState(false)
  const [analyseState, setAnalyseState] = useState<AnalyseState>({
    status: "idle",
  })
  const [isSearching, setIsSearching] = useState(false)
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [searchExpanded, setSearchExpanded] = useState(false)
  const [mapCenterHintVisible, setMapCenterHintVisible] = useState(false)
  const desktopSearchRef = useRef<MapSearchBarHandle>(null)
  const mobileFloatingSearchRef = useRef<MapSearchBarHandle>(null)
  const mobileDockedSearchRef = useRef<MapSearchBarHandle>(null)
  const audioToggleEventsRef = useRef<number[]>([])
  const audioHelpShownRef = useRef(false)
  const [selectedLocation, setSelectedLocation] = useState<{
    latitude: number
    longitude: number
  } | null>(null)
  const [isPickingLocation, setIsPickingLocation] = useState(false)
  const [hoveredNoisyPoiId, setHoveredNoisyPoiId] = useState<string | null>(
    null
  )
  const [focusedNoisyPoiId, setFocusedNoisyPoiId] = useState<string | null>(
    null
  )
  const mapRef = useRef<MapRef>(null)
  const latestRequestIdRef = useRef(0)
  const hasHydratedFromUrlRef = useRef(false)
  const isRestoringFromUrlRef = useRef(false)
  const {
    clipContainerRef,
    mapWindowRef,
    logoRef,
    updateClip,
    syncClipDuringTransition,
  } = useMapWindowClip()
  const layoutGridRef = useRef<HTMLDivElement>(null)
  const applyZoomControlStyles = useMapZoomControlStyles(mapRef)
  const noiseReveal = useNoiseReveal(mapRef, mounted && mapReady)
  useNoisePrefetch(mapRef, mounted && mapReady && mapHasIdled)
  const {
    geoJson: nightlifeGeoJson,
    isFetching: nightlifeIsFetching,
    hasSettledInitial: nightlifeHasSettledInitial,
  } = useViewportNightlifeGeoJson(
    mapRef,
    mounted && mapReady && noiseReveal.stage === "complete"
  )
  const visualLayerData = useVisualLayerData(
    mapRef,
    mounted,
    visualLayerVisibility,
    {
      backgroundPrefetch: backgroundPrefetchReady,
      lineUpgrade: noiseReveal.lineUpgrade,
    }
  )
  // Basemap lighting shows the selected time (day = light, night = dark);
  // the site theme only styles the chrome around it.
  const mapTheme = mapThemeForTimeSlot(timeSlot)
  useBasemapLighting(mapRef, mapTheme, mounted && mapReady)
  const audioSampleMode = isMobile ? "center" : "cursor"
  const { intensityPercentages, localAmenityPercentages } = useCursorNoise({
    mapRef,
    nightlifeGeoJson,
    timeSlot,
    layerVisibility,
    samplingEnabled: mounted && mapReady,
    audioEnabled: mounted && audioEnabled,
    sampleMode: audioSampleMode,
  })

  // Phones start with sound on unless the visitor muted it last time.
  const [prevIsMobile, setPrevIsMobile] = useState(isMobile)
  if (prevIsMobile !== isMobile) {
    setPrevIsMobile(isMobile)
    if (isMobile) setAudioEnabled(!readSoundMuted())
  }

  useEffect(() => {
    writeNoiseLayerVisibility(layerVisibility)
  }, [layerVisibility])

  useEffect(() => {
    writeVisualLayerVisibility(visualLayerVisibility)
  }, [visualLayerVisibility])

  // Quiet-gated visual prefetch: wait until nightlife has settled (or timeout)
  // so background OSM/transit fetches do not race the critical cold-open path.
  useEffect(() => {
    if (!mapHasIdled || backgroundPrefetchReady) return

    let settleTimer: number | undefined
    const fallbackTimer = window.setTimeout(() => {
      setBackgroundPrefetchReady(true)
    }, VISUAL_PREFETCH_FALLBACK_MS)

    if (nightlifeHasSettledInitial && !nightlifeIsFetching) {
      settleTimer = window.setTimeout(() => {
        setBackgroundPrefetchReady(true)
      }, VISUAL_PREFETCH_SETTLE_MS)
    }

    return () => {
      window.clearTimeout(fallbackTimer)
      if (settleTimer !== undefined) window.clearTimeout(settleTimer)
    }
  }, [
    backgroundPrefetchReady,
    mapHasIdled,
    nightlifeHasSettledInitial,
    nightlifeIsFetching,
  ])

  useEffect(() => {
    if (!mounted) return

    updateClip()
    mapRef.current?.resize()
  }, [mounted, updateClip])

  useEffect(() => {
    if (!mounted) return

    const map = mapRef.current?.getMap()
    if (!map) return

    bindNightlifeEmojiImages(map)
  }, [mounted, mapTheme])

  useEffect(() => {
    if (!nightlifeGeoJson?.features.length) return

    const map = mapRef.current?.getMap()
    if (!map) return

    refreshNightlifeEmojiImages(map)
  }, [nightlifeGeoJson])

  const handleSearch = useCallback(
    async ({ address, resolvedGeocode }: MapSearchSelection) => {
      const requestId = ++latestRequestIdRef.current
      const isStale = () => latestRequestIdRef.current !== requestId

      setSearchQuery(address)
      setSearchExpanded(true)
      setIsSearching(true)

      if (resolvedGeocode) {
        setSelectedLocation({
          latitude: resolvedGeocode.latitude,
          longitude: resolvedGeocode.longitude,
        })
        mapRef.current?.flyTo({
          center: [resolvedGeocode.longitude, resolvedGeocode.latitude],
          zoom: SEARCH_RESULT_ZOOM,
          duration: 1200,
        })
      }

      setAnalyseState({
        status: "analysing",
        address,
        geocode: resolvedGeocode
          ? { status: "done", data: resolvedGeocode }
          : { status: "running" },
        score: resolvedGeocode ? { status: "running" } : { status: "queued" },
        planning: resolvedGeocode
          ? { status: "running" }
          : { status: "queued" },
        noisyPois: resolvedGeocode
          ? { status: "running" }
          : { status: "queued" },
      })
      setHoveredNoisyPoiId(null)
      setFocusedNoisyPoiId(null)

      const patchAnalyse = (
        patch: Partial<
          Pick<
            Extract<AnalyseState, { status: "analysing" }>,
            "geocode" | "noiseLevels" | "score" | "planning" | "noisyPois"
          >
        >
      ) => {
        if (isStale()) return

        setAnalyseState((current) =>
          current.status === "analysing" ? { ...current, ...patch } : current
        )
      }

      const focusLocation = (latitude: number, longitude: number) => {
        setSelectedLocation({ latitude, longitude })
        mapRef.current?.flyTo({
          center: [longitude, latitude],
          zoom: SEARCH_RESULT_ZOOM,
          duration: 1200,
        })
      }

      // Our own numbers come first and never wait for Google (DESIGN section 7).
      const runNoiseLevelsTask = async (
        latitude: number,
        longitude: number
      ) => {
        patchAnalyse({ noiseLevels: { status: "running" } })

        try {
          // Zoomed out, read the cell the noise layer drew under the pin (tap snap).
          const reading = snapReadingAtLngLat(mapRef.current?.getMap(), {
            latitude,
            longitude,
          })
          const [data, local] = await Promise.all([
            fetchNoiseLevels(reading),
            fetchLocalLevels(reading.latitude, reading.longitude).catch(
              () => null
            ),
          ])
          patchAnalyse({
            noiseLevels: { status: "done", data: { ...data, local } },
          })
        } catch (error) {
          patchAnalyse({
            noiseLevels: {
              status: "failed",
              message:
                error instanceof Error
                  ? error.message
                  : "Noise levels unavailable",
            },
          })
        }
      }

      // Google loads after the point API has answered (or 2.5 s, whichever is
      // first), so its script never competes with our numbers on a slow link.
      const runNoisyPoiAfterLevels = (
        levels: Promise<void>,
        latitude: number,
        longitude: number
      ) =>
        Promise.race([
          levels,
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]).then(() => runNoisyPoiTask(latitude, longitude))

      const runInstantScoreTask = async (
        latitude: number,
        longitude: number
      ) => {
        patchAnalyse({ score: { status: "running" } })

        try {
          const zoom = mapRef.current?.getMap()?.getZoom() ?? SEARCH_RESULT_ZOOM
          const scoreData = await estimateClientNoiseScore({
            latitude,
            longitude,
            zoom,
            nightlifeGeoJson,
          })

          if (isStale()) return

          patchAnalyse({ score: { status: "done", data: scoreData } })
        } catch (error) {
          patchAnalyse({
            score: {
              status: "failed",
              message:
                error instanceof Error ? error.message : "Score unavailable",
            },
          })
        }
      }

      const runNoisyPoiTask = async (latitude: number, longitude: number) => {
        patchAnalyse({ noisyPois: { status: "running" } })

        try {
          const noisyPois = await fetchNearbyNoisyPois({ latitude, longitude })

          if (isStale()) return

          patchAnalyse({ noisyPois: { status: "done", data: noisyPois } })
        } catch (error) {
          patchAnalyse({
            noisyPois: {
              status: "failed",
              message:
                error instanceof Error
                  ? error.message
                  : "Nearby venue lookup unavailable",
            },
          })
        }
      }

      const runPlanningTask = async (latitude: number, longitude: number) => {
        patchAnalyse({ planning: { status: "running" } })

        try {
          const planningParams = new URLSearchParams({
            lat: String(latitude),
            lng: String(longitude),
          })
          const planningResponse = await fetch(
            `/api/planning/nearby?${planningParams.toString()}`
          )
          const planningData = (await planningResponse.json()) as
            | { planningApplications: PlanningApplicationResponse[] }
            | { error: string }

          if (!planningResponse.ok || "error" in planningData) {
            throw new Error(
              "error" in planningData
                ? planningData.error
                : "Planning applications unavailable"
            )
          }

          if (isStale()) return

          patchAnalyse({
            planning: {
              status: "done",
              data: planningData.planningApplications,
            },
          })
        } catch (error) {
          patchAnalyse({
            planning: {
              status: "failed",
              message:
                error instanceof Error
                  ? error.message
                  : "Planning applications unavailable",
            },
          })
        }
      }

      const runGeocodeTask = async () => {
        patchAnalyse({ geocode: { status: "running" } })

        try {
          const geocodeParams = new URLSearchParams({ address })

          const geocodeResponse = await fetch(
            `/api/discovery/geocode?${geocodeParams.toString()}`
          )
          const geocodeData = (await geocodeResponse.json()) as
            GeocodeResult | { error: string }

          if (!geocodeResponse.ok || "error" in geocodeData) {
            throw new Error(
              "error" in geocodeData ? geocodeData.error : "Geocoding failed"
            )
          }

          if (isStale()) return null

          focusLocation(geocodeData.latitude, geocodeData.longitude)
          patchAnalyse({ geocode: { status: "done", data: geocodeData } })
          return geocodeData
        } catch (error) {
          patchAnalyse({
            geocode: {
              status: "failed",
              message:
                error instanceof Error ? error.message : "Geocoding failed",
            },
          })
          return null
        }
      }

      try {
        if (resolvedGeocode) {
          const levels = runNoiseLevelsTask(
            resolvedGeocode.latitude,
            resolvedGeocode.longitude
          )
          await Promise.all([
            levels,
            runInstantScoreTask(
              resolvedGeocode.latitude,
              resolvedGeocode.longitude
            ),
            runPlanningTask(
              resolvedGeocode.latitude,
              resolvedGeocode.longitude
            ),
            runNoisyPoiAfterLevels(
              levels,
              resolvedGeocode.latitude,
              resolvedGeocode.longitude
            ),
          ])
        } else {
          const geocodeResult = await runGeocodeTask()

          if (isStale()) return

          if (geocodeResult) {
            const levels = runNoiseLevelsTask(
              geocodeResult.latitude,
              geocodeResult.longitude
            )
            void runInstantScoreTask(
              geocodeResult.latitude,
              geocodeResult.longitude
            )
            void runPlanningTask(
              geocodeResult.latitude,
              geocodeResult.longitude
            )
            void runNoisyPoiAfterLevels(
              levels,
              geocodeResult.latitude,
              geocodeResult.longitude
            )
          } else {
            patchAnalyse({
              score: {
                status: "failed",
                message: "Waiting for a valid location before scoring",
              },
              planning: {
                status: "failed",
                message: "Waiting for a valid location before planning lookup",
              },
              noisyPois: {
                status: "failed",
                message: "Waiting for a valid location before venue lookup",
              },
            })
          }
        }
      } finally {
        if (!isStale()) {
          setIsSearching(false)
        }
      }
    },
    [nightlifeGeoJson]
  )

  const handleCloseAnalyse = useCallback(() => {
    latestRequestIdRef.current += 1
    setAnalyseState({ status: "idle" })
    setSelectedLocation(null)
    setIsSearching(false)
    setHoveredNoisyPoiId(null)
    setFocusedNoisyPoiId(null)
    setSearchQuery("")
    setSearchExpanded(false)
    setMapCenterHintVisible(false)
    // Clear share params immediately so dismiss does not wait on the sync effect.
    if (getShareSearchParams().toString().length > 0) {
      replaceShareUrl("")
    }
  }, [])

  const urlAddress =
    analyseState.status === "analysing" &&
    analyseState.geocode.status === "done"
      ? analyseState.geocode.data.normalizedAddress || analyseState.address
      : null
  const urlScore =
    analyseState.status === "analysing" && analyseState.score.status === "done"
      ? Math.round(analyseState.score.data.noiseScore)
      : undefined
  const urlLatitude =
    analyseState.status === "analysing" &&
    analyseState.geocode.status === "done"
      ? analyseState.geocode.data.latitude
      : null
  const urlLongitude =
    analyseState.status === "analysing" &&
    analyseState.geocode.status === "done"
      ? analyseState.geocode.data.longitude
      : null

  // Restores a shared link once the map has loaded. Runs from the map's
  // onLoad event rather than an effect, since it starts a search.
  const restoreFromShareUrl = useCallback(() => {
    if (hasHydratedFromUrlRef.current) return

    hasHydratedFromUrlRef.current = true

    const shareSearchParams = getShareSearchParams()
    const address = shareSearchParams.get("address")?.trim() ?? ""
    const coordinates = parseShareCoordinates(
      shareSearchParams.get("lat"),
      shareSearchParams.get("lng")
    )
    // The shared time slot was already applied when state was created.

    const hasShareTarget = Boolean(address || coordinates)

    if (!hasShareTarget) {
      return
    }

    isRestoringFromUrlRef.current = true

    if (address && coordinates) {
      void handleSearch({
        address,
        resolvedGeocode: buildGeocodeResultFromCoordinates(
          address,
          coordinates.latitude,
          coordinates.longitude,
          {
            geocoderName: "shared-url",
            source: "shared-url",
            sourceEndpoint: "client-side URL params",
          }
        ),
      })
      return
    }

    if (address) {
      void handleSearch({ address })
      return
    }

    if (coordinates) {
      const fallbackAddress = `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`

      void handleSearch({
        address: fallbackAddress,
        resolvedGeocode: buildGeocodeResultFromCoordinates(
          fallbackAddress,
          coordinates.latitude,
          coordinates.longitude,
          {
            geocoderName: "shared-url",
            source: "shared-url",
            sourceEndpoint: "client-side URL params",
          }
        ),
      })
    }
  }, [handleSearch])

  useEffect(() => {
    if (!mounted || !mapReady || !hasHydratedFromUrlRef.current) return

    if (isRestoringFromUrlRef.current) {
      if (analyseState.status === "analysing") {
        isRestoringFromUrlRef.current = false
      } else {
        return
      }
    }

    const nextQuery =
      urlAddress !== null && urlLatitude !== null && urlLongitude !== null
        ? buildShareQuery({
            address: urlAddress,
            latitude: urlLatitude,
            longitude: urlLongitude,
            timeSlot,
            score: urlScore,
          })
        : ""

    const currentQuery = getShareSearchParams().toString()

    if (nextQuery === currentQuery) {
      return
    }

    replaceShareUrl(nextQuery)
  }, [
    analyseState.status,
    mounted,
    mapReady,
    timeSlot,
    urlAddress,
    urlLatitude,
    urlLongitude,
    urlScore,
  ])

  const handleNoisyPoiFocus = useCallback((poi: NearbyNoisyPoiSummary) => {
    setFocusedNoisyPoiId((current) =>
      current === poi.placeId ? null : poi.placeId
    )
  }, [])

  const handleMapLocationPicked = useCallback(
    async (latitude: number, longitude: number) => {
      try {
        const params = new URLSearchParams({
          lat: String(latitude),
          lng: String(longitude),
        })
        const response = await fetch(
          `/api/discovery/geocode/reverse?${params.toString()}`
        )
        const data = (await response.json()) as
          GeocodeResult | { error: string }

        if (!response.ok || "error" in data) {
          throw new Error(
            "error" in data ? data.error : "Reverse geocoding failed"
          )
        }

        await handleSearch({
          address: data.normalizedAddress,
          resolvedGeocode: data,
        })
      } catch {
        const fallbackAddress = `Dropped pin (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`

        await handleSearch({
          address: fallbackAddress,
          resolvedGeocode: buildGeocodeResultFromCoordinates(
            fallbackAddress,
            latitude,
            longitude,
            {
              geocoderName: "map-pin-drop",
              source: "map-pin-drop",
              sourceEndpoint: "client-side map click",
              warnings: [
                "Reverse geocoding failed; using dropped pin coordinates.",
              ],
            }
          ),
        })
      }
    },
    [handleSearch]
  )

  const handleSelectFromMap = useCallback(() => {
    setIsPickingLocation(true)
    toast.info("Click anywhere on the map to select that location.", {
      id: "map-pick-location-hint",
      duration: 6000,
    })
  }, [])

  const handleUseMapCenter = useCallback(() => {
    const center = mapRef.current?.getMap()?.getCenter()
    if (!center) {
      toast.error("Map is not ready yet. Try again in a moment.")
      return
    }

    void handleMapLocationPicked(center.lat, center.lng)
  }, [handleMapLocationPicked])

  const handleUseCurrentLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Location is not available in this browser.")
      return
    }

    toast.info("Getting your location…", {
      id: "current-location-pending",
      duration: 8000,
    })

    navigator.geolocation.getCurrentPosition(
      (position) => {
        toast.dismiss("current-location-pending")
        const { latitude, longitude } = position.coords

        if (!isWithinLondonBounds(latitude, longitude)) {
          toast.error("Your location is outside Greater London.")
          return
        }

        mapRef.current?.flyTo({
          center: [longitude, latitude],
          zoom: SEARCH_RESULT_ZOOM,
          duration: 1200,
        })
        void handleMapLocationPicked(latitude, longitude)
      },
      (error) => {
        toast.dismiss("current-location-pending")

        if (error.code === error.PERMISSION_DENIED) {
          toast.error(
            "Location permission denied. Enable it in browser settings."
          )
          return
        }

        if (error.code === error.TIMEOUT) {
          toast.error("Timed out getting your location. Try again.")
          return
        }

        toast.error("Could not get your current location.")
      },
      GEOLOCATE_POSITION_OPTIONS
    )
  }, [handleMapLocationPicked])

  const handleGeolocateError = useCallback((error: GeolocateErrorEvent) => {
    if (error.code === error.PERMISSION_DENIED) {
      toast.error("Location permission denied. Enable it in browser settings.")
      return
    }

    if (error.code === error.TIMEOUT) {
      toast.error("Timed out getting your location. Try again.")
      return
    }

    toast.error("Could not get your current location.")
  }, [])

  const handleGeolocateOutOfMaxBounds = useCallback(() => {
    toast.error("Your location is outside Greater London.")
  }, [])

  const [contextMenu, setContextMenu] = useState<MapContextMenuPoint | null>(
    null
  )
  const closeContextMenu = useCallback(() => setContextMenu(null), [])

  const openContextMenu = useCallback(
    (
      {
        latitude,
        longitude,
        clientX,
        clientY,
      }: {
        latitude: number
        longitude: number
        clientX: number
        clientY: number
      },
      touch: boolean
    ) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
      setMapCenterHintVisible(false)
      setContextMenu({ x: clientX, y: clientY, latitude, longitude, touch })
    },
    []
  )

  const handleMapLongPress = useCallback(
    (point: {
      latitude: number
      longitude: number
      clientX: number
      clientY: number
    }) => openContextMenu(point, true),
    [openContextMenu]
  )
  const handleMapRightClick = useCallback(
    (point: {
      latitude: number
      longitude: number
      clientX: number
      clientY: number
    }) => openContextMenu(point, false),
    [openContextMenu]
  )

  const handleAnalyseHere = useCallback(
    ({ latitude, longitude }: MapContextMenuPoint) => {
      setContextMenu(null)
      void handleMapLocationPicked(latitude, longitude)
    },
    [handleMapLocationPicked]
  )

  useEffect(() => {
    if (!contextMenu) return
    const map = mapRef.current?.getMap()
    if (!map) return
    map.once("movestart", closeContextMenu)
    return () => {
      map.off("movestart", closeContextMenu)
    }
  }, [contextMenu, closeContextMenu])

  useShiftDragRotate(mapRef, mounted && mapReady)
  useMapContextMenu(
    mapRef,
    mounted && mapReady && !isMobile,
    handleMapRightClick
  )
  useMapLongPress(mapRef, mounted && mapReady && isMobile, handleMapLongPress)

  const handleMapClick = useCallback(
    (event: MapLayerMouseEvent) => {
      if (!isPickingLocation) return

      const { lat, lng } = event.lngLat
      setIsPickingLocation(false)
      toast.dismiss("map-pick-location-hint")
      void handleMapLocationPicked(lat, lng)
    },
    [handleMapLocationPicked, isPickingLocation]
  )

  useEffect(() => {
    const map = mapRef.current?.getMap()
    if (!map) return

    map.getCanvas().style.cursor = isPickingLocation ? "crosshair" : ""
  }, [isPickingLocation, mapReady])

  useEffect(() => {
    if (!isPickingLocation) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return

      setIsPickingLocation(false)
      toast.dismiss("map-pick-location-hint")
    }

    document.addEventListener("keydown", handleKeyDown)

    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [isPickingLocation])

  const showMobileAudioHelp = useCallback(
    (reason: "start" | "frustration") => {
      if (!isMobile) return

      toast.info(
        reason === "start"
          ? "Sound samples the map centre now — pan until the crosshair sits over the place you want to hear."
          : "If you still cannot hear it, check media volume, Silent Mode / ring switch, and Bluetooth output.",
        {
          id:
            reason === "start"
              ? "mobile-audio-center-help"
              : "mobile-audio-device-help",
          duration: reason === "start" ? 4200 : 7000,
        }
      )
    },
    [isMobile]
  )

  const handleOpenHelp = useCallback(() => {
    setHelpOpen(true)
  }, [])

  const handleAudioEnabledChange = useCallback(
    (nextEnabled: boolean) => {
      if (nextEnabled) {
        noiseAudioEngine.unlockFromUserGesture()
      }
      setAudioEnabled(nextEnabled)
      writeSoundMuted(!nextEnabled)

      if (!isMobile) return

      const now = Date.now()
      audioToggleEventsRef.current = [
        ...audioToggleEventsRef.current.filter((time) => now - time < 18_000),
        now,
      ]

      if (nextEnabled && !audioHelpShownRef.current) {
        audioHelpShownRef.current = true
        showMobileAudioHelp("start")
      }

      if (audioToggleEventsRef.current.length >= 4) {
        showMobileAudioHelp("frustration")
        audioToggleEventsRef.current = []
      }
    },
    [isMobile, showMobileAudioHelp]
  )

  const handleMapAudioUnlock = useCallback(() => {
    const mobileViewport =
      isMobile || (typeof window !== "undefined" && window.innerWidth < 768)

    if (!audioEnabled && (!mobileViewport || readSoundMuted())) return

    noiseAudioEngine.unlockFromUserGesture()
    if (mobileViewport && !audioEnabled) {
      setAudioEnabled(true)
    }
  }, [audioEnabled, isMobile])

  useSafariAudioUnlock(mounted && mapReady, handleMapAudioUnlock)

  const analyseOpen = analyseState.status !== "idle"
  const noisyPois = useMemo(
    () =>
      analyseState.status === "analysing" &&
      analyseState.noisyPois.status === "done"
        ? analyseState.noisyPois.data
        : [],
    [analyseState]
  )
  // Voice mode temporarily disabled — restore with VoiceModeButton import above.
  // const voiceContext = useMemo(() => {
  //   if (analyseState.status !== "analysing") {
  //     return null
  //   }
  //
  //   if (analyseState.geocode.status !== "done") {
  //     return null
  //   }
  //
  //   return locationContextFromAnalyse(analyseState, timeSlot)
  // }, [analyseState, timeSlot])

  const searchBarProps = {
    onSearch: handleSearch,
    onSelectFromMap: isMobile ? undefined : handleSelectFromMap,
    onUseCurrentLocation: handleUseCurrentLocation,
    onUseMapCenter: handleUseMapCenter,
    isSearching,
    query: searchQuery,
    onQueryChange: setSearchQuery,
    expanded: searchExpanded,
    onExpandedChange: setSearchExpanded,
  }

  const showMapCenterCrosshair =
    mapCenterHintVisible || (isMobile && audioEnabled)

  const activeSearchRef = isMobile
    ? analyseOpen
      ? mobileDockedSearchRef
      : mobileFloatingSearchRef
    : desktopSearchRef

  const handleTypeToSearch = useCallback((character: string) => {
    setSearchExpanded(true)
    setSearchQuery((current) => `${current}${character}`)
  }, [])

  useMapTypeToSearch({
    searchRef: activeSearchRef,
    onType: handleTypeToSearch,
  })

  useEffect(() => {
    if (!mounted) return

    return syncClipDuringTransition(PANEL_TRANSITION_MS, () => {
      mapRef.current?.resize()
    })
  }, [analyseOpen, mounted, syncClipDuringTransition])

  useEffect(() => {
    const grid = layoutGridRef.current
    if (!grid || !mounted) return

    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target !== grid) return
      if (event.propertyName !== "grid-template-columns") return

      updateClip()
      mapRef.current?.resize()
    }

    grid.addEventListener("transitionend", handleTransitionEnd)

    return () => grid.removeEventListener("transitionend", handleTransitionEnd)
  }, [mounted, updateClip])

  if (!mounted) {
    return (
      <div
        aria-hidden
        className="h-svh w-full animate-pulse bg-background p-4 md:p-5"
      >
        <div className="h-full w-full rounded-4xl bg-muted" />
      </div>
    )
  }

  return (
    <div className="relative h-svh w-full bg-background p-4 md:p-5">
      <MapTimeFrame timeSlot={timeSlot} />

      <div
        className={cn(
          "pointer-events-auto absolute z-50 max-md:hidden",
          "transition-[width,top,right] duration-300 ease-in-out",
          analyseOpen
            ? "top-4 right-4 w-104 md:top-5 md:right-5"
            : "top-2 right-2 w-fit md:top-7.5 md:right-7.5"
        )}
      >
        <div className={cn("flex w-full items-center", analyseOpen && "gap-2")}>
          <div className="min-w-0 flex-1">
            <MapSearchBar
              ref={desktopSearchRef}
              variant={analyseOpen ? "docked" : "floating"}
              instanceId="desktop"
              {...searchBarProps}
              onMapCenterHintChange={
                isMobile ? undefined : setMapCenterHintVisible
              }
            />
          </div>
          <div
            className={cn(
              "relative flex shrink-0 items-center justify-center",
              analyseOpen ? "w-11" : "w-0"
            )}
          >
            <button
              type="button"
              data-analyse-close
              aria-label="Close analysis panel"
              aria-hidden={!analyseOpen}
              tabIndex={analyseOpen ? 0 : -1}
              disabled={!analyseOpen}
              onClick={handleCloseAnalyse}
              className={cn(
                "flex size-11 items-center justify-center rounded-full border border-border/60 bg-background text-foreground transition-[opacity,transform] duration-200 ease-out hover:bg-muted/60 motion-reduce:transform-none motion-reduce:transition-none",
                analyseOpen
                  ? "scale-100 opacity-100"
                  : "pointer-events-none scale-75 opacity-0"
              )}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={layoutGridRef}
        className={cn(
          "relative grid h-full min-h-0 grid-cols-1",
          "md:transition-[grid-template-columns,gap] md:duration-300 md:ease-in-out",
          analyseOpen
            ? "md:grid-cols-[minmax(0,1fr)_var(--map-panel-width)] md:gap-4"
            : "md:grid-cols-[minmax(0,1fr)_0px] md:gap-0"
        )}
        style={{ "--map-panel-width": PANEL_WIDTH } as CSSProperties}
      >
        <div
          ref={mapWindowRef}
          data-map-window
          data-map-lighting={timeSlot.part}
          className="relative z-0 min-h-0 min-w-0"
        >
          <div
            ref={clipContainerRef}
            className={cn(
              "absolute inset-0",
              audioEnabled && "map-noise-sampling"
            )}
          >
            <Map
              ref={mapRef}
              initialViewState={LONDON_VIEWPORT}
              mapStyle={getMapStyle(initialMapTheme)}
              minZoom={MAP_CONFIG.minZoom}
              maxZoom={MAP_CONFIG.maxZoom}
              maxBounds={LONDON_BOUNDS}
              pixelRatio={getMapPixelRatio()}
              style={{ width: "100%", height: "100%" }}
              attributionControl={false}
              reuseMaps
              dragRotate={false}
              boxZoom={false}
              onClick={handleMapClick}
              onLoad={() => {
                const map = mapRef.current?.getMap()
                if (map) {
                  bindNightlifeEmojiImages(map)
                  map.once("idle", () => setMapHasIdled(true))
                  if (process.env.NODE_ENV === "development") {
                    ;(
                      window as Window & {
                        __sshMap?: ReturnType<MapRef["getMap"]>
                      }
                    ).__sshMap = map
                  }
                }
                setMapReady(true)
                restoreFromShareUrl()
                updateClip()
                mapRef.current?.resize()
                applyZoomControlStyles()
                noiseAudioEngine.prefetch()
              }}
            >
              <NoiseMapLayers
                visibility={layerVisibility}
                timeSlot={timeSlot}
                nightlifeGeoJson={nightlifeGeoJson}
                revealStage={noiseReveal.stage}
                rasterFadeMs={noiseReveal.rasterFadeMs}
              />
              <VisualMapLayers
                visibility={visualLayerVisibility}
                data={visualLayerData}
                theme={mapTheme}
              />
              <RiverServicesLayers theme={mapTheme} />
              <ExperimentalBuildings theme={mapTheme} />
              {selectedLocation ? (
                <Marker
                  longitude={selectedLocation.longitude}
                  latitude={selectedLocation.latitude}
                  anchor="bottom"
                >
                  <SelectedLocationPin />
                </Marker>
              ) : null}
              {noisyPois.map((poi, index) => {
                const isHighlighted =
                  hoveredNoisyPoiId === poi.placeId ||
                  focusedNoisyPoiId === poi.placeId
                const style = getNoisyPoiStyle(
                  poi.primaryType,
                  poi.categoryLabel
                )

                return (
                  <Marker
                    key={poi.placeId}
                    longitude={poi.longitude}
                    latitude={poi.latitude}
                    anchor="center"
                  >
                    <button
                      type="button"
                      aria-label={`Highlight ${poi.name} on the map, ${poi.distanceMeters}m away`}
                      aria-pressed={focusedNoisyPoiId === poi.placeId}
                      onMouseEnter={(event) => {
                        event.stopPropagation()
                        setHoveredNoisyPoiId(poi.placeId)
                      }}
                      onMouseLeave={(event) => {
                        event.stopPropagation()
                        setHoveredNoisyPoiId(null)
                      }}
                      onClick={(event) => {
                        event.stopPropagation()
                        handleNoisyPoiFocus(poi)
                      }}
                      className={cn(
                        "relative flex size-6 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold text-white shadow-md transition-transform duration-150 ease-out hover:scale-115 active:scale-95",
                        isHighlighted && "z-10 scale-125"
                      )}
                      style={{ backgroundColor: style.color }}
                    >
                      {focusedNoisyPoiId === poi.placeId ? (
                        <span
                          aria-hidden
                          className="absolute inset-0 rounded-full opacity-75 motion-safe:animate-ping"
                          style={{ backgroundColor: style.color }}
                        />
                      ) : null}
                      <span className="relative">{index + 1}</span>
                    </button>
                  </Marker>
                )
              })}
              {isMobile ? (
                <MapHelpControl
                  mapRef={mapRef}
                  enabled={mapReady}
                  onOpen={handleOpenHelp}
                />
              ) : null}
              <NavigationControl
                position="bottom-left"
                showCompass={false}
                visualizePitch={false}
              />
              <GeolocateControl
                position="bottom-left"
                showUserLocation={false}
                showAccuracyCircle={false}
                trackUserLocation={false}
                positionOptions={GEOLOCATE_POSITION_OPTIONS}
                fitBoundsOptions={GEOLOCATE_FIT_BOUNDS_OPTIONS}
                onError={handleGeolocateError}
                onOutOfMaxBounds={handleGeolocateOutOfMaxBounds}
              />
              {/* Added last, so it sits on top of the bottom-left stack. */}
              <MapCompassControl position="bottom-left" />
            </Map>

            <MapTimeVeil part={timeSlot.part} />
            <MapContextMenu
              point={contextMenu}
              timeSlot={timeSlot}
              audioEnabled={audioEnabled}
              onClose={closeContextMenu}
              onAnalyse={handleAnalyseHere}
              onAnalyseCentre={handleUseMapCenter}
              onAnalyseMyLocation={handleUseCurrentLocation}
              onAudioEnabledChange={handleAudioEnabledChange}
            />

            <div aria-hidden className="map-lighting-vignette" />
            {showMapCenterCrosshair ? <MapCenterCrosshair /> : null}

            {/* Sit inside the map clip so backdrop-filter can sample the canvas. */}
            <div className="pointer-events-none absolute inset-0 z-10">
              <div className="pointer-events-none absolute right-4 bottom-4 w-fit max-w-[calc(100%-2rem)] md:right-2.5 md:bottom-2.5">
                <NoiseLayerControls
                  visibility={layerVisibility}
                  visualVisibility={visualLayerVisibility}
                  timeSlot={timeSlot}
                  intensityPercentages={intensityPercentages}
                  localAmenityPercentages={localAmenityPercentages}
                  audioEnabled={audioEnabled}
                  audioSampleMode={audioSampleMode}
                  onVisibilityChange={setLayerVisibility}
                  onVisualVisibilityChange={setVisualLayerVisibility}
                  onTimeSlotChange={setTimeSlot}
                  onAudioEnabledChange={handleAudioEnabledChange}
                />
              </div>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-0 z-10">
            <div
              ref={logoRef}
              aria-label="ssh-ldn London Noise Map"
              className="pointer-events-none absolute top-0 left-0 w-fit pr-2.5 pb-2 md:pr-3.5 md:pb-2.5"
            >
              <div className="flex items-center gap-1 md:gap-1.5">
                <span
                  aria-hidden
                  className="shrink-0 translate-y-1 text-[1.5rem] leading-none md:translate-y-1.5 md:text-[1.8rem]"
                >
                  🤫
                </span>
                <div className="flex -translate-y-px flex-col gap-0 leading-none">
                  <span className="font-mono text-2xl leading-none font-bold tracking-tight text-foreground md:text-4xl">
                    ssh-ldn
                  </span>
                  <p className="text-[10px] leading-none text-muted-foreground">
                    London Noise Map
                  </p>
                </div>
              </div>
            </div>

            <div
              className={cn(
                "pointer-events-auto absolute top-4 right-4 z-20 md:hidden",
                analyseOpen && "pointer-events-none hidden opacity-0"
              )}
            >
              <MapSearchBar
                ref={mobileFloatingSearchRef}
                variant="floating"
                instanceId="mobile-floating"
                {...searchBarProps}
                onMapCenterHintChange={
                  analyseOpen ? undefined : setMapCenterHintVisible
                }
              />
            </div>

            {/* In the page gutter under the map window (p-4 / md:p-5), so the
                credits sit on the plain page: no pill, nothing over the map. */}
            <div className="pointer-events-none absolute inset-x-4 top-full z-20 flex h-4 items-center md:inset-x-5 md:h-5">
              <MapDataCredits />
            </div>
          </div>
        </div>

        <div
          className={cn(
            "hidden min-h-0 min-w-0 flex-col overflow-hidden md:flex",
            "md:h-full md:transition-none",
            analyseOpen ? "md:pointer-events-auto" : "md:pointer-events-none"
          )}
        >
          <div aria-hidden className="hidden h-14 shrink-0 md:block" />

          <MapAnalysePanel
            state={analyseState}
            onClose={handleCloseAnalyse}
            timeSlot={timeSlot}
            focusedNoisyPoiId={focusedNoisyPoiId}
            onNoisyPoiHover={setHoveredNoisyPoiId}
            onNoisyPoiFocus={handleNoisyPoiFocus}
          />
        </div>
      </div>

      <MapLayerHelpSheet
        open={helpOpen}
        onOpenChange={setHelpOpen}
        timeSlot={timeSlot}
        audioEnabled={audioEnabled}
        audioSampleMode={audioSampleMode}
      />

      {isMobile ? (
        <MapAnalyseSheet
          open={analyseOpen}
          state={analyseState}
          onClose={handleCloseAnalyse}
          timeSlot={timeSlot}
          searchBarProps={{
            ...searchBarProps,
            onMapCenterHintChange: setMapCenterHintVisible,
          }}
          searchBarRef={mobileDockedSearchRef}
          focusedNoisyPoiId={focusedNoisyPoiId}
          onNoisyPoiHover={setHoveredNoisyPoiId}
          onNoisyPoiFocus={handleNoisyPoiFocus}
        />
      ) : null}
    </div>
  )
}
