import { useCallback, useRef, useState } from "react"
import { DEFAULT_SLAB_SPACING_SCALE } from "@/ui/utils/slab-spacing"


export function useSlabSpacingController() {
  const [slabSpacingScale, setSlabSpacingScale] = useState<number>(DEFAULT_SLAB_SPACING_SCALE)
  const pendingSlabSpacingScaleRef = useRef<number>(DEFAULT_SLAB_SPACING_SCALE)
  const slabSpacingRafIdRef = useRef<number | null>(null)
  const slabSpacingIntroRafIdRef = useRef<number | null>(null)

  const setSlabSpacingScaleImmediate = useCallback((value: number) => {
    if (slabSpacingRafIdRef.current !== null) {
      cancelAnimationFrame(slabSpacingRafIdRef.current)
      slabSpacingRafIdRef.current = null
    }
    pendingSlabSpacingScaleRef.current = value
    setSlabSpacingScale(value)
  }, [])

  const cancelSlabSpacingIntro = useCallback(() => {
    if (slabSpacingIntroRafIdRef.current === null) return
    cancelAnimationFrame(slabSpacingIntroRafIdRef.current)
    slabSpacingIntroRafIdRef.current = null
  }, [])

  const animateSlabSpacingTo = useCallback(
    (to: number, durationMs: number) => {
      cancelSlabSpacingIntro()

      const from = pendingSlabSpacingScaleRef.current
      const startedAt = performance.now()
      const easeInOut = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

      const tick = (now: number) => {
        const t = Math.min(1, (now - startedAt) / durationMs)
        const e = easeInOut(t)
        setSlabSpacingScaleImmediate(from + (to - from) * e)

        if (t < 1) {
          slabSpacingIntroRafIdRef.current = requestAnimationFrame(tick)
        } else {
          slabSpacingIntroRafIdRef.current = null
        }
      }

      slabSpacingIntroRafIdRef.current = requestAnimationFrame(tick)
    },
    [cancelSlabSpacingIntro, setSlabSpacingScaleImmediate]
  )

  const handleSlabSpacingChange = useCallback(
    (value: number) => {
      // User took control; stop any scripted intro animation.
      cancelSlabSpacingIntro()

      pendingSlabSpacingScaleRef.current = value
      if (slabSpacingRafIdRef.current !== null) return

      slabSpacingRafIdRef.current = requestAnimationFrame(() => {
        slabSpacingRafIdRef.current = null
        setSlabSpacingScale(pendingSlabSpacingScaleRef.current)
      })
    },
    [cancelSlabSpacingIntro]
  )

  // Cleanup on unmount
  const cleanup = useCallback(() => {
    if (slabSpacingRafIdRef.current !== null) {
      cancelAnimationFrame(slabSpacingRafIdRef.current)
      slabSpacingRafIdRef.current = null
    }
    cancelSlabSpacingIntro()
  }, [cancelSlabSpacingIntro])

  return {
    slabSpacingScale,
    setSlabSpacingScaleImmediate,
    animateSlabSpacingTo,
    handleSlabSpacingChange,
    cancelSlabSpacingIntro,
    cleanup
  }
}
