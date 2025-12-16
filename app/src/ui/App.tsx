import { useState, useEffect, useRef, useCallback } from "react"
import { TiltViewer } from "./components/TiltViewer"
import { ActionBar, type PluginViewState } from "./components/ActionBar"
import { getFigmaLayerIcons } from "./utils/figma-layer-icon"
import type { PluginNotification, PluginRequest } from "../shared/messages"
import type { FigmaLayer, FigmaLayerIconInfo } from "../shared/types/figma-layer"
import "./app.scss"
import { DEFAULT_LAYER_SPACING_SCALE, LAYER_SPACING_SLIDER } from "./constants/layer-spacing"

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
  const [sceneBuildProgressPercent, setSceneBuildProgressPercent] = useState<number>(0)
  const [isSceneBuildFinishing, setIsSceneBuildFinishing] = useState(false)
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  const [tiltIntroNonce, setTiltIntroNonce] = useState(0)

  // Refs
  const projectorImageObjectUrlRef = useRef<string | null>(null)
  const figmaLayersRef = useRef<FigmaLayer[]>([])
  const lastRenderStateSentRef = useRef<boolean | null>(null)
  const layerSpacingRafIdRef = useRef<number | null>(null)
  const pendingLayerSpacingScaleRef = useRef<number>(DEFAULT_LAYER_SPACING_SCALE)
  const layerSpacingIntroRafIdRef = useRef<number | null>(null)
  const introStartTimeoutIdRef = useRef<number | null>(null)
  const progressTrickleRafIdRef = useRef<number | null>(null)
  const hasStartedRealSceneBuildRef = useRef<boolean>(false)
  const sceneBuildFlowTimeoutIdRef = useRef<number | null>(null)
  const sceneBuildFlowStartedAtMsRef = useRef<number | null>(null)

  const SCENE_BUILD_PROGRESS_START_CAP = 20
  const SCENE_BUILD_MIN_VISIBLE_MS = 450
  const SCENE_BUILD_FINISH_HOLD_MS = 200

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

    pendingLayerSpacingScaleRef.current = value
    if (layerSpacingRafIdRef.current !== null) return

    layerSpacingRafIdRef.current = requestAnimationFrame(() => {
      layerSpacingRafIdRef.current = null
      setLayerSpacingScale(pendingLayerSpacingScaleRef.current)
    })
  }, [cancelLayerSpacingIntro, clearIntroStartTimeout])

  const stopProgressTrickle = useCallback(() => {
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

  const startProgressTrickle = useCallback((options: { startPercent: number; capPercent: number }) => {
    stopProgressTrickle()
    hasStartedRealSceneBuildRef.current = false

    setSceneBuildProgressPercent(options.startPercent)

    const step = () => {
      // Stop trickling once real scene build progress takes over
      if (hasStartedRealSceneBuildRef.current) {
        progressTrickleRafIdRef.current = null
        return
      }

      setSceneBuildProgressPercent((prev) => {
        if (prev >= options.capPercent) {
          return prev
        }
        // NProgress-style trickle: small, easing increments toward a cap
        const remaining = options.capPercent - prev
        const delta = Math.max(0.15, remaining * 0.03)
        return Math.min(options.capPercent, prev + delta)
      })

      progressTrickleRafIdRef.current = requestAnimationFrame(step)
    }

    progressTrickleRafIdRef.current = requestAnimationFrame(step)
  }, [stopProgressTrickle])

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
          setVisualizedRoot(null)
          setFigmaLayers([])
          figmaLayersRef.current = []
          setFocusedLayerId(null)
          return
        }

        // If visualizing and selection is within current structure, update focus
        if (pluginViewState === "visualizing" && visualizedRoot && rootId) {
          const layerIds = new Set(figmaLayersRef.current.map((l) => l.id))
          if (layerIds.has(rootId)) {
            setFocusedLayerId(rootId)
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
        setLayerSpacingScaleImmediate(DEFAULT_LAYER_SPACING_SCALE)
        setPluginViewState("loading")
        return
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [pluginViewState, setLayerSpacingScaleImmediate, visualizedRoot])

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
      stopProgressTrickle()
      clearSceneBuildFlowTimeout()
    }
  }, [clearSceneBuildFlowTimeout, stopProgressTrickle])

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
    // Immediately show progress movement while waiting for platform compute + UI build.
    clearSceneBuildFlowTimeout()
    sceneBuildFlowStartedAtMsRef.current = performance.now()
    setIsSceneBuildFinishing(false)
    startProgressTrickle({ startPercent: 2, capPercent: SCENE_BUILD_PROGRESS_START_CAP })
    setPluginViewState("loading")
    postToPlugin({ type: "compute-layers" })
  }, [
    cancelLayerSpacingIntro,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    postToPlugin,
    startProgressTrickle,
  ])

  const handleClear = useCallback(() => {
    clearIntroStartTimeout()
    cancelLayerSpacingIntro()
    postToPlugin({ type: "clear-scene" })
    setVisualizedRoot(null)
    setFigmaLayers([])
    figmaLayersRef.current = []
    setFocusedLayerId(null)
    setSceneBuildProgressPercent(0)
    setIsSceneBuildFinishing(false)
    stopProgressTrickle()
    clearSceneBuildFlowTimeout()
    setPluginViewState(figmaSelectionInfo.count > 0 ? "ready" : "idle")
  }, [
    cancelLayerSpacingIntro,
    clearIntroStartTimeout,
    clearSceneBuildFlowTimeout,
    figmaSelectionInfo.count,
    postToPlugin,
    stopProgressTrickle,
  ])

  const handleLayerSelect = useCallback(
    (layerId: string | null) => {
      if (!isRendering3D || !layerId || layerId === focusedLayerId) return

      postToPlugin({
        type: "select-layer",
        payload: { layerId },
      })
    },
    [focusedLayerId, isRendering3D, postToPlugin]
  )

  const handleSceneReady = useCallback(() => {
    // Ensure the bar reaches 100% and paints before revealing the scene.
    stopProgressTrickle()
    clearSceneBuildFlowTimeout()
    setIsSceneBuildFinishing(true)
    setSceneBuildProgressPercent(100)

    const now = performance.now()
    const startedAt = sceneBuildFlowStartedAtMsRef.current ?? now
    const remainingToMin = Math.max(0, SCENE_BUILD_MIN_VISIBLE_MS - (now - startedAt))
    const totalDelayMs = remainingToMin + SCENE_BUILD_FINISH_HOLD_MS

    sceneBuildFlowTimeoutIdRef.current = window.setTimeout(() => {
      // One extra paint to make 100% feel \"landed\" before the scene appears.
      requestAnimationFrame(() => {
        setPluginViewState((prev) => (prev === "loading" ? "visualizing" : prev))
        setSceneBuildProgressPercent(0)
        setIsSceneBuildFinishing(false)

        // Cinematic intro: anchor points (hold collapsed framing, then expand to 50%).
        const INTRO_HOLD_MS = 650
        const INTRO_EXPAND_MS = 1400

        const halfSpacing = (LAYER_SPACING_SLIDER.min + LAYER_SPACING_SLIDER.max) / 2
        setTiltIntroNonce((n) => n + 1)

        clearIntroStartTimeout()
        introStartTimeoutIdRef.current = window.setTimeout(() => {
          animateLayerSpacingTo(halfSpacing, INTRO_EXPAND_MS)
          introStartTimeoutIdRef.current = null
        }, INTRO_HOLD_MS)
      })
      sceneBuildFlowTimeoutIdRef.current = null
    }, totalDelayMs)
  }, [animateLayerSpacingTo, clearIntroStartTimeout, clearSceneBuildFlowTimeout, stopProgressTrickle])

  const handleSceneBuildProgressPercent = useCallback((percent: number) => {
    hasStartedRealSceneBuildRef.current = true
    stopProgressTrickle()

    // Map real build progress into [SCENE_BUILD_PROGRESS_START_CAP..100]
    const mapped =
      SCENE_BUILD_PROGRESS_START_CAP +
      Math.max(0, Math.min(100, percent)) * ((100 - SCENE_BUILD_PROGRESS_START_CAP) / 100)
    setSceneBuildProgressPercent((prev) => Math.max(prev, Math.min(100, mapped)))
  }, [stopProgressTrickle])

  // Derive display values
  const isNewRootSelected =
    pluginViewState === "visualizing" &&
    visualizedRoot !== null &&
    figmaSelectionInfo.rootId !== null &&
    figmaSelectionInfo.rootId !== visualizedRoot.id &&
    !figmaLayersRef.current.some((l) => l.id === figmaSelectionInfo.rootId)

  const selectionName = isNewRootSelected
    ? figmaSelectionInfo.rootName
    : visualizedRoot?.name ?? figmaSelectionInfo.rootName

  const selectedRootLayer =
    figmaSelectionInfo.rootId === null
      ? null
      : (figmaLayersRef.current.find((l) => l.id === figmaSelectionInfo.rootId) ?? null)

  const selectionIcons = selectedRootLayer
    ? getFigmaLayerIcons(selectedRootLayer)
    : figmaSelectionInfo.rootIconInfo
      ? getFigmaLayerIcons(figmaSelectionInfo.rootIconInfo)
      : null

  const selectionIconUrl = selectionIcons?.base ?? null
  const selectionAbsoluteOverlayUrl = selectionIcons?.absoluteOverlay ?? null

  return (
    <div className={className}>
      <ActionBar
        pluginViewState={pluginViewState}
        selectionName={selectionName}
        selectionIconUrl={selectionIconUrl}
        selectionAbsoluteOverlayUrl={selectionAbsoluteOverlayUrl}
        visualizedRootName={visualizedRoot?.name ?? null}
        isNewRootSelected={isNewRootSelected}
        layerSpacingScale={layerSpacingScale}
        sceneBuildProgressPercent={sceneBuildProgressPercent}
        isSceneBuildFinishing={isSceneBuildFinishing}
        onVisualize={handleVisualize}
        onClear={handleClear}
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
            onSceneBuildProgressPercent={handleSceneBuildProgressPercent}
            introNonce={tiltIntroNonce}
          />
        </div>
      )}
    </div>
  )
}

export default App
