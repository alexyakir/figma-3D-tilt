import type { PluginRequest, PluginResponse } from "../../shared/messages"

function createErrorResponse(error: unknown, requestType?: string): PluginResponse {
  const errorMessage = error instanceof Error ? error.message : String(error)
  return {
    type: "error",
    requestType,
    error: errorMessage,
  }
}

async function handleGetSelectionInfo(): Promise<PluginResponse> {
  const selection = figma.currentPage.selection
  return {
    type: "ok",
    requestType: "get-selection-info",
    data: {
      count: selection.length,
      types: selection.map((node) => node.type),
    },
  }
}

async function handleShowNotification(request: PluginRequest): Promise<PluginResponse> {
  if (request.type !== "show-notification") {
    return createErrorResponse("Invalid request type")
  }
  figma.notify(request.payload.message)
  return { type: "ok", requestType: "show-notification" }
}

export const pluginRequestHandlers = {
  "get-selection-info": handleGetSelectionInfo,
  "show-notification": handleShowNotification,
} as const

export { createErrorResponse }
