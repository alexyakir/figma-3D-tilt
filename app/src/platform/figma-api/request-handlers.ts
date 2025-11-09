import type { PluginRequest, PluginResponse } from "../../shared/messages"

function createErrorResponse(error: unknown, requestType?: string): PluginResponse {
  const errorMessage = error instanceof Error ? error.message : String(error)
  return {
    type: "error",
    requestType,
    error: errorMessage,
  }
}

async function handleGetFigmaSelectionInfo(): Promise<PluginResponse> {
  const figmaSelection = figma.currentPage.selection
  return {
    type: "ok",
    requestType: "get-figma-selection-info",
    data: {
      count: figmaSelection.length,
      types: figmaSelection.map((node) => node.type),
    },
  }
}

async function handleShowFigmaNotification(request: PluginRequest): Promise<PluginResponse> {
  if (request.type !== "show-figma-notification") {
    return createErrorResponse("Invalid request type")
  }
  // Show notification in Figma UI
  figma.notify(request.payload.message)
  return { type: "ok", requestType: "show-figma-notification" }
}

export const pluginRequestHandlers = {
  "get-figma-selection-info": handleGetFigmaSelectionInfo,
  "show-figma-notification": handleShowFigmaNotification,
} as const

export { createErrorResponse }
