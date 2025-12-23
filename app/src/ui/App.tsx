import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react"
import { TiltViewer } from "./components/TiltViewer"
import { ActionBar, type PluginViewState } from "./components/ActionBar"
import { ThemeToggle } from "./components/ThemeToggle"
import { getFigmaLayerIcons } from "./utils/figma-layer-icon"
import type { PluginNotification, PluginRequest } from "../shared/messages"
import type { FigmaLayer, FigmaLayerIconInfo } from "../shared/types/figma-layer"
import "./app.scss"
import { DEFAULT_SLAB_SPACING_SCALE, SLAB_SPACING_SLIDER, sliderToScale } from "./constants/slab-spacing"

// Dark mode detection using system preference
const darkModeQuery = "(prefers-color-scheme: dark)"
const subscribeToDarkMode = (callback: () => void) => {
  const mql = window.matchMedia(darkModeQuery)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}
const getSystemPrefersDark = () => window.matchMedia(darkModeQuery).matches
const useSystemPrefersDark = () => useSyncExternalStore(subscribeToDarkMode, getSystemPrefersDark, () => false)

// Scene build progress bar constants (read from CSS variables defined in action-bar.scss)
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

function App({ className }: { className?: string }) {
  const prefersDark = useSystemPrefersDark()

  useEffect(() => {
    document.documentElement.classList.toggle("dark", prefersDark)
    return () => {
      document.documentElement.classList.remove("dark")
    }
  }, [prefersDark])

  // State machine
  const [pluginViewState, setPluginViewState] = useState<PluginViewState>("idle")

  // Figma selection info (lightweight, updates on every selection change)
  const [figmaSelectionInfo, setFigmaSelectionInfo] = useState<{
    count: number
    rootId: string | null
    rootName: string | null
    rootIconInfo: FigmaLayerIconInfo | null
  }>({ count: 0, rootId: null, rootName: null, rootIconInfo: null })

  // Visualized root (set when layer tree is received)
  const [visualizedRoot, setVisualizedRoot] = useState<{
    id: string
    name: string
  } | null>(null)

  // Layer data for TiltViewer
  const [figmaLayers, setFigmaLayers] = useState<FigmaLayer[]>([])
  const [skinImageUrl, setSkinImageUrl] = useState<string | null>(null)
  const [slabSpacingScale, setSlabSpacingScale] = useState<number>(
    DEFAULT_SLAB_SPACING_SCALE
  )
  const [sceneBuildProgressBarPercent, setSceneBuildProgressBarPercent] = useState<number>(0)
  const [isSceneBuildProgressBarFinishing, setIsSceneBuildProgressBarFinishing] = useState(false)
  const [focusedFigmaLayerId, setFocusedFigmaLayerId] = useState<string | null>(null)
  const [tiltIntroNonce, setTiltIntroNonce] = useState(0)
  const [autoRotateEnabled, setAutoRotateEnabled] = useState(false)
  const [, setShatteredFigmaLayerIds] = useState<Set<string>>(() => new Set())
  const [shatterTrigger, setShatterTrigger] = useState<{ figmaLayerId: string; nonce: number } | null>(null)

  // Refs
  const skinImageObjectUrlRef = useRef<string | null>(null)
  const figmaLayersRef = useRef<FigmaLayer[]>([])
  const focusedFigmaLayerIdRef = useRef<string | null>(null)
  const lastRenderStateSentRef = useRef<boolean | null>(null)
  const slabSpacingRafIdRef = useRef<number | null>(null)
  const pendingSlabSpacingScaleRef = useRef<number>(DEFAULT_SLAB_SPACING_SCALE)
  const slabSpacingIntroRafIdRef = useRef<number | null>(null)
  const introStartTimeoutIdRef = useRef<number | null>(null)
  const progressTrickleRafIdRef = useRef<number | null>(null)
  const hasStartedRealSceneBuildRef = useRef<boolean>(false)
  const sceneBuildFlowTimeoutIdRef = useRef<number | null>(null)
  const sceneBuildFlowStartedAtMsRef = useRef<number | null>(null)
  const autoRotateStartTimeoutIdRef = useRef<number | null>(null)
  const shatterNonceRef = useRef(0)
  const applyFocusBehaviorRef = useRef<(layerId: string) => void>(() => {})

  const postToPlugin = useCallback((pluginMessage: PluginRequest) => {
    if (typeof parent === "undefined" || parent === window) {
      return
    }
    parent.postMessage({ pluginMessage }, "*")
  }, [])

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

  const clearIntroStartTimeout = useCallback(() => {
    if (introStartTimeoutIdRef.current === null) return
    window.clearTimeout(introStartTimeoutIdRef.current)
    introStartTimeoutIdRef.current = null
  }, [])

  const clearAutoRotateStartTimeout = useCallback(() => {
    if (autoRotateStartTimeoutIdRef.current === null) return
    window.clearTimeout(autoRotateStartTimeoutIdRef.current)
    autoRotateStartTimeoutIdRef.current = null
  }, [])

  const stopAutoRotate = useCallback(() => {
    clearAutoRotateStartTimeout()
    setAutoRotateEnabled(false)
  }, [clearAutoRotateStartTimeout])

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

  const handleSlabSpacingChange = useCallback((value: number) => {
    // User took control; stop any scripted intro animation.
    clearIntroStartTimeout()
    cancelSlabSpacingIntro()
    stopAutoRotate()

    pendingSlabSpacingScaleRef.current = value
    if (slabSpacingRafIdRef.current !== null) return

    slabSpacingRafIdRef.current = requestAnimationFrame(() => {
      slabSpacingRafIdRef.current = null
      setSlabSpacingScale(pendingSlabSpacingScaleRef.current)
    })
  }, [cancelSlabSpacingIntro, clearIntroStartTimeout, stopAutoRotate])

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

  const startSceneBuildProgressBarPercentAutofillUntilRealUpdates = useCallback((options: {
    initialSceneBuildProgressBarPercent: number
    maxSceneBuildProgressBarPercentBeforeRealUpdates: number
  }) => {
    stopSceneBuildProgressBarPercentAutofill()
    hasStartedRealSceneBuildRef.current = false

    setSceneBuildProgressBarPercent(options.initialSceneBuildProgressBarPercent)

    const step = () => {
      // Stop trickling once real scene build progress takes over
      if (hasStartedRealSceneBuildRef.current) {
        progressTrickleRafIdRef.current = null
        return
      }

      setSceneBuildProgressBarPercent((prev) => {
        if (prev >= options.maxSceneBuildProgressBarPercentBeforeRealUpdates) {
          return prev
        }
        const percentRemainingUntilRealUpdates = options.maxSceneBuildProgressBarPercentBeforeRealUpdates - prev
        const nextIncrementPercent = Math.max(0.15, percentRemainingUntilRealUpdates * 0.03)
        return Math.min(
          options.maxSceneBuildProgressBarPercentBeforeRealUpdates,
          prev + nextIncrementPercent
        )
      })

      progressTrickleRafIdRef.current = requestAnimationFrame(step)
    }

    progressTrickleRafIdRef.current = requestAnimationFrame(step)
  }, [stopSceneBuildProgressBarPercentAutofill])

  // Send ui-ready on mount
  useEffect(() => {
    postToPlugin({ type: "ui-ready" })
  }, [postToPlugin])

  // Message handler
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = (event.data as { pluginMessage?: PluginNotification }).pluginMessage
      if (!msg) return

      // Handle skin image (front-face texture showing rendered appearance)
      if (msg.type === "skin-image") {
        const payload = msg.payload ?? {}

        if (skinImageObjectUrlRef.current) {
          URL.revokeObjectURL(skinImageObjectUrlRef.current)
          skinImageObjectUrlRef.current = null
        }

        if (payload.bytes) {
          const blob = new Blob([new Uint8Array(payload.bytes)], { type: "image/png" })
          const objectUrl = URL.createObjectURL(blob)
          skinImageObjectUrlRef.current = objectUrl
          setSkinImageUrl(objectUrl)
        } else if (payload.url) {
          setSkinImageUrl(payload.url)
        } else {
          setSkinImageUrl(null)
        }
        return
      }

      // Handle lightweight selection notification
      if (msg.type === "figma-selection-changed") {
        const { count, rootId, rootName, rootIconInfo } = msg.payload

        setFigmaSelectionInfo({ count, rootId, rootName, rootIconInfo })

        if (count === 0) {
          // No selection -> idle
          setPluginViewState("idle")
          stopAutoRotate()
          setVisualizedRoot(null)
          setFigmaLayers([])
          figmaLayersRef.current = []
          setFocusedFigmaLayerId(null)
          setShatteredFigmaLayerIds(new Set())
          setShatterTrigger(null)
          return
        }

        // If visualizing and selection is within current structure, treat as same
        // user intent as a slab click (focus behavior without triggering platform
        // selection update to avoid feedback loops)
        if (pluginViewState === "visualizing" && visualizedRoot && rootId) {
          const layerIds = new Set(figmaLayersRef.current.map((l) => l.id))
          if (layerIds.has(rootId) && rootId !== focusedFigmaLayerIdRef.current) {
            applyFocusBehaviorRef.current(rootId)
            return
          }
        }

        // If not visualizing, transition to ready
        if (pluginViewState !== "visualizing") {
          setPluginViewState("ready")
        }
        return
      }

      // Handle layer tree notification (heavy, after compute)
      if (msg.type === "figma-layer-tree") {
        const { figmaLayers: receivedFigmaLayers, visualizedRootId, visualizedRootName } = msg.payload

        figmaLayersRef.current = receivedFigmaLayers
        setFigmaLayers(receivedFigmaLayers)
        setVisualizedRoot({ id: visualizedRootId, name: visualizedRootName })
        setFocusedFigmaLayerId(null)
        setShatteredFigmaLayerIds(new Set())
        setShatterTrigger(null)
        stopAutoRotate()
        setSlabSpacingScaleImmediate(DEFAULT_SLAB_SPACING_SCALE)
        setPluginViewState("loading")
        return
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [pluginViewState, setSlabSpacingScaleImmediate, stopAutoRotate, visualizedRoot])

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (skinImageObjectUrlRef.current) {
        URL.revokeObjectURL(skinImageObjectUrlRef.current)
        skinImageObjectUrlRef.current = null
      }
      if (slabSpacingRafIdRef.current !== null) {
        cancelAnimationFrame(slabSpacingRafIdRef.current)
        slabSpacingRafIdRef.current = null
      }
      clearAutoRotateStartTimeout()
      stopSceneBuildProgressBarPercentAutofill()
      clearSceneBuildFlowTimeout()
    }
  }, [
    clearAutoRotateStartTimeout,
    clearSceneBuildFlowTimeout,
    stopSceneBuildProgressBarPercentAutofill,
  ])

  // Any intentional interaction should stop auto-rotate and return control to the user.
  useEffect(() => {
    if (!autoRotateEnabled) return

    const onUserIntent = () => stopAutoRotate()
    const wheelOpts = { capture: true, passive: true } as const
    const touchOpts = { capture: true, passive: true } as const

    window.addEventListener("pointerdown", onUserIntent, true)
    window.addEventListener("keydown", onUserIntent, true)
    window.addEventListener("wheel", onUserIntent, wheelOpts)
    window.addEventListener("touchstart", onUserIntent, touchOpts)

    return () => {
      window.removeEventListener("pointerdown", onUserIntent, true)
      window.removeEventListener("keydown", onUserIntent, true)
      window.removeEventListener("wheel", onUserIntent, wheelOpts)
      window.removeEventListener("touchstart", onUserIntent, touchOpts)
    }
  }, [autoRotateEnabled, stopAutoRotate])

  // Sync render state to platform
  const shouldRender3D =
    pluginViewState === "visualizing" ||
    (pluginViewState === "loading" && figmaLayers.length > 0)
  const isRendering3D = pluginViewState === "visualizing"
  useEffect(() => {
    if (lastRenderStateSentRef.current === isRendering3D) return

    lastRenderStateSentRef.current = isRendering3D
    postToPlugin({
      type: "tilt-viewer-state",
      payload: { isRendering3D },
    })
  }, [isRendering3D, postToPlugin])

  // Handlers
  const handleVisualize = useCallback(() => {
    clearIntroStartTimeout()
    cancelSlabSpacingIntro()
    stopAutoRotate()
    // Immediately show progress movement while waiting for platform compute + UI build.
    clearSceneBuildFlowTimeout()
    sceneBuildFlowStartedAtMsRef.current = performance.now()
    setIsSceneBuildProgressBarFinishing(false)

    startSceneBuildProgressBarPercentAutofillUntilRealUpdates({
      initialSceneBuildProgressBarPercent: SCENE_BUILD_PROGRESS_BAR_AUTOFILL_START_PERCENT,
      maxSceneBuildProgressBarPercentBeforeRealUpdates: SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES,
    })
    setPluginViewState("loading")
    postToPlugin({ type: "compute-layers" })
  }, [
    cancelSlabSpacingIntro,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    postToPlugin,
    startSceneBuildProgressBarPercentAutofillUntilRealUpdates,
    stopAutoRotate,
  ])

  const handleClear = useCallback(() => {
    clearIntroStartTimeout()
    cancelSlabSpacingIntro()
    stopAutoRotate()
    postToPlugin({ type: "clear-scene" })
    setVisualizedRoot(null)
    setFigmaLayers([])
    figmaLayersRef.current = []
    setFocusedFigmaLayerId(null)
    setShatteredFigmaLayerIds(new Set())
    setShatterTrigger(null)
    setSceneBuildProgressBarPercent(0)
    setIsSceneBuildProgressBarFinishing(false)
    stopSceneBuildProgressBarPercentAutofill()
    clearSceneBuildFlowTimeout()
    setPluginViewState(figmaSelectionInfo.count > 0 ? "ready" : "idle")
  }, [
    cancelSlabSpacingIntro,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    figmaSelectionInfo.count,
    postToPlugin,
    stopSceneBuildProgressBarPercentAutofill,
    stopAutoRotate,
  ])

  /**
   * Shared focus behavior for both slab clicks and in-structure Figma selection.
   * Ensures consistent UX regardless of input source.
   */
  const applyFocusBehavior = useCallback(
    (figmaLayerId: string) => {
      stopAutoRotate()
      setFocusedFigmaLayerId(figmaLayerId)

      // Animate slider to max when focusing a layer
      const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
      animateSlabSpacingTo(maxScale, 600)
    },
    [animateSlabSpacingTo, stopAutoRotate]
  )

  // Keep refs in sync for stable access in message handler
  applyFocusBehaviorRef.current = applyFocusBehavior
  focusedFigmaLayerIdRef.current = focusedFigmaLayerId

  /**
   * Slab click handler: applies focus behavior AND syncs selection to Figma.
   */
  const handleFigmaLayerSelect = useCallback(
    (figmaLayerId: string | null) => {
      if (!isRendering3D || !figmaLayerId || figmaLayerId === focusedFigmaLayerId) return

      applyFocusBehavior(figmaLayerId)

      // Sync selection to Figma canvas (slab clicks are user intent from plugin)
      postToPlugin({
        type: "select-layer",
        payload: { layerId: figmaLayerId },
      })
    },
    [applyFocusBehavior, focusedFigmaLayerId, isRendering3D, postToPlugin]
  )

  const handleShatter = useCallback((figmaLayerId: string) => {
    shatterNonceRef.current += 1
    setShatterTrigger({ figmaLayerId, nonce: shatterNonceRef.current })
    setFocusedFigmaLayerId(null)
  }, [])

  const handleShatterComplete = useCallback((figmaLayerId: string) => {
    setShatteredFigmaLayerIds((prev) => {
      const next = new Set(prev)
      next.add(figmaLayerId)
      return next
    })
    setShatterTrigger(null)
  }, [])

  const handleSceneReady = useCallback(() => {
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
      // One extra paint to make 100% feel \"landed\" before the scene appears.
      requestAnimationFrame(() => {
        setPluginViewState((prev) => (prev === "loading" ? "visualizing" : prev))
        setSceneBuildProgressBarPercent(0)
        setIsSceneBuildProgressBarFinishing(false)

        // Cinematic intro: anchor points (hold collapsed framing, then expand to 50%).
        const INTRO_HOLD_MS = 650
        const INTRO_EXPAND_MS = 1400

        // Slider midpoint (50%) = touching topography
        const sliderMidpoint = (SLAB_SPACING_SLIDER.min + SLAB_SPACING_SLIDER.max) / 2
        const halfSpacing = sliderToScale(sliderMidpoint)
        setTiltIntroNonce((n) => n + 1)

        clearIntroStartTimeout()
        introStartTimeoutIdRef.current = window.setTimeout(() => {
          animateSlabSpacingTo(halfSpacing, INTRO_EXPAND_MS)
          introStartTimeoutIdRef.current = null

          // Auto-rotate should kick in only after the scripted intro slider animation reaches 50%.
          clearAutoRotateStartTimeout()
          autoRotateStartTimeoutIdRef.current = window.setTimeout(() => {
            setAutoRotateEnabled(true)
            autoRotateStartTimeoutIdRef.current = null
          }, INTRO_EXPAND_MS + 100)
        }, INTRO_HOLD_MS)
      })
      sceneBuildFlowTimeoutIdRef.current = null
    }, totalDelayMs)
  }, [
    animateSlabSpacingTo,
    clearAutoRotateStartTimeout,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    stopSceneBuildProgressBarPercentAutofill,
  ])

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

  // Derive display values

  // Check if current Figma selection is outside the visualized structure
  const isOutOfStructureSelection =
    pluginViewState === "visualizing" &&
    visualizedRoot !== null &&
    figmaSelectionInfo.rootId !== null &&
    figmaSelectionInfo.rootId !== visualizedRoot.id &&
    !figmaLayersRef.current.some((l) => l.id === figmaSelectionInfo.rootId)

  // currentIndicator: what's shown as the bar's identity
  // - Centered mode: current Figma selection
  // - Bottom mode (visualizing): visualized root (stable during focus changes)
  const currentIndicator = (() => {
    if (pluginViewState === "visualizing" && visualizedRoot) {
      const visualizedRootLayer = figmaLayersRef.current.find((l) => l.id === visualizedRoot.id)
      const icons = visualizedRootLayer ? getFigmaLayerIcons(visualizedRootLayer) : null
      return {
        name: visualizedRoot.name,
        iconUrl: icons?.base ?? null,
        absoluteOverlayUrl: icons?.absoluteOverlay ?? null,
      }
    }
    if (figmaSelectionInfo.rootId) {
      const figmaSelectionLayer = figmaLayersRef.current.find((l) => l.id === figmaSelectionInfo.rootId)
      const iconInfo = figmaSelectionLayer ?? figmaSelectionInfo.rootIconInfo
      const icons = iconInfo ? getFigmaLayerIcons(iconInfo) : null
      return {
        name: figmaSelectionInfo.rootName,
        iconUrl: icons?.base ?? null,
        absoluteOverlayUrl: icons?.absoluteOverlay ?? null,
      }
    }
    return null
  })()

  // visualizeTargetName: when visualizing with out-of-structure selection,
  // this is the name shown in the Visualize button
  const visualizeTargetName = isOutOfStructureSelection
    ? (figmaSelectionInfo.rootName || "Selection")
    : null

  return (
    <div className={className ?? ""}>
      <ThemeToggle />
      <ActionBar
        pluginViewState={pluginViewState}
        currentIndicator={currentIndicator}
        visualizeTargetName={visualizeTargetName}
        focusedFigmaLayerId={focusedFigmaLayerId}
        slabSpacingScale={slabSpacingScale}
        sceneBuildProgressBarPercent={sceneBuildProgressBarPercent}
        isSceneBuildProgressBarFinishing={isSceneBuildProgressBarFinishing}
        onVisualize={handleVisualize}
        onClear={handleClear}
        onShatter={handleShatter}
        onSlabSpacingChange={handleSlabSpacingChange}
      />

      {shouldRender3D && (
        <div className={pluginViewState === "loading" ? "pointer-events-none opacity-0" : ""}>
          <TiltViewer
            figmaLayers={figmaLayers}
            selectedRootIds={visualizedRoot ? [visualizedRoot.id] : []}
            skinImageUrl={skinImageUrl}
            slabSpacingScale={slabSpacingScale}
            focusedFigmaLayerId={focusedFigmaLayerId}
            onFigmaLayerSelect={handleFigmaLayerSelect}
            onSceneReady={handleSceneReady}
            onSceneBuildProgressBarPercent={handleSceneBuildProgressBarPercent}
            introNonce={tiltIntroNonce}
            autoRotateEnabled={autoRotateEnabled}
            shatterTrigger={shatterTrigger}
            onShatterComplete={handleShatterComplete}
          />
        </div>
      )}
    </div>
  )
}

export default App
