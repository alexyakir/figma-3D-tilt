import type { FigmaLayer, FigmaLayerIconInfo } from "./types/figma-layer"

// ─── Platform → UI Notifications ─────────────────────────────────────────────

/**
 * Lightweight notification sent on every Figma selection change.
 * Contains only metadata - never triggers heavy layer tree computation.
 */
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: {
    count: number
    rootId: string | null
    rootName: string | null
    rootIconInfo: FigmaLayerIconInfo | null
  }
}

/**
 * Heavy notification sent only after explicit user request (Visualize click).
 * Contains the full serialized layer tree for 3D visualization.
 */
export type FigmaLayerTreeNotification = {
  type: "figma-layer-tree"
  payload: {
    figmaLayers: FigmaLayer[]
    visualizedRootId: string
    visualizedRootName: string
  }
}

/**
 * Skin image data for the front-face texture that shows what each Figma node looks like.
 */
export type SkinImageNotification = {
  type: "skin-image"
  payload: {
    bytes?: Uint8Array
    url?: string
    /** Root node's absoluteBoundingBox - the coordinate system used for PNG export */
    rootBounds?: { x: number; y: number; width: number; height: number }
  }
}

/**
 * Plugin → UI: Result of a shatter layer request.
 */
export type ShatterResultNotification = {
  type: "shatter-result"
  payload: {
    status: "success" | "rejected"
    figmaLayerId: string
    reason?: "inside-instance" | "not-rendering" | "not-in-structure" | "node-unavailable"
  }
}

/**
 * Plugin → UI: Persisted user preference for whether to hide the multi-select hint toast.
 */
export type HintsEnabledNotification = {
  type: "hints-enabled"
  payload: {
    enabled: boolean
  }
}

/**
 * Plugin → UI: Persisted user preference for glass effect rendering.
 */
export type GlassEnabledNotification = {
  type: "glass-enabled"
  payload: {
    enabled: boolean
  }
}

/**
 * Plugin → UI: Anonymous id kept in clientStorage, so one person counts once.
 */
export type PluginVisitorNotification = {
  type: "plugin-visitor"
  payload: {
    visitorId: string
  }
}

export type PluginNotification =
  | FigmaSelectionChangedNotification
  | FigmaLayerTreeNotification
  | SkinImageNotification
  | ShatterResultNotification
  | HintsEnabledNotification
  | GlassEnabledNotification
  | PluginVisitorNotification

// ─── UI → Platform Requests ──────────────────────────────────────────────────

/**
 * Handshake signal sent when UI iframe mounts.
 * Platform responds with current selection state.
 */
export type UiReadyRequest = {
  type: "ui-ready"
}

/**
 * Triggers heavy serializeSelection() computation.
 * Only sent when user explicitly clicks "Visualize".
 */
export type FigmaComputeLayersRequest = {
  type: "compute-layers"
}

/**
 * Select a specific layer in Figma canvas.
 * Only valid when TiltViewer is active and layer is within cached structure.
 */
export type FigmaSelectLayerRequest = {
  type: "select-layer"
  payload: { figmaLayerId: string }
}

/**
 * Select multiple layers in Figma canvas.
 * Only valid when TiltViewer is active and layers are within cached structure.
 */
export type FigmaSelectLayersRequest = {
  type: "select-layers"
  payload: { figmaLayerIds: string[] }
}

/**
 * Sync viewer state to platform (for optimization decisions).
 */
export type PluginViewerStateRequest = {
  type: "tilt-viewer-state"
  payload: { isRendering3D: boolean }
}

/**
 * Reset visualization state and clear caches.
 * Sent when user clicks Clear (X) to exit visualization.
 */
export type FigmaClearSceneRequest = {
  type: "clear-scene"
}

/**
 * UI → Plugin: Request to shatter (ungroup or remove) a layer.
 */
export type ShatterLayerRequest = {
  type: "shatter-layer"
  payload: {
    figmaLayerId: string
    intent: "ungroup" | "remove"
  }
}

/**
 * UI → Plugin: Persist a user preference for enabling/disabling hints.
 */
export type SetHintsEnabledRequest = {
  type: "set-hints-enabled"
  payload: {
    enabled: boolean
  }
}

/**
 * UI → Plugin: Persist a user preference for enabling/disabling glass effect.
 */
export type SetGlassEnabledRequest = {
  type: "set-glass-enabled"
  payload: {
    enabled: boolean
  }
}

export type PluginRequest =
  | UiReadyRequest
  | FigmaComputeLayersRequest
  | FigmaSelectLayerRequest
  | FigmaSelectLayersRequest
  | PluginViewerStateRequest
  | FigmaClearSceneRequest
  | ShatterLayerRequest
  | SetHintsEnabledRequest
  | SetGlassEnabledRequest

