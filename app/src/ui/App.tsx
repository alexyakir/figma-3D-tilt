import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { TiltViewer } from "./components/TiltViewer"
import type {
  FigmaCanvasLayerSnapshotsNotification,
  FigmaCanvasSelectionChangedNotification,
} from "../shared/messages"
import type { FigmaCanvasLayerSnapshot } from "../shared/types/figma-canvas-layer-snapshot"
import { compKey } from "./comp-key"
import "./app.scss"

function App() {
  const [loading, setLoading] = useState(true)
  const [figmaCanvasLayerSnapshots, setFigmaCanvasLayerSnapshots] = useState<
    FigmaCanvasLayerSnapshot[]
  >([])
  const [selectedRootFigmaCanvasNodeIds, setSelectedRootFigmaCanvasNodeIds] = useState<string[]>([])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage

      if (!msg) {
        return
      }

      if (msg?.type === "figma-canvas-selection-changed") {
        const notification = msg as FigmaCanvasSelectionChangedNotification
        setLoading(false)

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
        setLoading(false)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  const handleFocusedFigmaCanvasLayerChange = (_figmaCanvasLayerId: string | null) => {
    // Focus state is managed by TiltViewer component
    // Placeholder for future features (e.g., showing info panel for focused node)
  }

  if (loading) {
    return (
      <div className={`${compKey}-loading`}>
        <Spinner />
        <p className={`${compKey}-loading-text`}>Loading plugin...</p>
      </div>
    )
  }

  return (
    <div className={compKey}>
      <TiltViewer
        figmaCanvasLayerSnapshots={figmaCanvasLayerSnapshots}
        selectedRootFigmaCanvasNodeIds={selectedRootFigmaCanvasNodeIds}
        onFocusedFigmaCanvasLayerChange={handleFocusedFigmaCanvasLayerChange}
      />
    </div>
  )
}

export default App
