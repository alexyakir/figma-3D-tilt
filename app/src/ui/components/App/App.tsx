import { useState, useEffect, useRef, useCallback } from "react"
import { TiltViewer, type TiltViewerHandle } from "../TiltViewer" // Sibling in components
import { ActionBar, type PluginViewState } from "../ActionBar" // Sibling in components
import { ThemeToggle } from "../ThemeToggle" // Sibling in components
import { NextToolLink } from "../NextToolLink" // Sibling in components
import { getFigmaLayerIcons } from "../../utils/figma-layer-icon" // Up one level to utils
import type { PluginNotification, PluginRequest } from "../../../shared/messages" // Up shared
import { sendPluginEvent, sendPluginEventForRequest, startPluginAnalytics } from "../../analytics/plugin-analytics"
import type { FigmaLayer, FigmaLayerIconInfo } from "../../../shared/types/figma-layer" // Up shared
import { INTRO_HOLD_MS, INTRO_EXPAND_MS } from "../../../shared/constants"
import { appKey } from "./app-key"
import { Toaster } from "../shadcn/sonner"
import { toast } from "sonner"
import "./app.scss"
import { DEFAULT_SLAB_SPACING_SCALE, SLAB_SPACING_SLIDER_MIDPOINT, sliderToScale } from "../../utils/slab-spacing"
import { useSlabSpacingController } from "./use-slab-spacing-controller"
import { useSceneBuildProgress } from "./use-scene-build-progress"
import { useFigmaSelectionSync } from "./use-figma-selection-sync"

import { useSystemPrefersDark } from "../../utils/use-system-prefers-dark"

function App() {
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
  const [skinRootBounds, setSkinRootBounds] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [tiltIntroNonce, setTiltIntroNonce] = useState(0)
  const [resetViewNonce, setResetViewNonce] = useState(0)
  const [autoRotateEnabled, setAutoRotateEnabled] = useState(false)
  const [glassEnabled, setGlassEnabled] = useState(true)
  const [hintsEnabled, setHintsEnabled] = useState(true)
  const [skinEnabled, setSkinEnabled] = useState(true)
  const [preferencesLoaded, setPreferencesLoaded] = useState(false)

  // Refs
  const skinImageObjectUrlRef = useRef<string | null>(null)
  const figmaLayersRef = useRef<FigmaLayer[]>([])
  const lastRenderStateSentRef = useRef<boolean | null>(null)
  const introStartTimeoutIdRef = useRef<number | null>(null)
  const autoRotateStartTimeoutIdRef = useRef<number | null>(null)
  const hintsLoadedRef = useRef(false)
  const glassLoadedRef = useRef(false)
  const tiltViewerRef = useRef<TiltViewerHandle>(null)

  // Communication
  const postToPlugin = useCallback((pluginMessage: PluginRequest) => {
    if (typeof parent === "undefined" || parent === window) {
      return
    }
    parent.postMessage({ pluginMessage }, "*")
    sendPluginEventForRequest(pluginMessage)
  }, [])

  const handleHintsEnabledChange = useCallback((enabled: boolean) => {
    setHintsEnabled(enabled)
    if (!enabled) {
      toast.dismiss("multi-select-hint")
    }
    postToPlugin({
      type: "set-hints-enabled",
      payload: { enabled },
    })
  }, [postToPlugin])

  const handleGlassEnabledChange = useCallback((enabled: boolean) => {
    setGlassEnabled(enabled)
    postToPlugin({
      type: "set-glass-enabled",
      payload: { enabled },
    })
  }, [postToPlugin])

  const disableHints = useCallback(() => {
    if (!hintsEnabled) return
    handleHintsEnabledChange(false)
  }, [handleHintsEnabledChange, hintsEnabled])

  // -- HOOKS --

  const {
    slabSpacingScale,
    setSlabSpacingScaleImmediate,
    animateSlabSpacingTo,
    handleSlabSpacingChange,
    cancelSlabSpacingIntro,
    cleanup: cleanupSlabSpacing
  } = useSlabSpacingController()

  const {
    sceneBuildProgressBarPercent,
    isSceneBuildProgressBarFinishing,
    startSceneBuildProgressBarPercentAutofillUntilRealUpdates,
    handleSceneBuildProgressBarPercent,
    handleSceneReady: handleSceneReadyHook,
    resetProgress: resetSceneBuildProgress,
    cleanup: cleanupSceneBuild
  } = useSceneBuildProgress()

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

  const shouldRender3D =
    pluginViewState === "visualizing" ||
    (pluginViewState === "loading" && figmaLayers.length > 0)
  const isRendering3D = pluginViewState === "visualizing"

  // Ref to hold rejection handler from TiltViewer (set when TiltViewer mounts)
  const shatterRejectedHandlerRef = useRef<(() => void) | null>(null)

  const {
    focusedSlabIds,
    handleFigmaLayerSelect,
    handleSelectRedundantLayers,
    applyFocusBehavior,
    pendingFigmaMultiSelectRef,
    shatterTrigger,
    isShatterPending,
    handleShatter,
    handleShatterComplete,
    handleShatterResult,
    resetSelection,
    redundantLayerCount,
    handlePrevRedundantLayer,
    handleNextRedundantLayer
  } = useFigmaSelectionSync({
    isRendering3D,
    figmaLayers,
    onAnimateSlabSpacingTo: animateSlabSpacingTo,
    onStopAutoRotate: stopAutoRotate,
    postToPlugin,
    hintsEnabled,
    onDisableHints: disableHints,
    onShatterRejected: () => shatterRejectedHandlerRef.current?.(),
  })

  // -- EFFECTS --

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
          setSkinRootBounds(payload.rootBounds ?? null)
        } else if (payload.url) {
          setSkinImageUrl(payload.url)
          setSkinRootBounds(payload.rootBounds ?? null)
        } else {
          setSkinImageUrl(null)
          setSkinRootBounds(null)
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
          resetSelection()
          return
        }

        // If visualizing and selection is within current structure, treat as same
        // user intent as a slab click (focus behavior without triggering platform
        // selection update to avoid feedback loops)
        if (pluginViewState === "visualizing" && visualizedRoot && rootId) {
          const pendingFigmaMultiSelect = pendingFigmaMultiSelectRef.current
          if (pendingFigmaMultiSelect && pendingFigmaMultiSelect.figmaLayerIds.has(rootId)) {
            pendingFigmaMultiSelectRef.current = null
            if (count <= pendingFigmaMultiSelect.count) {
              return
            }
          }

          const figmaLayerIds = new Set(figmaLayersRef.current.map((figmaLayer) => figmaLayer.id))
          const focusedSingleSlabId =
            focusedSlabIds.length === 1
              ? focusedSlabIds[0]
              : null

          if (count === 1 && figmaLayerIds.has(rootId) && rootId !== focusedSingleSlabId) {
            applyFocusBehavior(rootId)
            return
          }
        }

        // If not visualizing, transition to ready
        if (pluginViewState !== "visualizing") {
          setPluginViewState("ready")
        }
        return
      }

      if (msg.type === "plugin-visitor") {
        startPluginAnalytics(msg.payload.visitorId)
        return
      }

      if (msg.type === "hints-enabled") {
        setHintsEnabled(msg.payload.enabled)
        hintsLoadedRef.current = true
        if (hintsLoadedRef.current && glassLoadedRef.current) {
          setPreferencesLoaded(true)
        }
        return
      }

      if (msg.type === "glass-enabled") {
        setGlassEnabled(msg.payload.enabled)
        glassLoadedRef.current = true
        if (hintsLoadedRef.current && glassLoadedRef.current) {
          setPreferencesLoaded(true)
        }
        return
      }

      // Handle layer tree notification (heavy, after compute)
      if (msg.type === "figma-layer-tree") {
        const { figmaLayers: receivedFigmaLayers, visualizedRootId, visualizedRootName } = msg.payload

        figmaLayersRef.current = receivedFigmaLayers
        setFigmaLayers(receivedFigmaLayers)
        setVisualizedRoot({ id: visualizedRootId, name: visualizedRootName })
        resetSelection()
        stopAutoRotate()
        setSlabSpacingScaleImmediate(DEFAULT_SLAB_SPACING_SCALE)
        setPluginViewState("loading")
        return
      }

      // Handle shatter result notification
      if (msg.type === "shatter-result") {
        const { status, figmaLayerId, reason } = msg.payload
        const shouldRecompute = handleShatterResult(status, figmaLayerId, reason)

        if (shouldRecompute) {
          // Re-compute layer tree to refresh visualization after all shatters complete
          postToPlugin({ type: "compute-layers" })
        }
        // TODO: On rejection, could trigger camera shake here
        return
      }


    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [pluginViewState, setSlabSpacingScaleImmediate, stopAutoRotate, visualizedRoot, applyFocusBehavior, focusedSlabIds, pendingFigmaMultiSelectRef, resetSelection, handleShatterResult, postToPlugin])

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (skinImageObjectUrlRef.current) {
        URL.revokeObjectURL(skinImageObjectUrlRef.current)
        skinImageObjectUrlRef.current = null
      }
      clearAutoRotateStartTimeout()
      cleanupSceneBuild()
      cleanupSlabSpacing()
    }
  }, [
    clearAutoRotateStartTimeout,
    cleanupSceneBuild,
    cleanupSlabSpacing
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

    startSceneBuildProgressBarPercentAutofillUntilRealUpdates()
    setPluginViewState("loading")
    postToPlugin({ type: "compute-layers" })
    sendPluginEvent("designer_tilting_layers:layers_tilted")
  }, [
    cancelSlabSpacingIntro,
    clearIntroStartTimeout,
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
    resetSelection()
    resetSceneBuildProgress()
    setPluginViewState(figmaSelectionInfo.count > 0 ? "ready" : "idle")
  }, [
    cancelSlabSpacingIntro,
    clearIntroStartTimeout,
    figmaSelectionInfo.count,
    postToPlugin,
    resetSceneBuildProgress,
    resetSelection,
    stopAutoRotate,
  ])

  const handleSceneReady = useCallback(() => {
    handleSceneReadyHook(() => {
      setPluginViewState((prev) => (prev === "loading" ? "visualizing" : prev))

      // Cinematic intro: anchor points (hold collapsed framing, then expand to 50%).
      // Slider midpoint (50%) = touching topography
      const halfSpacing = sliderToScale(SLAB_SPACING_SLIDER_MIDPOINT)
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
  }, [
    animateSlabSpacingTo,
    clearAutoRotateStartTimeout,
    clearIntroStartTimeout,
    handleSceneReadyHook
  ])

  const handleResetView = useCallback(() => {
    stopAutoRotate()
    setResetViewNonce((n) => n + 1)
  }, [stopAutoRotate])

  // Derive display values (kept for backward compatibility elsewhere if needed)

  // Check if current Figma selection is outside the visualized structure
  const isOutOfStructureSelection =
    pluginViewState === "visualizing" &&
    visualizedRoot !== null &&
    figmaSelectionInfo.rootId !== null &&
    figmaSelectionInfo.rootId !== visualizedRoot.id &&
    !figmaLayersRef.current.some((l) => l.id === figmaSelectionInfo.rootId)

  // currentIndicator logic...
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

  const visualizeTargetName = isOutOfStructureSelection
    ? (figmaSelectionInfo.rootName || "Selection")
    : null

  return (
    <div className={appKey}>
      <Toaster position="top-center" />
      <ThemeToggle />
      <NextToolLink />
      <ActionBar
        pluginViewState={pluginViewState}
        currentIndicator={currentIndicator}
        visualizeTargetName={visualizeTargetName}
        focusedSlabIds={focusedSlabIds}
        selectedLayerName={
          focusedSlabIds.length === 1
            ? figmaLayers.find((l) => l.id === focusedSlabIds[0])?.name
            : null
        }
        slabSpacingScale={slabSpacingScale}
        sceneBuildProgressBarPercent={sceneBuildProgressBarPercent}
        isSceneBuildProgressBarFinishing={isSceneBuildProgressBarFinishing}
        onVisualize={handleVisualize}
        onClear={handleClear}
        onResetView={handleResetView}
        onShatter={handleShatter}
        redundantFigmaLayers={{
          count: redundantLayerCount,
          onSelect: handleSelectRedundantLayers,
          onPrev: handlePrevRedundantLayer,
          onNext: handleNextRedundantLayer,
        }}
        onSlabSpacingChange={handleSlabSpacingChange}
        isShatterPending={isShatterPending}
        glassEnabled={glassEnabled}
        onGlassEnabledChange={handleGlassEnabledChange}
        hintsEnabled={hintsEnabled}
        onHintsEnabledChange={handleHintsEnabledChange}
        skinEnabled={skinEnabled}
        onSkinEnabledChange={setSkinEnabled}
        onExport={(format) => {
          sendPluginEvent(
            format === "png"
              ? "designer_tilting_layers:picture_exported"
              : "designer_tilting_layers:model_exported"
          )
          if (format === "png") {
            tiltViewerRef.current?.exportPNG()
          } else if (format === "glb") {
            tiltViewerRef.current?.exportGLB()
          }
        }}
        preferencesLoaded={preferencesLoaded}
      />

      {shouldRender3D && (
        <TiltViewer
          ref={tiltViewerRef}
          className={pluginViewState === "loading" ? "figma-3d-tilt-viewer-hidden" : undefined}
          figmaLayers={figmaLayers}
          selectedRootIds={visualizedRoot ? [visualizedRoot.id] : []}
          skinImageUrl={skinImageUrl}
          skinRootBounds={skinRootBounds}
          slabSpacingScale={slabSpacingScale}
          focusedSlabIds={focusedSlabIds}
          onFigmaLayerSelect={handleFigmaLayerSelect}
          onSceneReady={handleSceneReady}
          onSceneBuildProgressBarPercent={handleSceneBuildProgressBarPercent}
          introNonce={tiltIntroNonce}
          autoRotateEnabled={autoRotateEnabled}
          shatterTrigger={shatterTrigger}
          onShatterComplete={handleShatterComplete}
          onShatterRejected={(handler) => { shatterRejectedHandlerRef.current = handler }}
          resetViewNonce={resetViewNonce}
          glassEnabled={glassEnabled}
          skinEnabled={skinEnabled}
        />
      )}
    </div>
  )
}

export default App
