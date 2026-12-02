"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"

const END_SLOP_PX = 2
/** One click moves a page, less a sliver so the last card stays in view. */
const PAGE_FRACTION = 0.9

type ScrollStripProps = {
  children: ReactNode
  /** Classes for the scrolling row (flex, gap, padding, snap). */
  className?: string
  /** Classes for the wrapper, e.g. negative margins that match the row's. */
  wrapperClassName?: string
  scrollerRef?: Ref<HTMLDivElement>
}

const ArrowButton = ({
  side,
  visible,
  onClick,
}: {
  side: "left" | "right"
  visible: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    tabIndex={visible ? 0 : -1}
    aria-hidden={!visible}
    aria-label={side === "left" ? "Scroll left" : "Scroll right"}
    onClick={onClick}
    className={cn(
      "absolute top-1/2 z-10 flex size-8 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border border-border/60 bg-background/85 text-foreground shadow-sm backdrop-blur-md transition-opacity duration-150 before:absolute before:-inset-1.5 before:content-[''] hover:bg-background motion-reduce:transition-none",
      side === "left" ? "left-1" : "right-1",
      visible ? "opacity-100" : "pointer-events-none opacity-0"
    )}
  >
    {side === "left" ? (
      <ChevronLeft className="size-4" aria-hidden />
    ) : (
      <ChevronRight className="size-4" aria-hidden />
    )}
  </button>
)

/**
 * A horizontally scrolling row with small round arrow buttons at its edges.
 * An arrow shows only when more content lies that way, so there is always a
 * way to scroll without a trackpad or a wheel. A click moves one page.
 */
export const ScrollStrip = ({
  children,
  className,
  wrapperClassName,
  scrollerRef,
}: ScrollStripProps) => {
  const innerRef = useRef<HTMLDivElement | null>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node
      if (typeof scrollerRef === "function") scrollerRef(node)
      else if (scrollerRef) {
        ;(scrollerRef as { current: HTMLDivElement | null }).current = node
      }
    },
    [scrollerRef]
  )

  const measure = useCallback(() => {
    const el = innerRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > END_SLOP_PX)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - END_SLOP_PX)
  }, [])

  useEffect(() => {
    const el = innerRef.current
    if (!el) return
    measure()
    el.addEventListener("scroll", measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)
    return () => {
      el.removeEventListener("scroll", measure)
      observer.disconnect()
    }
  }, [measure, children])

  const page = (direction: -1 | 1) => {
    const el = innerRef.current
    if (!el) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollBy({
      left: direction * el.clientWidth * PAGE_FRACTION,
      behavior: reduced ? "auto" : "smooth",
    })
  }

  return (
    <div className={cn("relative", wrapperClassName)}>
      <div ref={setRefs} className={className}>
        {children}
      </div>
      <ArrowButton side="left" visible={canLeft} onClick={() => page(-1)} />
      <ArrowButton side="right" visible={canRight} onClick={() => page(1)} />
    </div>
  )
}
