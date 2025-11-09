import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { HelloWorld } from "./components/HelloWorld/hello-world"
import type { FigmaSelectionChangedNotification, FigmaLayerTreeNotification } from "../shared/messages"
import { compKey } from "./comp-key"
import "./app.scss"

function App() {
  const [loading, setLoading] = useState(true)
  const [figmaSelectionCount, setFigmaSelectionCount] = useState(0)
  const [figmaSelectionTypes, setFigmaSelectionTypes] = useState<string[]>([])

  useEffect(() => {
    setTimeout(() => setLoading(false), 500)

    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage
      
      // Handle Figma selection change notification (from Figma UI)
      if (msg?.type === "figma-selection-changed") {
        const notification = msg as FigmaSelectionChangedNotification
        setFigmaSelectionCount(notification.payload.count)
        setFigmaSelectionTypes(notification.payload.types)
      }
      
      // Handle Figma layer tree notification (built from Figma selection)
      if (msg?.type === "figma-layer-tree") {
        const notification = msg as FigmaLayerTreeNotification
        const figmaLayers = notification.payload.figmaLayers
        
        console.log("🎨 UI received Figma layer tree:", {
          layerCount: figmaLayers.length,
          rootId: notification.payload.rootId,
          figmaLayers,
        })
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  if (loading) {
    return (
      <div className={`${compKey}__loading`}>
        <Spinner />
        <p>Loading plugin...</p>
      </div>
    )
  }

  return (
    <div className={compKey}>
      <HelloWorld 
        figmaSelectionCount={figmaSelectionCount} 
        figmaSelectionTypes={figmaSelectionTypes} 
      />
    </div>
  )
}

export default App
