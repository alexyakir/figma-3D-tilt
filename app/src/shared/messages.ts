import type { FigmaCanvasLayerSnapshot } from "./types/figma-canvas-layer-snapshot"

// Notifications from Platform → UI
export type FigmaCanvasSelectionChangedNotification = {
  type: "figma-canvas-selection-changed"
  payload: { count: number; types: string[] }
}

export type FigmaCanvasLayerSnapshotsNotification = {
  type: "figma-canvas-layer-snapshots"
  payload: {
    figmaCanvasLayerSnapshots: FigmaCanvasLayerSnapshot[]
    selectedRootFigmaCanvasNodeIds: string[]
  }
}

export type PluginNotification =
  | FigmaCanvasSelectionChangedNotification
  | FigmaCanvasLayerSnapshotsNotification

// Note: Request/Response types removed - UI currently only receives notifications
// If UI needs to send requests in the future, add request types here
