/**
 * Serialized Figma layer data for cross-context communication.
 * 
 * IMPORTANT: This is NOT a duplicate of Figma's SceneNode type!
 * 
 * WHY THIS EXISTS:
 * - Figma's native types (SceneNode, etc.) from @figma/plugin-typings contain methods
 *   and non-serializable objects that cannot cross the plugin/UI boundary
 * - We need plain objects (primitives only) for JSON serialization in message passing
 * - This type extracts only the serializable properties we need
 * 
 * PLATFORM CODE RULE:
 * - Platform code MUST use @figma/plugin-typings types (SceneNode, Rect, ChildrenMixin, etc.)
 * - Only create serialized versions like this for cross-context message passing
 * - Never recreate Figma types that already exist in @figma/plugin-typings
 * 
 * NOTE: We DO use Figma's Rect type for bounds since it's already serializable (primitives only)
 * 
 * Use dot notation for clarity: FigmaLayer.id, FigmaLayer.bounds, etc.
 */
export interface SerializedColor {
  r: number
  g: number
  b: number
  a: number
}

export interface FigmaLayer {
  /** Unique identifier assigned by Figma to this layer */
  id: string

  /** Human-readable name displayed in the Figma layers panel */
  name: string

  /** Layer type as reported by Figma API (FRAME, GROUP, RECTANGLE, etc.) */
  type: string

  /** ID of the top-level selected layer that this layer belongs to */
  rootId: string

  /** 
   * Absolute position and dimensions in Figma's coordinate space
   * Uses absoluteBoundingBox (includes strokes/effects) for positioning.
   * 
   * NOTE: We define our own bounds structure instead of using Figma's Rect type because:
   * - Rect is only available in platform context (@figma/plugin-typings)
   * - This shared type must work in both platform AND UI contexts
   * - The structure matches Figma's Rect but is context-agnostic
   */
  bounds: {
    x: number
    y: number
    width: number
    height: number
  }

  /**
   * Visual render bounds for accurate overlap detection.
   * Uses absoluteRenderBounds if available (actual visual bounds, excludes strokes/effects),
   * falls back to bounds (absoluteBoundingBox).
   */
  renderBounds: {
    x: number
    y: number
    width: number
    height: number
  }

  /** Whether this layer is visible (respects ancestor visibility) */
  isVisible: boolean

  /** ID of the immediate parent layer, or null if this is a root layer */
  parentId: string | null

  /** Array of child layer IDs for traversing the layer tree */
  childIds: string[]

  /** Stacking order within the parent (0 = back, higher = front) */
  paintOrder: number

  /** Whether the parent container uses auto-layout (affects paint order elevation) */
  parentIsAutoLayout: boolean

  /** Computed Z-depth in 3D space (in Three.js units) */
  depth: number

  /**
   * Dominant solid fill color extracted from Figma.
   * Null if the layer has no solid fills or relies on images/gradients/effects.
   */
  baseColor: SerializedColor | null
}
