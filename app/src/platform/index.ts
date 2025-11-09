import ui from "../../../dist/ui.html"
import type { PluginRequest } from "../shared/messages"
import {
  initializeFigmaSelectionListener,
  notifyUIOfFigmaSelectionChange,
} from "./figma-api/selection-manager"
import { pluginRequestHandlers, createErrorResponse } from "./figma-api/request-handlers"

// Initialize plugin UI
figma.showUI(ui, { width: 400, height: 300 })

// Initialize Figma selection listener
initializeFigmaSelectionListener()

// Send initial Figma selection state
notifyUIOfFigmaSelectionChange()

// Handle UI messages
figma.ui.onmessage = async (message: PluginRequest) => {
  if (!message.type) {
    console.error("Received message without type:", message)
    return
  }

  const handler = pluginRequestHandlers[message.type]
  if (!handler) {
    figma.ui.postMessage(createErrorResponse(`Unknown message type: ${message.type}`))
    return
  }

  try {
    const response = await handler(message)
    figma.ui.postMessage(response)
  } catch (error) {
    figma.ui.postMessage(createErrorResponse(error, message.type))
  }
}
