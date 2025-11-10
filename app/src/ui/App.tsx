import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { TiltViewer } from "./components/TiltViewer"
import { Button } from "./components/shadcn/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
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

  // Loading state
  if (loading) {
    return (
      <div className={`figma-3d-tilt-loading ${className || ''}`}>
        <Spinner />
        <p className="figma-3d-tilt-loading-text">Loading plugin...</p>
      </div>
    )
  }

  // No selection state
  if (figmaCanvasLayerSnapshots.length === 0) {
    return (
      <Empty className={className}>
        <EmptyHeader>
          <EmptyTitle>No Selection</EmptyTitle>
          <EmptyDescription>
            Select a frame or group on the Figma canvas to visualize its layer hierarchy in 3D
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  // Ready to visualize state (has data but user hasn't clicked "View in 3D" yet)
  if (!shouldRender3D) {
    return (
      <Empty className={className}>
        <EmptyHeader>
          <EmptyTitle>Ready to Visualize</EmptyTitle>
          <EmptyDescription>
            {figmaCanvasLayerSnapshots.length} layers detected in selected frame
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={handleRequestRender3D} size="lg">
            <Box />
            View in 3D
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  // Rendering state - show the 3D viewer
  return (
    <div className={className}>
      <TiltViewer
        figmaCanvasLayerSnapshots={figmaCanvasLayerSnapshots}
        selectedRootFigmaCanvasNodeIds={selectedRootFigmaCanvasNodeIds}
        onFocusedFigmaCanvasLayerChange={handleFocusedFigmaCanvasLayerChange}
      />
    </div>
  )
}

export default App
