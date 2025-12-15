import { useState, useEffect, useRef, useCallback } from "react"
import { TiltViewer } from "./components/TiltViewer"
import { ActionBar, type PluginViewState } from "./components/ActionBar"
import { IconMappingTest } from "./components/IconMappingTest"
import { getFigmaLayerIcons } from "./utils/figma-layer-icon"
import type {
  FigmaLayerTreeNotification,
  FigmaSelectionChangedNotification,
  ProjectorImageNotification,
  FigmaSelectLayerRequest,
  PluginViewerStateRequest,
  UiReadyRequest,
  FigmaComputeLayersRequest,
  FigmaClearSceneRequest,
} from "../shared/messages"
import type { FigmaLayer } from "../shared/types/figma-layer"
import "./app.scss"
import { DEFAULT_LAYER_SPACING_SCALE } from "./constants/layer-spacing"

type PluginRequest =
  | UiReadyRequest
  | FigmaComputeLayersRequest
  | FigmaClearSceneRequest
  | FigmaSelectLayerRequest
  | PluginViewerStateRequest

function App({ className }: { className?: string }) {
  // State machine
  const [pluginViewState, setPluginViewState] = useState<PluginViewState>("idle")

  // Figma selection info (lightweight, updates on every selection change)
  const [figmaSelectionInfo, setFigmaSelectionInfo] = useState<{
    count: number
    rootId: string | null
    rootName: string | null
    rootIconInfo: FigmaSelectionChangedNotification["payload"]["rootIconInfo"]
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

  // Dev tools
  const [showIconMappingTest, setShowIconMappingTest] = useState(false)

  // Refs
  const projectorImageObjectUrlRef = useRef<string | null>(null)
  const figmaLayersRef = useRef<FigmaLayer[]>([])
  const lastRenderStateSentRef = useRef<boolean | null>(null)
  const layerSpacingRafIdRef = useRef<number | null>(null)
  const pendingLayerSpacingScaleRef = useRef<number>(DEFAULT_LAYER_SPACING_SCALE)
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

  const handleLayerSpacingChange = useCallback((value: number) => {
    pendingLayerSpacingScaleRef.current = value
    if (layerSpacingRafIdRef.current !== null) return

    layerSpacingRafIdRef.current = requestAnimationFrame(() => {
      layerSpacingRafIdRef.current = null
      setLayerSpacingScale(pendingLayerSpacingScaleRef.current)
    })
  }, [])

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

  // Keyboard shortcut: Cmd+Shift+I to toggle icon mapping test view
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey && e.shiftKey && e.key === "i") {
        e.preventDefault()
        setShowIconMappingTest((prev) => !prev)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // Message handler
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage
      if (!msg) return

      // Handle projector image
      if (msg.type === "projector-image") {
        const notification = msg as ProjectorImageNotification
        const payload = notification.payload ?? {}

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
        const notification = msg as FigmaSelectionChangedNotification
        const { count, rootId, rootName, rootIconInfo } = notification.payload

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
        const notification = msg as FigmaLayerTreeNotification
        const { figmaLayers: layers, visualizedRootId, visualizedRootName } = notification.payload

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
    // Immediately show progress movement while waiting for platform compute + UI build.
    clearSceneBuildFlowTimeout()
    sceneBuildFlowStartedAtMsRef.current = performance.now()
    setIsSceneBuildFinishing(false)
    startProgressTrickle({ startPercent: 2, capPercent: SCENE_BUILD_PROGRESS_START_CAP })
    setPluginViewState("loading")
    postToPlugin({ type: "compute-layers" })
  }, [clearSceneBuildFlowTimeout, postToPlugin, startProgressTrickle])

  const handleClear = useCallback(() => {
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
  }, [clearSceneBuildFlowTimeout, figmaSelectionInfo.count, postToPlugin, stopProgressTrickle])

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
      })
      sceneBuildFlowTimeoutIdRef.current = null
    }, totalDelayMs)
  }, [clearSceneBuildFlowTimeout, stopProgressTrickle])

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
          />
        </div>
      )}

      {showIconMappingTest && (
        <IconMappingTest
          figmaLayers={figmaLayers}
          onClose={() => setShowIconMappingTest(false)}
        />
      )}
    </div>
  )
}

export default App
