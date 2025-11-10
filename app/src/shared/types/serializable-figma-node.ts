/**
 * SerializableFigmaNode represents a Figma node's data in a form that can be
 * transferred across the platform/UI boundary for 3D visualization.
 * 
 * This is NOT the actual Figma node object (which has methods, circular references, etc.)
 * but a plain data snapshot that can be JSON-serialized and sent via postMessage.
 * 
 * Structure uses a flat list with parent/child ID references (instead of nested objects)
 * to avoid circular references and enable efficient serialization.
 * 
 * Property types are compatible with Figma's API:
 * - type: matches node.type from Figma API (string like "FRAME", "GROUP", "RECTANGLE")
 * - bounds: matches Figma's Rect structure exactly (x, y, width, height)
 */
export interface SerializableFigmaNode {
  /** Figma node ID (unique identifier from Figma API) */
  id: string

  /** Node name as displayed in Figma layers panel */
  name: string

  /** Root node selected in Figma that this node belongs to */
  rootNodeId: string
  
  /** Figma node type (e.g. "FRAME", "GROUP", "RECTANGLE", "TEXT") */
  type: string
  
  /** Absolute bounds in Figma's coordinate space (matches Figma's Rect type) */
  bounds: {
    x: number
    y: number
    width: number
    height: number
  }
  
  /** Visibility state from Figma (false if node or any ancestor is hidden) */
  visible: boolean
  
  /** ID of parent node (null if this is a root node from selection) */
  parentId: string | null
  
  /** Array of child node IDs (empty array if node has no children) */
  childrenIds: string[]
  
  /** Paint order within parent (0 = bottom/back, higher = top/front) */
  paintOrder: number

  /** Calculated Z-position in 3D visualization space */
  depth: number
}

/**
 * Spacing between paint order levels in 3D visualization (in Three.js units).
 * Controls vertical separation between stacked nodes in the 3D scene.
 */
export const DEPTH_STEP_IN_3D_UNITS = 10

/**
 * Additional spacing to offset sibling nodes that share the same hierarchy level.
 * Keeps layers from occupying identical planes while preserving paint order intent.
 */
export const SIBLING_DEPTH_STEP_IN_3D_UNITS = 2

