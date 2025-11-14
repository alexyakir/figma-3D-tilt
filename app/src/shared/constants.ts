/**
 * 3D Visualization Constants
 * 
 * Pure constants used by both platform and UI contexts for 3D visualization.
 * These values define depth spacing in the Three.js scene.
 */

/**
 * Depth spacing between hierarchical generations when mapped into the Three.js scene.
 * Increase this value to spread layers further apart vertically (more dramatic depth effect).
 * Decrease to pack layers closer together (more compact view).
 * 
 * Current: 10 units per hierarchy level
 */
export const HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS = 10

/**
 * Additional spacing that separates siblings sharing the same hierarchy level.
 * This creates slight Z-offset between layers at the same nesting depth.
 * Only applied when siblings overlap and parent is not auto-layout.
 * 
 * We align the paint-order slots to the same spacing as hierarchy levels so that
 * each slot represents a discrete slab in the single elevation grid.
 */
export const PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS =
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS
