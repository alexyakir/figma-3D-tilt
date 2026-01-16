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

export type FigmaFillKind = "none" | "solid" | "image" | "mixed" | "other"
export type FigmaStrokeKind = "none" | "solid" | "mixed" | "other"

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
   * Absolute position and dimensions in Figma's coordinate space before clipping.
   * Uses absoluteBoundingBox (includes strokes/effects) for positioning.
   */
  bounds: {
    x: number
    y: number
    width: number
    height: number
  }

  /**
   * Bounds after applying ancestor clip-content constraints.
   * Matches bounds when no clipping occurs, otherwise reflects the visible portion.
   */
  visibleBounds: {
    x: number
    y: number
    width: number
    height: number
  }

  /**
   * Visual render bounds for accurate overlap detection.
   * Uses absoluteRenderBounds if available (actual visual bounds, excludes strokes/effects),
   * falls back to bounds (absoluteBoundingBox). Clipped by visibleBounds for consistency.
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

  /**
   * Layout positioning of the layer.
   * "ABSOLUTE" means the layer ignores auto-layout and floats relative to the parent.
   * "AUTO" means the layer participates in the flow or the parent is not an auto-layout frame.
   */
  layoutPositioning: "AUTO" | "ABSOLUTE"

  /**
   * ID of the nearest ABSOLUTE ancestor that establishes a "floating subtree".
   * 
   * Used for semantic depth assignment:
   * - null: Layer is in normal document flow (not inside any floating subtree)
   * - string: Layer belongs to a floating subtree rooted at this ABSOLUTE ancestor
   * 
   * Flow layers ignore entire floating subtrees for stacking purposes,
   * allowing content to "pass through" floating decorations like state overlays.
   */
  floatingAncestorId: string | null

  /**
   * Computed Z-depth in 3D space (in Three.js units).
   * 
   * This value represents a discrete elevation slot in a "Smart Packing" topography:
   * - Layers are processed in paint order (back-to-front).
   * - Each layer is assigned the lowest possible slot that satisfies:
   *   1. Being above its parent (slot > parentSlot).
   *   2. Being above any previously processed layer it visually overlaps (slot > overlappingLayerSlot).
   * 
   * depth = slot * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS
   */
  depth: number

  /**
   * Dominant solid fill color extracted from Figma.
   * Null if the layer has no solid fills or relies on images/gradients/effects.
   */
  baseColor: SerializedColor | null

  figmaFillKind: FigmaFillKind

  figmaSolidFillColor: SerializedColor | null

  /**
   * Stroke appearance summary.
   * 
   * We intentionally keep this lightweight (not full stroke serialization) because it
   * only needs to answer: "does this layer manage stroke appearance?"
   */
  figmaStrokeKind: FigmaStrokeKind
  figmaSolidStrokeColor: SerializedColor | null
  figmaStrokeWeight: number | null

  /**
   * Blend/opacity summary.
   * 
   * Note: Opacity/blend mode only matter visually when the layer actually paints something
   * (fill/stroke) OR when it has a visually meaningful "glass" (background blur) effect.
   */
  figmaOpacity: number
  figmaBlendMode: string | null

  /**
   * Effects summary. We split "glass" (background blur) from other effects because
   * background blur can be visually meaningful even when the layer has no fill/stroke.
   */
  figmaHasGlassEffect: boolean
  figmaGlassEffectBackgroundBlurRadius: number | null
  figmaHasOtherEffects: boolean
  /**
   * Stable signature for visible effects, used for strict "sameness" checks.
   * Null means "no visible effects" or "unknown / not serializable in a stable way".
   */
  figmaEffectsSignature: string | null

  /**
   * Constraint summary (layout behavior on parent resize).
   *
   * We serialize constraints because shattering a wrapper changes parentage; constraints can be
   * highly intentional and can change responsive layout behavior.
   */
  figmaConstraintsHorizontal: string | null
  figmaConstraintsVertical: string | null

  clipsContent: boolean

  autoLayoutPaddingTop: number | null
  autoLayoutPaddingRight: number | null
  autoLayoutPaddingBottom: number | null
  autoLayoutPaddingLeft: number | null
  autoLayoutItemSpacing: number | null
  autoLayoutPrimaryAxisAlignItems: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN" | null
  autoLayoutCounterAxisAlignItems: "MIN" | "CENTER" | "MAX" | "BASELINE" | null
  autoLayoutPrimaryAxisSizingMode: "AUTO" | "FIXED" | null
  autoLayoutCounterAxisSizingMode: "AUTO" | "FIXED" | null
  autoLayoutChildGrow: number | null
  autoLayoutChildAlign: "INHERIT" | "STRETCH" | "MIN" | "CENTER" | "MAX" | null

  // ─── Icon Mapping Properties ───────────────────────────────────────────────

  /** Boolean operation type (only for BOOLEAN_OPERATION nodes) */
  booleanOperation: 'UNION' | 'SUBTRACT' | 'INTERSECT' | 'EXCLUDE' | null

  /** Auto-layout direction (only for frames with auto-layout enabled) */
  layoutMode: 'HORIZONTAL' | 'VERTICAL' | null

  /** True when auto-layout frame wraps content */
  layoutWrap: boolean

  /** Cross-axis alignment in auto-layout frames */
  counterAxisAlign: 'MIN' | 'CENTER' | 'MAX' | null

  /** FigmaLayer acts as a clipping mask */
  isMask: boolean

  /** FigmaLayer has an image fill */
  hasImageFill: boolean

  /** Parent figmaLayer's type (needed for variant detection) */
  parentType: string | null

  /**
   * True if this layer or any ancestor is an INSTANCE node.
   * Layers inside instances cannot be ungrouped or removed via Figma API.
   */
  isInsideInstance: boolean
}

/**
 * Minimal subset of properties needed to resolve a layer's icon in the UI.
 * This is used in lightweight selection notifications (before full layer tree is computed).
 */
export interface FigmaLayerIconInfo {
  type: FigmaLayer["type"]
  booleanOperation: FigmaLayer["booleanOperation"]
  layoutMode: FigmaLayer["layoutMode"]
  layoutWrap: FigmaLayer["layoutWrap"]
  counterAxisAlign: FigmaLayer["counterAxisAlign"]
  isMask: FigmaLayer["isMask"]
  hasImageFill: FigmaLayer["hasImageFill"]
  layoutPositioning: FigmaLayer["layoutPositioning"]
  parentType: FigmaLayer["parentType"]
}
