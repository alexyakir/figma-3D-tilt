import { useState, useEffect } from "react"
import { Spinner } from "./components/shadcn/spinner"
import { HelloWorld } from "./components/HelloWorld/hello-world"
import type { SelectionChangedNotification } from "../shared/messages"
import { compKey } from "./comp-key"
import "./app.scss"

function App() {
  const [loading, setLoading] = useState(true)
  const [selectionCount, setSelectionCount] = useState(0)
  const [selectionTypes, setSelectionTypes] = useState<string[]>([])

  useEffect(() => {
    // Simulate initial load
    setTimeout(() => setLoading(false), 500)

    // Listen for selection changes
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data.pluginMessage
      if (msg?.type === "selection-changed") {
        const notification = msg as SelectionChangedNotification
        setSelectionCount(notification.payload.count)
        setSelectionTypes(notification.payload.types)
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
      <HelloWorld selectionCount={selectionCount} selectionTypes={selectionTypes} />
    </div>
  )
}

export default App
