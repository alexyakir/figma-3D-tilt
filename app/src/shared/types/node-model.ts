/**
 * NodeModel represents a single Figma layer as serializable data.
 * This is the source of truth for the 3D visualization.
 * 
 * The model uses a flat list structure with parent/child references,
 * making it easy to serialize across the platform/UI boundary.
 * 
 * Uses Figma's built-in types where possible (Rect, NodeType)
 * to avoid redefining existing API types.
 */
export interface NodeModel {
  /** Figma node ID (unique identifier) */
  id: string
  
  /** Layer name as shown in Figma */
  name: string
  
  /** Figma node type (uses Figma API's NodeType) */
  type: NodeType
  
  /** Absolute bounds (uses Figma API's Rect type) */
  bounds: Rect
  
  /** Visibility state from Figma */
  visible: boolean
  
  /** ID of parent node (null for root) */
  parentId: string | null
  
  /** Array of child node IDs (empty for leaves) */
  childrenIds: string[]
  
  /** Sibling index (0 = bottom of stack, higher = top) */
  paintOrder: number
  
  /** Calculated z-position in 3D space */
  depth: number
}

/**
 * Depth step constant controls spacing between paint order levels.
 * This determines vertical separation in the 3D visualization.
 */
export const DEPTH_STEP = 10

