/**
 * Represents a single Figma layer as serializable data.
 * Source of truth for 3D visualization.
 * 
 * Uses flat list structure with parent/child references for simple serialization
 * across platform/UI boundary.
 */
export interface Layer {
  id: string
  name: string
  type: NodeType
  bounds: Rect
  visible: boolean
  parentId: string | null
  childrenIds: string[]
  paintOrder: number
  depth: number
}

/**
 * Spacing between paint order levels in 3D space.
 */
export const DEPTH_STEP = 10
