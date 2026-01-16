/**
 * 3D Visualization Constants
 * 
 * Pure constants used by both platform and UI contexts for 3D visualization.
 * These values define depth spacing in the Three.js scene.
 */

/**
 * Depth spacing between hierarchical generations when mapped into the Three.js scene.
 * 
 * NOTE: In the "Smart Paint-Order Packing" model, this constant is primarily used
 * to define the unit size of a single elevation slot. Hierarchy levels no longer
 * directly multiply this value; instead, they enforce `slot > parentSlot` constraints.
 * 
 * Current: 10 units per discrete elevation slot.
 */
export const HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS = 10

/**
 * The fundamental Z-height unit for a single elevation slot.
 * 
 * In the smart packing algorithm:
 * depth = slotIndex * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS
 * 
 * Kept equal to HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS so that one "step"
 * up in the stack (whether due to hierarchy or overlapping sibling) has a consistent physical size.
 */
export const PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS =
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS

/**
 * Intro Animation Timing
 *
 * Cinematic intro sequence timing for the 3D scene reveal.
 */

/**
 * Duration (ms) to hold the collapsed view before expanding.
 * Gives users a moment to orient themselves with the flat framing.
 */
export const INTRO_HOLD_MS = 650

/**
 * Duration (ms) for the expansion animation from collapsed to 50% spacing.
 * Creates the "opening up" reveal effect of the topography.
 */
export const INTRO_EXPAND_MS = 1400
