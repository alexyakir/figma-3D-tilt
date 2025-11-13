import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { TiltViewer } from "./components/TiltViewer"
import { Button } from "./components/shadcn/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./components/shadcn/empty"
import { Box } from "lucide-react"
import type {
  FigmaCanvasLayerSnapshotsNotification,
  FigmaCanvasSelectionChangedNotification,
} from "../shared/messages"
import type { FigmaCanvasLayerSnapshot } from "../shared/types/figma-canvas-layer-snapshot"
import "./app.scss"

function App({ className }: { className?: string }) {
  const [loading, setLoading] = useState(true)
  const [figmaCanvasLayerSnapshots, setFigmaCanvasLayerSnapshots] = useState<
    FigmaCanvasLayerSnapshot[]
  >([])
  const [selectedRootFigmaCanvasNodeIds, setSelectedRootFigmaCanvasNodeIds] = useState<string[]>([])
  const [shouldRender3D, setShouldRender3D] = useState(false)

  // Stop loading after initial mount
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 500)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage

      if (!msg) {
        return
      }

      if (msg?.type === "figma-canvas-selection-changed") {
        const notification = msg as FigmaCanvasSelectionChangedNotification

        if (notification.payload.count === 0) {
          setFigmaCanvasLayerSnapshots([])
          setSelectedRootFigmaCanvasNodeIds([])
        }

        return
      }

      // Handle serialized Figma canvas layer snapshots originating from the current Figma canvas selection
      if (msg?.type === "figma-canvas-layer-snapshots") {
        const notification = msg as FigmaCanvasLayerSnapshotsNotification
        const canvasLayerSnapshots = notification.payload.figmaCanvasLayerSnapshots

        setFigmaCanvasLayerSnapshots(canvasLayerSnapshots)
        setSelectedRootFigmaCanvasNodeIds(
          notification.payload.selectedRootFigmaCanvasNodeIds
        )
        // Reset 3D render state when new data arrives
        setShouldRender3D(false)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  const handleFocusedFigmaCanvasLayerChange = (_figmaCanvasLayerId: string | null) => {
    // Focus state is managed by TiltViewer component
    // Placeholder for future features (e.g., showing info panel for focused node)
  }

  const handleRequestRender3D = () => {
    setShouldRender3D(true)
  }

  // Evaluate application state with descriptive variables
  const isInitializing = loading
  const hasNoFigmaSelection = figmaCanvasLayerSnapshots.length === 0
  const isReadyToVisualize = !hasNoFigmaSelection && !shouldRender3D
  const isRendering3D = !hasNoFigmaSelection && shouldRender3D

  return (
    <div className={className}>
      {(isInitializing || hasNoFigmaSelection || isReadyToVisualize) && (() => {
        // Determine content for the empty state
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
        } else if (hasNoFigmaSelection) {
          headerTitle = "No Selection"
          headerDescription = "Select a frame or group on the Figma canvas to visualize its layer hierarchy in 3D"
        } else if (isReadyToVisualize) {
          headerTitle = "Ready to Visualize"
          headerDescription = `${figmaCanvasLayerSnapshots.length} layers detected in selected frame`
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
          <Empty>
            <EmptyHeader>
              {headerMedia}
              <EmptyTitle>{headerTitle}</EmptyTitle>
              {headerDescription && <EmptyDescription>{headerDescription}</EmptyDescription>}
            </EmptyHeader>
            {content}
          </Empty>
        )
      })()}

      {isRendering3D && (
        <TiltViewer
          figmaCanvasLayerSnapshots={figmaCanvasLayerSnapshots}
          selectedRootFigmaCanvasNodeIds={selectedRootFigmaCanvasNodeIds}
          onFocusedFigmaCanvasLayerChange={handleFocusedFigmaCanvasLayerChange}
        />
      )}
    </div>
  )
}

export default App
