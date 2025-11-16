import type { FigmaLayer } from "./types/figma-layer"

// Notifications from Platform → UI
export type SelectionChangedNotification = {
  type: "selection-changed"
  payload: { count: number; types: string[] }
}

export type LayersNotification = {
  type: "layers"
  payload: {
    layers: FigmaLayer[]
    selectedRootIds: string[]
  }
}

export type ProjectorImageNotification = {
  type: "projector-image"
  payload: {
    bytes?: Uint8Array
    url?: string
    width?: number
    height?: number
  }
}

export type PluginNotification =
  | SelectionChangedNotification
  | LayersNotification
  | ProjectorImageNotification

// Note: Request/Response types removed - UI currently only receives notifications
// If UI needs to send requests in the future, add request types here
