import { useState, useEffect, useRef } from "react"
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
  LayersNotification,
  ProjectorImageNotification,
  SelectionChangedNotification,
} from "../shared/messages"
import type { FigmaLayer } from "../shared/types/figma-layer"
import "./app.scss"

function App({ className }: { className?: string }) {
  const [loading, setLoading] = useState(true)
  const [layers, setLayers] = useState<FigmaLayer[]>([])
  const [selectedRootIds, setSelectedRootIds] = useState<string[]>([])
  const [shouldRender3D, setShouldRender3D] = useState(false)
  const [projectorImageUrl, setProjectorImageUrl] = useState<string | null>(null)
  const projectorImageObjectUrlRef = useRef<string | null>(null)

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
          setLayers([])
          setSelectedRootIds([])
        }

        return
      }

      // Handle serialized layer data from selection
      if (msg?.type === "layers") {
        const notification = msg as LayersNotification

        setLayers(notification.payload.layers)
        setSelectedRootIds(notification.payload.selectedRootIds)
        // Reset 3D render state when new data arrives
        setShouldRender3D(false)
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

  const handleFocusedLayerChange = (_layerId: string | null) => {
    // Focus state is managed by TiltViewer component
    // Placeholder for future features (e.g., showing info panel for focused layer)
  }

  const handleRequestRender3D = () => {
    setShouldRender3D(true)
  }

  // Evaluate application state with descriptive variables
  const isInitializing = loading
  const hasNoSelection = layers.length === 0
  const isReadyToVisualize = !hasNoSelection && !shouldRender3D
  const isRendering3D = !hasNoSelection && shouldRender3D

  return (
    <div className={className}>
      {(isInitializing || hasNoSelection || isReadyToVisualize) && (() => {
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
          layers={layers}
          selectedRootIds={selectedRootIds}
          projectorImageUrl={projectorImageUrl}
          onFocusedLayerChange={handleFocusedLayerChange}
        />
      )}
    </div>
  )
}

export default App
