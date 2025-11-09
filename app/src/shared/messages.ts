import type { SerializableFigmaNode } from "./types/serializable-figma-node"

// Notifications from Platform → UI
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: { count: number; types: string[] }
}

export type SerializableFigmaNodesNotification = {
  type: "serializable-figma-nodes"
  payload: { nodes: SerializableFigmaNode[]; rootId: string | null }
}

export type PluginNotification = FigmaSelectionChangedNotification | SerializableFigmaNodesNotification

// Note: Request/Response types removed - UI currently only receives notifications
// If UI needs to send requests in the future, add request types here
