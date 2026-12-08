"use client"

import type { ReactNode } from "react"
import { Hand, Volume2, VolumeX } from "lucide-react"

import { MapLayerHelpDemos } from "@/components/map/map-layer-help-demos"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import "@/components/map/map-controls.css"
import type { NoiseTimeSlot } from "@/lib/map/noise-time"

type MapLayerHelpSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  timeSlot: NoiseTimeSlot
  audioEnabled: boolean
  audioSampleMode: "cursor" | "center"
}

const HelpSection = ({
  title,
  caption,
  children,
}: {
  title: string
  caption: ReactNode
  children?: ReactNode
}) => (
  <section className="space-y-2">
    <div className="space-y-0.5">
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <p className="text-sm text-pretty text-muted-foreground">{caption}</p>
    </div>
    {children}
  </section>
)

/** Icon + one line; for actions that need no demo. */
const HelpRow = ({
  icon,
  title,
  caption,
}: {
  icon: ReactNode
  title: string
  caption: ReactNode
}) => (
  <section className="flex gap-3">
    <span
      aria-hidden
      className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground"
    >
      {icon}
    </span>
    <div className="min-w-0 space-y-0.5">
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <p className="text-sm text-pretty text-muted-foreground">{caption}</p>
    </div>
  </section>
)

export const MapLayerHelpSheet = ({
  open,
  onOpenChange,
  audioEnabled,
  audioSampleMode,
}: MapLayerHelpSheetProps) => {
  const listenCaption =
    audioSampleMode === "center"
      ? "You hear the mix under the crosshair in the middle of the map. Pan to listen somewhere else."
      : "You hear the mix under the cursor. Move it to listen somewhere else."

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="text-left">
          <DrawerTitle>How the map works</DrawerTitle>
          <DrawerDescription>
            See how loud a place is, hear it, then look closer.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-6 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <HelpRow
            icon={<Hand className="size-4" />}
            title="Check a place"
            caption="Search an address, or press and hold anywhere on the map."
          />

          <HelpRow
            icon={
              audioEnabled ? (
                <Volume2 className="size-4" />
              ) : (
                <VolumeX className="size-4" />
              )
            }
            title={audioEnabled ? "Sound is on" : "Sound is off"}
            caption={
              audioEnabled
                ? `${listenCaption} The speaker button mutes it.`
                : "Tap the speaker button to hear the map."
            }
          />

          <HelpSection
            title="Time"
            caption="Day shows the map in daylight; at night, loud places glow. Weekends get a warm edge."
          >
            <MapLayerHelpDemos.Time />
          </HelpSection>

          <HelpSection
            title="Noise layers"
            caption="Road, rail, aircraft and nightlife. Tap a button to show or hide it."
          >
            <MapLayerHelpDemos.Layers />
          </HelpSection>

          <HelpSection
            title="Visual layers"
            caption="Tube lines and parks, to help you find your way."
          >
            <MapLayerHelpDemos.Visual />
          </HelpSection>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
