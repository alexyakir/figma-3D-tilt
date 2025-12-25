import { useCallback, useRef, useState } from "react"

// Scene build progress bar constants
const getCSSNumber = (prop: string, fallback: number) =>
  Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(prop).trim()) || fallback

const SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES = getCSSNumber(
  "--figma-3d-tilt-scene-build-progress-bar-percent-max-before-real-updates",
  20
)
const SCENE_BUILD_PROGRESS_BAR_AUTOFILL_START_PERCENT = getCSSNumber(
  "--figma-3d-tilt-scene-build-progress-bar-autofill-start-percent",
  4
)
const SCENE_BUILD_MIN_VISIBLE_MS = getCSSNumber("--figma-3d-tilt-scene-build-min-visible-ms", 450)
const SCENE_BUILD_FINISH_HOLD_MS = getCSSNumber("--figma-3d-tilt-scene-build-finish-hold-ms", 200)

export function useSceneBuildProgress() {
  const [sceneBuildProgressBarPercent, setSceneBuildProgressBarPercent] = useState<number>(0)
  const [isSceneBuildProgressBarFinishing, setIsSceneBuildProgressBarFinishing] = useState(false)

  const progressTrickleRafIdRef = useRef<number | null>(null)
  const hasStartedRealSceneBuildRef = useRef<boolean>(false)
  const sceneBuildFlowTimeoutIdRef = useRef<number | null>(null)
  const sceneBuildFlowStartedAtMsRef = useRef<number | null>(null)

  const stopSceneBuildProgressBarPercentAutofill = useCallback(() => {
    if (progressTrickleRafIdRef.current !== null) {
      cancelAnimationFrame(progressTrickleRafIdRef.current)
      progressTrickleRafIdRef.current = null
    }
  }, [])

  const clearSceneBuildFlowTimeout = useCallback(() => {
    if (sceneBuildFlowTimeoutIdRef.current !== null) {
      window.clearTimeout(sceneBuildFlowTimeoutIdRef.current)
      sceneBuildFlowTimeoutIdRef.current = null
    }
  }, [])

  const startSceneBuildProgressBarPercentAutofillUntilRealUpdates = useCallback(() => {
    stopSceneBuildProgressBarPercentAutofill()
    hasStartedRealSceneBuildRef.current = false

    // Reset state for new build
    setSceneBuildProgressBarPercent(SCENE_BUILD_PROGRESS_BAR_AUTOFILL_START_PERCENT)
    setIsSceneBuildProgressBarFinishing(false)
    sceneBuildFlowStartedAtMsRef.current = performance.now()

    const step = () => {
      // Stop trickling once real scene build progress takes over
      if (hasStartedRealSceneBuildRef.current) {
        progressTrickleRafIdRef.current = null
        return
      }

      setSceneBuildProgressBarPercent((prev) => {
        if (prev >= SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES) {
          return prev
        }
        const percentRemainingUntilRealUpdates = SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES - prev
        const nextIncrementPercent = Math.max(0.15, percentRemainingUntilRealUpdates * 0.03)
        return Math.min(
          SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES,
          prev + nextIncrementPercent
        )
      })

      progressTrickleRafIdRef.current = requestAnimationFrame(step)
    }

    progressTrickleRafIdRef.current = requestAnimationFrame(step)
  }, [stopSceneBuildProgressBarPercentAutofill])

  const handleSceneBuildProgressBarPercent = useCallback((percent: number) => {
    hasStartedRealSceneBuildRef.current = true
    stopSceneBuildProgressBarPercentAutofill()

    // Map real build progress into [SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES..100]
    const mapped =
      SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES +
      Math.max(0, Math.min(100, percent)) *
      ((100 - SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES) / 100)

    setSceneBuildProgressBarPercent((prev) => Math.max(prev, Math.min(100, mapped)))
  }, [stopSceneBuildProgressBarPercentAutofill])

  const handleSceneReady = useCallback((onComplete: () => void) => {
    // Ensure the bar reaches 100% and paints before revealing the scene.
    stopSceneBuildProgressBarPercentAutofill()
    clearSceneBuildFlowTimeout()
    setIsSceneBuildProgressBarFinishing(true)
    setSceneBuildProgressBarPercent(100)

    const now = performance.now()
    const startedAt = sceneBuildFlowStartedAtMsRef.current ?? now
    const remainingToMin = Math.max(0, SCENE_BUILD_MIN_VISIBLE_MS - (now - startedAt))
    const totalDelayMs = remainingToMin + SCENE_BUILD_FINISH_HOLD_MS

    sceneBuildFlowTimeoutIdRef.current = window.setTimeout(() => {
      // One extra paint to make 100% feel "landed" before the scene appears.
      requestAnimationFrame(() => {
        setSceneBuildProgressBarPercent(0)
        setIsSceneBuildProgressBarFinishing(false)
        onComplete()
      })
      sceneBuildFlowTimeoutIdRef.current = null
    }, totalDelayMs)
  }, [clearSceneBuildFlowTimeout, stopSceneBuildProgressBarPercentAutofill])

  const resetProgress = useCallback(() => {
    setSceneBuildProgressBarPercent(0)
    setIsSceneBuildProgressBarFinishing(false)
    stopSceneBuildProgressBarPercentAutofill()
    clearSceneBuildFlowTimeout()
  }, [clearSceneBuildFlowTimeout, stopSceneBuildProgressBarPercentAutofill])

  const cleanup = useCallback(() => {
    stopSceneBuildProgressBarPercentAutofill()
    clearSceneBuildFlowTimeout()
  }, [clearSceneBuildFlowTimeout, stopSceneBuildProgressBarPercentAutofill])

  return {
    sceneBuildProgressBarPercent,
    isSceneBuildProgressBarFinishing,
    startSceneBuildProgressBarPercentAutofillUntilRealUpdates,
    handleSceneBuildProgressBarPercent,
    handleSceneReady,
    resetProgress,
    cleanup
  }
}
