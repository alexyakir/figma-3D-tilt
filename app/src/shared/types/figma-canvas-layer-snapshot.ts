/**
 * Snapshot of a layer that originates from the Figma canvas.
 * The data is flattened so that it can be safely passed between the plugin sandbox
 * and the iframe-based viewer without leaking environment-specific objects.
 */
export interface FigmaCanvasLayerSnapshot {
  /** Unique identifier assigned by Figma for the canvas layer */
  figmaCanvasNodeId: string

  /** Visible label displayed in the native Figma layers panel */
  figmaCanvasLayerName: string

  /** Identifier of the top-level frame selected inside the Figma canvas */
  selectedRootFigmaCanvasNodeId: string

  /** Raw node type reported by the Figma canvas API (FRAME, GROUP, etc.) */
  figmaCanvasNodeType: string

  /** Absolute canvas bounds expressed in Figma coordinate space */
  absoluteFigmaCanvasBounds: {
    x: number
    y: number
    width: number
    height: number
  }

  /** Whether the layer is visible within the Figma canvas (respects ancestor visibility) */
  isVisibleOnFigmaCanvas: boolean

  /** Identifier of the immediate parent layer on the Figma canvas, if any */
  parentFigmaCanvasLayerId: string | null

  /** Child identifiers for downstream traversal inside the plugin environment */
  childFigmaCanvasLayerIds: string[]

  /** Paint order index within the parent container (0 = back, higher = front) */
  paintOrderIndexWithinFigmaParent: number

  /** Derived depth in 3D viewer space expressed in Three.js units */
  computedPluginSceneDepthIn3DUnits: number
}

/**
 * ⚙️ DEPTH SPACING CONTROL
 * 
 * Spacing between hierarchical generations when mapped into the Three.js scene.
 * Increase this value to spread layers further apart vertically (more dramatic depth effect).
 * Decrease to pack layers closer together (more compact view).
 * 
 * Current: 10 units per hierarchy level
 */
export const HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS = 10

/**
 * Additional spacing that separates siblings sharing the same hierarchy level.
 * This creates slight Z-offset between layers at the same nesting depth.
 * 
 * Current: 2 units per sibling
 */
export const PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS = 2

