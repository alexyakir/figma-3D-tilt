import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { TiltViewer } from "./components/TiltViewer"
import type { SerializableFigmaNodesNotification } from "../shared/messages"
import type { SerializableFigmaNode } from "../shared/types/serializable-figma-node"
import { compKey } from "./comp-key"
import "./app.scss"

function App() {
  const [loading, setLoading] = useState(true)
  const [figmaNodes, setFigmaNodes] = useState<SerializableFigmaNode[]>([])

  useEffect(() => {
    setTimeout(() => setLoading(false), 500)

    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage
      
      // Handle serializable Figma nodes notification (built from Figma selection)
      if (msg?.type === "serializable-figma-nodes") {
        const notification = msg as SerializableFigmaNodesNotification
        const serializableNodes = notification.payload.nodes
        
        setFigmaNodes(serializableNodes)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  const handleFocusedFigmaNodeChange = (_figmaNodeId: string | null) => {
    // Focus state is managed by TiltViewer component
    // Placeholder for future features (e.g., showing info panel for focused node)
  }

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
      <TiltViewer 
        figmaNodes={figmaNodes} 
        onFocusedFigmaNodeChange={handleFocusedFigmaNodeChange}
      />
    </div>
  )
}

export default App
