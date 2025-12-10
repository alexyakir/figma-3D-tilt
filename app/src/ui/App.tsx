import { useState, useEffect, useRef, useCallback } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { TiltViewer } from "./components/TiltViewer"
import { Button } from "./components/shadcn/button"
import { Slider } from "./components/shadcn/slider"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./components/shadcn/empty"
import { IconMappingTest } from "./components/IconMappingTest"
import { Box } from "lucide-react"
import type {
  LayersNotification,
  ProjectorImageNotification,
  SelectionChangedNotification,
  SelectLayerRequest,
  TiltViewerStateRequest,
} from "../shared/messages"
import type { FigmaLayer } from "../shared/types/figma-layer"
import "./app.scss"
import { DEFAULT_LAYER_SPACING_SCALE, LAYER_SPACING_SLIDER } from "./constants/layer-spacing"

function App({ className }: { className?: string }) {
  const [loading, setLoading] = useState(true)
  const [layers, setLayers] = useState<FigmaLayer[]>([])
  const [selectedRootIds, setSelectedRootIds] = useState<string[]>([])
  const [shouldRender3D, setShouldRender3D] = useState(false)
  const [projectorImageUrl, setProjectorImageUrl] = useState<string | null>(null)
  const [layerSpacingScale, setLayerSpacingScale] = useState<number>(
    DEFAULT_LAYER_SPACING_SCALE
  )
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  const [showIconMappingTest, setShowIconMappingTest] = useState(false)
  const projectorImageObjectUrlRef = useRef<string | null>(null)
  const layersRef = useRef<FigmaLayer[]>([])
  const isRendering3DRef = useRef(false)
  const lastRenderStateSentRef = useRef<boolean | null>(null)

  const postToPlugin = useCallback(
    (pluginMessage: SelectLayerRequest | TiltViewerStateRequest) => {
      if (typeof parent === "undefined" || parent === window) {
        return
      }

      parent.postMessage({ pluginMessage }, "*")
    },
    []
  )

  // Stop loading after initial mount
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 500)
    return () => clearTimeout(timer)
  }, [])

  // Keyboard shortcut: Cmd+Shift+I to toggle icon mapping test view
  // Remove this useEffect after icon mapping validation is complete
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey && e.shiftKey && e.key === 'i') {
        e.preventDefault()
        setShowIconMappingTest(prev => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage

      if (!msg) {
        return
      }

      if (msg?.type === "projector-image") {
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

      if (msg?.type === "selection-changed") {
        const notification = msg as SelectionChangedNotification

        if (notification.payload.count === 0) {
          layersRef.current = []
          setLayers([])
          setSelectedRootIds([])
          setShouldRender3D(false)
          setFocusedLayerId(null)
          return
        }

        if (isRendering3DRef.current && layersRef.current.length > 0) {
          const nextFocusedId = notification.payload.selectedNodeIds?.[0] ?? null
          setFocusedLayerId(nextFocusedId ?? null)
        }

        return
      }

      if (msg?.type === "layers") {
        const notification = msg as LayersNotification

        layersRef.current = notification.payload.layers
        setLayers(notification.payload.layers)
        setSelectedRootIds(notification.payload.selectedRootIds)
        setFocusedLayerId(null)
        setShouldRender3D(false)
        setLayerSpacingScale(DEFAULT_LAYER_SPACING_SCALE)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  useEffect(() => {
    return () => {
      if (projectorImageObjectUrlRef.current) {
        URL.revokeObjectURL(projectorImageObjectUrlRef.current)
        projectorImageObjectUrlRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    layersRef.current = layers
  }, [layers])

  const handleRequestRender3D = () => {
    setShouldRender3D(true)
  }

  // Evaluate application state with descriptive variables
  const isInitializing = loading
  const hasNoSelection = layers.length === 0
  const isReadyToVisualize = !hasNoSelection && !shouldRender3D
  const isRendering3D = !hasNoSelection && shouldRender3D

  useEffect(() => {
    isRendering3DRef.current = isRendering3D
  }, [isRendering3D])

  useEffect(() => {
    if (lastRenderStateSentRef.current === isRendering3D) {
      return
    }

    lastRenderStateSentRef.current = isRendering3D
    postToPlugin({
      type: "tilt-viewer-state",
      payload: { isRendering3D },
    })
  }, [isRendering3D, postToPlugin])

  const shouldShowEmptyState = isInitializing || hasNoSelection || isReadyToVisualize

  const handleLayerSelect = useCallback(
    (layerId: string | null) => {
      if (!isRendering3D || !layerId || layerId === focusedLayerId) {
        return
      }

      postToPlugin({
        type: "select-layer",
        payload: { layerId },
      })
    },
    [focusedLayerId, isRendering3D, postToPlugin]
  )

  let headerMedia = null
  let headerTitle = ""
  let headerDescription = ""
  let content = null

  if (isInitializing) {
    headerMedia = (
      <EmptyMedia variant="icon">
        <Spinner />
      </EmptyMedia>
    )
    headerTitle = "Loading plugin..."
  } else if (hasNoSelection) {
    headerTitle = "No Selection"
    headerDescription = "Select a frame or group on the Figma canvas to visualize its layer hierarchy in 3D"
  } else if (isReadyToVisualize) {
    headerTitle = "Ready to Visualize"
    headerDescription = `${layers.length} layers detected in selected frame`
    content = (
      <EmptyContent>
        <Button onClick={handleRequestRender3D} size="lg">
          <Box />
          View in 3D
        </Button>
      </EmptyContent>
    )
  }

  return (
    <div className={className}>
      {shouldShowEmptyState && (
        <Empty>
          <EmptyHeader>
            {headerMedia}
            <EmptyTitle>{headerTitle}</EmptyTitle>
            {headerDescription && <EmptyDescription>{headerDescription}</EmptyDescription>}
          </EmptyHeader>
          {content}
        </Empty>
      )}

      {isRendering3D && (
        <>
          <TiltViewer
            layers={layers}
            selectedRootIds={selectedRootIds}
            projectorImageUrl={projectorImageUrl}
            layerSpacingScale={layerSpacingScale}
            focusedLayerId={focusedLayerId}
            onLayerSelect={handleLayerSelect}
          />

          <div className="fixed inset-x-0 bottom-6 z-10 flex justify-center px-6">
            <div className="w-full max-w-xl rounded-2xl border border-border bg-background/90 p-4 shadow-lg backdrop-blur supports-[backdrop-filter]:backdrop-blur">
              <div className="mb-2 flex items-center justify-between text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <span>{LAYER_SPACING_SLIDER.label}</span>
                <span>
                  {layerSpacingScale === LAYER_SPACING_SLIDER.min
                    ? "Collapsed"
                    : "Expanded"}
                </span>
              </div>
              <Slider
                min={LAYER_SPACING_SLIDER.min}
                max={LAYER_SPACING_SLIDER.max}
                step={LAYER_SPACING_SLIDER.step}
                value={[layerSpacingScale]}
                onValueChange={(value) => {
                  const next = value?.[0]
                  if (typeof next !== "number") {
                    return
                  }
                  setLayerSpacingScale(Math.min(Math.max(next, LAYER_SPACING_SLIDER.min), LAYER_SPACING_SLIDER.max))
                }}
              />
            </div>
          </div>
        </>
      )}

      {/* Temporary test view - toggle with Cmd+Shift+I, remove after validation */}
      {showIconMappingTest && (
        <IconMappingTest
          figmaLayers={layers}
          onClose={() => setShowIconMappingTest(false)}
        />
      )}
    </div>
  )
}

export default App
