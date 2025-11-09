import type { Layer } from "./types/layer"

// Request from UI → Platform
export type GetFigmaSelectionInfoRequest = { 
  type: "get-figma-selection-info" 
}

export type ShowFigmaNotificationRequest = {
  type: "show-figma-notification"
  payload: { message: string }
}

export type PluginRequest = GetFigmaSelectionInfoRequest | ShowFigmaNotificationRequest

// Response from Platform → UI
export type PluginOk = { type: "ok"; requestType: string; data?: unknown }
export type PluginError = { type: "error"; requestType?: string; error: string }
export type PluginResponse = PluginOk | PluginError

// Notifications from Platform → UI
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: { count: number; types: string[] }
}

export type FigmaLayerTreeNotification = {
  type: "figma-layer-tree"
  payload: { figmaLayers: Layer[]; rootId: string | null }
}

export type PluginNotification = FigmaSelectionChangedNotification | FigmaLayerTreeNotification
