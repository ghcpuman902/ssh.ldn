"use client"

import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react"

import { cn } from "@/lib/utils"

const SCROLLING_MS = 650
const MIN_THUMB_PX = 24

type AnalysePanelScrollerProps = {
  children: ReactNode
  className?: string
  scrollRef?: Ref<HTMLDivElement | null>
}

const assignRef = (
  ref: Ref<HTMLDivElement | null> | undefined,
  node: HTMLDivElement | null
) => {
  if (!ref) return
  if (typeof ref === "function") {
    ref(node)
    return
  }
  ref.current = node
}

export const AnalysePanelScroller = ({
  children,
  className,
  scrollRef,
}: AnalysePanelScrollerProps) => {
  const innerRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const scrollingTimeoutRef = useRef<number>(0)
  const dragRef = useRef<{
    pointerId: number
    startY: number
    startScrollTop: number
  } | null>(null)

  const setInnerNode = useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node
      assignRef(scrollRef, node)
    },
    [scrollRef]
  )

  const updateThumb = useCallback(() => {
    const el = innerRef.current
    const thumb = thumbRef.current
    if (!el || !thumb) return

    const { scrollTop, scrollHeight, clientHeight } = el
    const canScroll = scrollHeight > clientHeight + 1
    thumb.hidden = !canScroll
    if (!canScroll) return

    const height = Math.max(
      MIN_THUMB_PX,
      (clientHeight / scrollHeight) * clientHeight
    )
    const maxTop = Math.max(0, clientHeight - height)
    const range = scrollHeight - clientHeight
    const top = range <= 0 ? 0 : (scrollTop / range) * maxTop
    thumb.style.height = `${height}px`
    thumb.style.transform = `translateY(${top}px)`
  }, [])

  const markScrolling = useCallback(() => {
    const shell = shellRef.current
    if (!shell) return
    shell.setAttribute("data-scrolling", "")
    window.clearTimeout(scrollingTimeoutRef.current)
    scrollingTimeoutRef.current = window.setTimeout(() => {
      shell.removeAttribute("data-scrolling")
    }, SCROLLING_MS)
  }, [])

  useEffect(() => {
    const el = innerRef.current
    if (!el) return

    updateThumb()
    const observer = new ResizeObserver(updateThumb)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)

    return () => {
      observer.disconnect()
      window.clearTimeout(scrollingTimeoutRef.current)
    }
  }, [updateThumb, children])

  const handleScroll = () => {
    updateThumb()
    markScrolling()
  }

  const handleThumbPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const el = innerRef.current
    const thumb = thumbRef.current
    if (!el || !thumb) return
    event.preventDefault()
    event.stopPropagation()
    thumb.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: el.scrollTop,
    }
  }

  const handleThumbPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = innerRef.current
    const drag = dragRef.current
    if (!el || !drag || drag.pointerId !== event.pointerId) return
    const { scrollHeight, clientHeight } = el
    const range = scrollHeight - clientHeight
    if (range <= 0) return
    const thumbHeight = Math.max(
      MIN_THUMB_PX,
      (clientHeight / scrollHeight) * clientHeight
    )
    const maxTop = Math.max(0, clientHeight - thumbHeight)
    if (maxTop <= 0) return
    const delta = event.clientY - drag.startY
    el.scrollTop = drag.startScrollTop + (delta / maxTop) * range
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return (
    <div ref={shellRef} className="analyse-panel-scroll-shell">
      <div
        ref={setInnerNode}
        tabIndex={0}
        aria-label="Analysis details"
        data-analyse-scroll
        onScroll={handleScroll}
        className={cn("analyse-panel-scroll", className)}
      >
        {children}
      </div>
      <div className="analyse-panel-scrollbar" aria-hidden="true">
        <div
          ref={thumbRef}
          className="analyse-panel-scrollbar-thumb"
          hidden
          onPointerDown={handleThumbPointerDown}
          onPointerMove={handleThumbPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
    </div>
  )
}
