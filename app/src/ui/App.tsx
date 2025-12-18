import { useState, useEffect, useRef, useCallback } from "react"
import { TiltViewer } from "./components/TiltViewer"
import { ActionBar, type PluginViewState } from "./components/ActionBar"
import { getFigmaLayerIcons } from "./utils/figma-layer-icon"
import type { PluginNotification, PluginRequest } from "../shared/messages"
import type { FigmaLayer, FigmaLayerIconInfo } from "../shared/types/figma-layer"
import "./app.scss"
import { DEFAULT_LAYER_SPACING_SCALE, LAYER_SPACING_SLIDER, sliderToScale } from "./constants/layer-spacing"

function App({ className }: { className?: string }) {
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
  const [projectorImageUrl, setProjectorImageUrl] = useState<string | null>(null)
  const [layerSpacingScale, setLayerSpacingScale] = useState<number>(
    DEFAULT_LAYER_SPACING_SCALE
  )
  const [sceneBuildProgressBarPercent, setSceneBuildProgressBarPercent] = useState<number>(0)
  const [isSceneBuildProgressBarFinishing, setIsSceneBuildProgressBarFinishing] = useState(false)
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  const [tiltIntroNonce, setTiltIntroNonce] = useState(0)
  const [autoRotateEnabled, setAutoRotateEnabled] = useState(false)
  const [, setShatteredFigmaLayerIds] = useState<Set<string>>(() => new Set())
  const [shatterTrigger, setShatterTrigger] = useState<{ figmaLayerId: string; nonce: number } | null>(null)

  // Refs
  const projectorImageObjectUrlRef = useRef<string | null>(null)
  const figmaLayersRef = useRef<FigmaLayer[]>([])
  const focusedLayerIdRef = useRef<string | null>(null)
  const lastRenderStateSentRef = useRef<boolean | null>(null)
  const layerSpacingRafIdRef = useRef<number | null>(null)
  const pendingLayerSpacingScaleRef = useRef<number>(DEFAULT_LAYER_SPACING_SCALE)
  const layerSpacingIntroRafIdRef = useRef<number | null>(null)
  const introStartTimeoutIdRef = useRef<number | null>(null)
  const progressTrickleRafIdRef = useRef<number | null>(null)
  const hasStartedRealSceneBuildRef = useRef<boolean>(false)
  const sceneBuildFlowTimeoutIdRef = useRef<number | null>(null)
  const sceneBuildFlowStartedAtMsRef = useRef<number | null>(null)
  const autoRotateStartTimeoutIdRef = useRef<number | null>(null)
  const shatterNonceRef = useRef(0)
  const applyFocusBehaviorRef = useRef<(layerId: string) => void>(() => {})

  const SCENE_BUILD_PROGRESS_BAR_PERCENT_MAX_BEFORE_REAL_UPDATES =
    Number.parseFloat(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--figma-3d-tilt-scene-build-progress-bar-percent-max-before-real-updates")
        .trim()
    ) || 20
  const SCENE_BUILD_PROGRESS_BAR_AUTOFILL_START_PERCENT =
    Number.parseFloat(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--figma-3d-tilt-scene-build-progress-bar-autofill-start-percent")
        .trim()
    ) || 2
  const SCENE_BUILD_MIN_VISIBLE_MS =
    Number.parseFloat(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--figma-3d-tilt-scene-build-min-visible-ms")
        .trim()
    ) || 450
  const SCENE_BUILD_FINISH_HOLD_MS =
    Number.parseFloat(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--figma-3d-tilt-scene-build-finish-hold-ms")
        .trim()
    ) || 200

  const postToPlugin = useCallback((pluginMessage: PluginRequest) => {
    if (typeof parent === "undefined" || parent === window) {
      return
    }
    parent.postMessage({ pluginMessage }, "*")
  }, [])

  const setLayerSpacingScaleImmediate = useCallback((value: number) => {
    if (layerSpacingRafIdRef.current !== null) {
      cancelAnimationFrame(layerSpacingRafIdRef.current)
      layerSpacingRafIdRef.current = null
    }
    pendingLayerSpacingScaleRef.current = value
    setLayerSpacingScale(value)
  }, [])

  const cancelLayerSpacingIntro = useCallback(() => {
    if (layerSpacingIntroRafIdRef.current === null) return
    cancelAnimationFrame(layerSpacingIntroRafIdRef.current)
    layerSpacingIntroRafIdRef.current = null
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

  const animateLayerSpacingTo = useCallback(
    (to: number, durationMs: number) => {
      cancelLayerSpacingIntro()

      const from = pendingLayerSpacingScaleRef.current
      const startedAt = performance.now()
      const easeInOut = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

      const tick = (now: number) => {
        const t = Math.min(1, (now - startedAt) / durationMs)
        const e = easeInOut(t)
        setLayerSpacingScaleImmediate(from + (to - from) * e)

        if (t < 1) {
          layerSpacingIntroRafIdRef.current = requestAnimationFrame(tick)
        } else {
          layerSpacingIntroRafIdRef.current = null
        }
      }

      layerSpacingIntroRafIdRef.current = requestAnimationFrame(tick)
    },
    [cancelLayerSpacingIntro, setLayerSpacingScaleImmediate]
  )

  const handleLayerSpacingChange = useCallback((value: number) => {
    // User took control; stop any scripted intro animation.
    clearIntroStartTimeout()
    cancelLayerSpacingIntro()
    stopAutoRotate()

    pendingLayerSpacingScaleRef.current = value
    if (layerSpacingRafIdRef.current !== null) return

    layerSpacingRafIdRef.current = requestAnimationFrame(() => {
      layerSpacingRafIdRef.current = null
      setLayerSpacingScale(pendingLayerSpacingScaleRef.current)
    })
  }, [cancelLayerSpacingIntro, clearIntroStartTimeout, stopAutoRotate])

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

      // Handle projector image
      if (msg.type === "projector-image") {
        const payload = msg.payload ?? {}

        if (projectorImageObjectUrlRef.current) {
          URL.revokeObjectURL(projectorImageObjectUrlRef.current)
          projectorImageObjectUrlRef.current = null
        }

        if (payload.bytes) {
          const blob = new Blob([new Uint8Array(payload.bytes)], { type: "image/png" })
          const objectUrl = URL.createObjectURL(blob)
          projectorImageObjectUrlRef.current = objectUrl
          setProjectorImageUrl(objectUrl)
        } else if (payload.url) {
          setProjectorImageUrl(payload.url)
        } else {
          setProjectorImageUrl(null)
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
          setFocusedLayerId(null)
          setShatteredFigmaLayerIds(new Set())
          setShatterTrigger(null)
          return
        }

        // If visualizing and selection is within current structure, treat as same
        // user intent as a slab click (focus behavior without triggering platform
        // selection update to avoid feedback loops)
        if (pluginViewState === "visualizing" && visualizedRoot && rootId) {
          const layerIds = new Set(figmaLayersRef.current.map((l) => l.id))
          if (layerIds.has(rootId) && rootId !== focusedLayerIdRef.current) {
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
        const { figmaLayers: layers, visualizedRootId, visualizedRootName } = msg.payload

        figmaLayersRef.current = layers
        setFigmaLayers(layers)
        setVisualizedRoot({ id: visualizedRootId, name: visualizedRootName })
        setFocusedLayerId(null)
        setShatteredFigmaLayerIds(new Set())
        setShatterTrigger(null)
        stopAutoRotate()
        setLayerSpacingScaleImmediate(DEFAULT_LAYER_SPACING_SCALE)
        setPluginViewState("loading")
        return
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [pluginViewState, setLayerSpacingScaleImmediate, stopAutoRotate, visualizedRoot])

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (projectorImageObjectUrlRef.current) {
        URL.revokeObjectURL(projectorImageObjectUrlRef.current)
        projectorImageObjectUrlRef.current = null
      }
      if (layerSpacingRafIdRef.current !== null) {
        cancelAnimationFrame(layerSpacingRafIdRef.current)
        layerSpacingRafIdRef.current = null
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
    cancelLayerSpacingIntro()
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
    cancelLayerSpacingIntro,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    postToPlugin,
    startSceneBuildProgressBarPercentAutofillUntilRealUpdates,
    stopAutoRotate,
  ])

  const handleClear = useCallback(() => {
    clearIntroStartTimeout()
    cancelLayerSpacingIntro()
    stopAutoRotate()
    postToPlugin({ type: "clear-scene" })
    setVisualizedRoot(null)
    setFigmaLayers([])
    figmaLayersRef.current = []
    setFocusedLayerId(null)
    setShatteredFigmaLayerIds(new Set())
    setShatterTrigger(null)
    setSceneBuildProgressBarPercent(0)
    setIsSceneBuildProgressBarFinishing(false)
    stopSceneBuildProgressBarPercentAutofill()
    clearSceneBuildFlowTimeout()
    setPluginViewState(figmaSelectionInfo.count > 0 ? "ready" : "idle")
  }, [
    cancelLayerSpacingIntro,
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
    (layerId: string) => {
      stopAutoRotate()
      setFocusedLayerId(layerId)

      // Animate slider to max when focusing a layer
      const maxScale = sliderToScale(LAYER_SPACING_SLIDER.max)
      animateLayerSpacingTo(maxScale, 600)
    },
    [animateLayerSpacingTo, stopAutoRotate]
  )

  // Keep refs in sync for stable access in message handler
  applyFocusBehaviorRef.current = applyFocusBehavior
  focusedLayerIdRef.current = focusedLayerId

  /**
   * Slab click handler: applies focus behavior AND syncs selection to Figma.
   */
  const handleLayerSelect = useCallback(
    (layerId: string | null) => {
      if (!isRendering3D || !layerId || layerId === focusedLayerId) return

      applyFocusBehavior(layerId)

      // Sync selection to Figma canvas (slab clicks are user intent from plugin)
      postToPlugin({
        type: "select-layer",
        payload: { layerId },
      })
    },
    [applyFocusBehavior, focusedLayerId, isRendering3D, postToPlugin]
  )

  const handleShatter = useCallback((figmaLayerId: string) => {
    shatterNonceRef.current += 1
    setShatterTrigger({ figmaLayerId, nonce: shatterNonceRef.current })
    setFocusedLayerId(null)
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
        const sliderMidpoint = (LAYER_SPACING_SLIDER.min + LAYER_SPACING_SLIDER.max) / 2
        const halfSpacing = sliderToScale(sliderMidpoint)
        setTiltIntroNonce((n) => n + 1)

        clearIntroStartTimeout()
        introStartTimeoutIdRef.current = window.setTimeout(() => {
          animateLayerSpacingTo(halfSpacing, INTRO_EXPAND_MS)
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
    animateLayerSpacingTo,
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
    <div className={className}>
      <ActionBar
        pluginViewState={pluginViewState}
        currentIndicator={currentIndicator}
        visualizeTargetName={visualizeTargetName}
        focusedFigmaLayerId={focusedLayerId}
        layerSpacingScale={layerSpacingScale}
        sceneBuildProgressBarPercent={sceneBuildProgressBarPercent}
        isSceneBuildProgressBarFinishing={isSceneBuildProgressBarFinishing}
        onVisualize={handleVisualize}
        onClear={handleClear}
        onShatter={handleShatter}
        onLayerSpacingChange={handleLayerSpacingChange}
      />

      {shouldRender3D && (
        <div className={pluginViewState === "loading" ? "pointer-events-none opacity-0" : ""}>
          <TiltViewer
            layers={figmaLayers}
            selectedRootIds={visualizedRoot ? [visualizedRoot.id] : []}
            projectorImageUrl={projectorImageUrl}
            layerSpacingScale={layerSpacingScale}
            focusedLayerId={focusedLayerId}
            onLayerSelect={handleLayerSelect}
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
