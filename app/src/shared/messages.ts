import type { FigmaLayer } from "./types/figma-layer"

// Notifications from Platform → UI
export type SelectionChangedNotification = {
  type: "selection-changed"
  payload: {
    count: number
    types: string[]
    selectedNodeIds: string[]
  }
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

// Requests from UI → Platform
export type SelectLayerRequest = {
  type: "select-layer"
  payload: { layerId: string }
}

export type TiltViewerStateRequest = {
  type: "tilt-viewer-state"
  payload: { isRendering3D: boolean }
}

export type PluginRequest = SelectLayerRequest | TiltViewerStateRequest
