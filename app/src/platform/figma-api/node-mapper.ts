import type { FigmaLayer, FigmaLayerIconInfo, SerializedColor } from "../../shared/types/figma-layer"
import {
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
  PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS,
} from "../../shared/constants"

/**
 * SERIALIZATION BOUNDARY: Figma Native Types → Transferable Data
 * 
 * This file converts Figma's native SceneNode objects (with methods and complex state)
 * into plain FigmaLayer objects (primitives only) that can cross the plugin/UI boundary.
 * 
 * NAMING CONVENTION:
 * - figmaNode → SceneNode type (Figma's native API objects with methods)
 * - layer → FigmaLayer type (our serialized plain objects)
 * 
 * WHY THIS EXISTS:
 * - Platform (sandbox) has SceneNode objects but UI (iframe) cannot access them
 * - postMessage only accepts JSON-serializable data (no methods, no circular refs)
 * - We extract just the properties needed for 3D visualization
 */

/**
 * Maximum tree depth to prevent performance issues with deeply nested structures.
 */
const MAX_TREE_DEPTH = 1000

type SerializableRect = FigmaLayer["bounds"]

function toSerializableRect(rect: Rect): SerializableRect {
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  }
}

function intersectRects(rectA: Rect, rectB: Rect): Rect | null {
  const x1 = Math.max(rectA.x, rectB.x)
  const y1 = Math.max(rectA.y, rectB.y)
  const x2 = Math.min(rectA.x + rectA.width, rectB.x + rectB.width)
  const y2 = Math.min(rectA.y + rectA.height, rectB.y + rectB.height)

  const width = x2 - x1
  const height = y2 - y1

  if (width <= 0 || height <= 0) {
    return null
  }

  return { x: x1, y: y1, width, height }
}

/**
 * Extracts bounds from a Figma node.
 * Uses absoluteBoundingBox with fallback to absoluteRenderBounds.
 * Returns null if no bounds are available.
 * 
 * Returns Figma's Rect type directly (serializable).
 */
function extractBounds(figmaNode: SceneNode): Rect | null {
  // Try absoluteBoundingBox first (already a Rect)
  if (figmaNode.absoluteBoundingBox) {
    return figmaNode.absoluteBoundingBox
  }

  // Fallback to absoluteRenderBounds if available (also a Rect)
  if ("absoluteRenderBounds" in figmaNode && figmaNode.absoluteRenderBounds) {
    return figmaNode.absoluteRenderBounds
  }

  return null
}

/**
 * Checks if a Figma node has children (is a container type).
 */
function hasChildren(figmaNode: SceneNode): figmaNode is SceneNode & ChildrenMixin {
  return "children" in figmaNode && Array.isArray(figmaNode.children)
}

/**
 * Extracts bounds for overlap detection.
 * 
 * Uses absoluteBoundingBox (the layer's frame) rather than absoluteRenderBounds
 * (just the rendered content). This is important for TEXT nodes where
 * absoluteRenderBounds only covers the visible glyphs, which can be much smaller
 * than the text frame and cause overlap detection to fail.
 * 
 * For robust overlap detection, we want to know if the layer's FRAME overlaps,
 * not just if the rendered pixels overlap.
 */
function extractRenderBounds(figmaNode: SceneNode): Rect | null {
  // Use absoluteBoundingBox (the layer's frame) for overlap detection
  // This catches overlaps even when rendered content (e.g., text glyphs) is smaller
  if (figmaNode.absoluteBoundingBox) {
    return figmaNode.absoluteBoundingBox
  }

  // Fallback to absoluteRenderBounds if absoluteBoundingBox is not available
  if ("absoluteRenderBounds" in figmaNode && figmaNode.absoluteRenderBounds) {
    return figmaNode.absoluteRenderBounds
  }

  return null
}

function nodeSupportsFills(figmaNode: SceneNode): figmaNode is SceneNode & GeometryMixin {
  return "fills" in figmaNode
}

function nodeSupportsStrokes(figmaNode: SceneNode): figmaNode is SceneNode & GeometryMixin {
  return "strokes" in figmaNode
}

function nodeClipsContent(figmaNode: SceneNode): boolean {
  return "clipsContent" in figmaNode && figmaNode.clipsContent === true
}

/**
 * Converts a Figma paint color to a serializable color object.
 * Handles opacity extraction and normalization.
 */
function serializePaintColor(paint: { color: RGB; opacity?: number }): SerializedColor {
  const opacity = typeof paint.opacity === "number" ? paint.opacity : 1
  return {
    r: paint.color.r,
    g: paint.color.g,
    b: paint.color.b,
    a: opacity,
  }
}

function extractFigmaFillData(figmaNode: SceneNode): {
  baseColor: SerializedColor | null
  figmaFillKind: FigmaLayer["figmaFillKind"]
  figmaSolidFillColor: SerializedColor | null
} {
  if (!nodeSupportsFills(figmaNode)) {
    return { baseColor: null, figmaFillKind: "none", figmaSolidFillColor: null }
  }

  const fills = figmaNode.fills
  if (!Array.isArray(fills)) {
    return { baseColor: null, figmaFillKind: "none", figmaSolidFillColor: null }
  }

  let baseColor: SerializedColor | null = null
  let visibleSolidFillColor: SerializedColor | null = null
  let visibleSolidFillCount = 0
  let hasVisibleImageFill = false
  let hasVisibleOtherFill = false

  for (let index = fills.length - 1; index >= 0; index -= 1) {
    const paint = fills[index]
    if (paint.visible === false) {
      continue
    }

    if (paint.type === "SOLID" && paint.color) {
      const solidColor = serializePaintColor(paint)

      if (!baseColor) {
        baseColor = solidColor
      }

      visibleSolidFillCount += 1
      visibleSolidFillColor = visibleSolidFillCount === 1 ? solidColor : null
      continue
    }

    if (paint.type === "IMAGE") {
      hasVisibleImageFill = true
      continue
    }

    hasVisibleOtherFill = true
  }

  const hasVisibleSolidFill = visibleSolidFillCount > 0
  let figmaFillKind: FigmaLayer["figmaFillKind"] = "none"

  if (hasVisibleSolidFill || hasVisibleImageFill || hasVisibleOtherFill) {
    if (hasVisibleSolidFill && !hasVisibleImageFill && !hasVisibleOtherFill && visibleSolidFillCount === 1) {
      figmaFillKind = "solid"
    } else if (!hasVisibleSolidFill && hasVisibleImageFill && !hasVisibleOtherFill) {
      figmaFillKind = "image"
    } else if (!hasVisibleSolidFill && !hasVisibleImageFill && hasVisibleOtherFill) {
      figmaFillKind = "other"
    } else {
      figmaFillKind = "mixed"
    }
  }

  const figmaSolidFillColor = figmaFillKind === "solid" ? visibleSolidFillColor : null

  return { baseColor, figmaFillKind, figmaSolidFillColor }
}

function extractFigmaStrokeData(figmaNode: SceneNode): {
  figmaStrokeKind: FigmaLayer["figmaStrokeKind"]
  figmaSolidStrokeColor: SerializedColor | null
  figmaStrokeWeight: number | null
} {
  const figmaStrokeWeight =
    "strokeWeight" in figmaNode && typeof (figmaNode as SceneNode & { strokeWeight: unknown }).strokeWeight === "number"
      ? (figmaNode as SceneNode & { strokeWeight: number }).strokeWeight
      : null

  if (!nodeSupportsStrokes(figmaNode)) {
    return { figmaStrokeKind: "none", figmaSolidStrokeColor: null, figmaStrokeWeight }
  }

  const strokes = figmaNode.strokes
  if (!Array.isArray(strokes)) {
    return { figmaStrokeKind: "none", figmaSolidStrokeColor: null, figmaStrokeWeight }
  }

  // If stroke weight is 0, strokes have no visual impact even if paints exist.
  if (typeof figmaStrokeWeight === "number" && figmaStrokeWeight <= 0) {
    return { figmaStrokeKind: "none", figmaSolidStrokeColor: null, figmaStrokeWeight }
  }

  let visibleSolidStrokeColor: SerializedColor | null = null
  let visibleSolidStrokeCount = 0
  let hasVisibleOtherStroke = false
  let visibleStrokeCount = 0

  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const paint = strokes[index]
    if (paint.visible === false) {
      continue
    }

    visibleStrokeCount += 1

    if (paint.type === "SOLID" && paint.color) {
      const solidColor = serializePaintColor(paint)

      visibleSolidStrokeCount += 1
      visibleSolidStrokeColor = visibleSolidStrokeCount === 1 ? solidColor : null
      continue
    }

    hasVisibleOtherStroke = true
  }

  let figmaStrokeKind: FigmaLayer["figmaStrokeKind"] = "none"
  if (visibleStrokeCount > 0) {
    const hasOnlySingleSolidStroke = visibleSolidStrokeCount === 1 && !hasVisibleOtherStroke && visibleStrokeCount === 1
    figmaStrokeKind = hasOnlySingleSolidStroke ? "solid" : "mixed"
  }

  const figmaSolidStrokeColor = figmaStrokeKind === "solid" ? visibleSolidStrokeColor : null

  return { figmaStrokeKind, figmaSolidStrokeColor, figmaStrokeWeight }
}

function extractFigmaBlendAndOpacity(figmaNode: SceneNode): {
  figmaOpacity: number
  figmaBlendMode: string | null
} {
  const figmaOpacity =
    "opacity" in figmaNode && typeof (figmaNode as SceneNode & { opacity: unknown }).opacity === "number"
      ? (figmaNode as SceneNode & { opacity: number }).opacity
      : 1

  const figmaBlendMode =
    "blendMode" in figmaNode
      ? String((figmaNode as SceneNode & { blendMode: unknown }).blendMode)
      : null

  return { figmaOpacity, figmaBlendMode }
}

function extractFigmaConstraints(figmaNode: SceneNode): {
  figmaConstraintsHorizontal: string | null
  figmaConstraintsVertical: string | null
} {
  if (!("constraints" in figmaNode)) {
    return { figmaConstraintsHorizontal: null, figmaConstraintsVertical: null }
  }

  const rawConstraints = (figmaNode as SceneNode & { constraints: unknown }).constraints as
    | { horizontal?: unknown; vertical?: unknown }
    | undefined

  const figmaConstraintsHorizontal =
    rawConstraints && typeof rawConstraints.horizontal === "string" ? rawConstraints.horizontal : null
  const figmaConstraintsVertical =
    rawConstraints && typeof rawConstraints.vertical === "string" ? rawConstraints.vertical : null

  return { figmaConstraintsHorizontal, figmaConstraintsVertical }
}

function extractFigmaEffectSummary(figmaNode: SceneNode): {
  figmaHasGlassEffect: boolean
  figmaGlassEffectBackgroundBlurRadius: number | null
  figmaHasOtherEffects: boolean
  figmaEffectsSignature: string | null
} {
  if (!("effects" in figmaNode)) {
    return {
      figmaHasGlassEffect: false,
      figmaGlassEffectBackgroundBlurRadius: null,
      figmaHasOtherEffects: false,
      figmaEffectsSignature: null,
    }
  }

  const effects = (figmaNode as SceneNode & { effects: unknown }).effects
  if (!Array.isArray(effects)) {
    return {
      figmaHasGlassEffect: false,
      figmaGlassEffectBackgroundBlurRadius: null,
      figmaHasOtherEffects: false,
      figmaEffectsSignature: null,
    }
  }

  // Background blur is the "glass" effect: visually meaningful even without fill/stroke.
  let figmaHasGlassEffect = false
  let figmaGlassEffectBackgroundBlurRadius: number | null = null
  let figmaHasOtherEffects = false

  const normalizedVisibleEffects: Array<Record<string, unknown>> = []

  for (const effect of effects as Array<{ type?: unknown; visible?: unknown; radius?: unknown }>) {
    if (effect && effect.visible === false) {
      continue
    }

    const type = typeof effect?.type === "string" ? effect.type : null
    if (!type) {
      continue
    }

    // Normalize a stable subset of effect properties for strict sameness checks.
    // (We intentionally keep this minimal+deterministic to avoid false positives.)
    const normalized: Record<string, unknown> = { type, visible: true }
    if ("radius" in effect && typeof (effect as { radius?: unknown }).radius === "number") {
      normalized.radius = (effect as { radius: number }).radius
    }
    if ("spread" in effect && typeof (effect as { spread?: unknown }).spread === "number") {
      normalized.spread = (effect as { spread: number }).spread
    }
    if ("blendMode" in effect && typeof (effect as { blendMode?: unknown }).blendMode === "string") {
      normalized.blendMode = (effect as { blendMode: string }).blendMode
    }
    if ("showShadowBehindNode" in effect && typeof (effect as { showShadowBehindNode?: unknown }).showShadowBehindNode === "boolean") {
      normalized.showShadowBehindNode = (effect as { showShadowBehindNode: boolean }).showShadowBehindNode
    }
    if ("offset" in effect) {
      const offset = (effect as { offset?: unknown }).offset as { x?: unknown; y?: unknown } | undefined
      if (offset && typeof offset.x === "number" && typeof offset.y === "number") {
        normalized.offset = { x: offset.x, y: offset.y }
      }
    }
    if ("color" in effect) {
      const color = (effect as { color?: unknown }).color as { r?: unknown; g?: unknown; b?: unknown; a?: unknown } | undefined
      if (
        color &&
        typeof color.r === "number" &&
        typeof color.g === "number" &&
        typeof color.b === "number" &&
        typeof color.a === "number"
      ) {
        normalized.color = { r: color.r, g: color.g, b: color.b, a: color.a }
      }
    }
    normalizedVisibleEffects.push(normalized)

    if (type === "BACKGROUND_BLUR") {
      figmaHasGlassEffect = true
      if (typeof effect.radius === "number") {
        // If multiple background blurs exist, we conservatively refuse to treat it as a simple signature
        // and let equivalence checks fail (radius will remain null).
        figmaGlassEffectBackgroundBlurRadius =
          figmaGlassEffectBackgroundBlurRadius === null ? effect.radius : null
      }
    } else {
      figmaHasOtherEffects = true
    }
  }

  const figmaEffectsSignature =
    normalizedVisibleEffects.length > 0 ? JSON.stringify(normalizedVisibleEffects) : null

  return { figmaHasGlassEffect, figmaGlassEffectBackgroundBlurRadius, figmaHasOtherEffects, figmaEffectsSignature }
}

// ─── Icon Mapping Property Extractors ────────────────────────────────────────

function extractBooleanOperation(figmaNode: SceneNode): FigmaLayer['booleanOperation'] {
  if (figmaNode.type !== 'BOOLEAN_OPERATION') return null
  const boolNode = figmaNode as BooleanOperationNode
  return boolNode.booleanOperation
}

function extractLayoutMode(figmaNode: SceneNode): FigmaLayer['layoutMode'] {
  if (!('layoutMode' in figmaNode)) return null
  const mode = (figmaNode as FrameNode).layoutMode
  // Only HORIZONTAL and VERTICAL have icon mappings; NONE and GRID return null
  if (mode === 'HORIZONTAL' || mode === 'VERTICAL') return mode
  return null
}

function extractLayoutWrap(figmaNode: SceneNode): boolean {
  if (!('layoutWrap' in figmaNode)) return false
  return (figmaNode as FrameNode).layoutWrap === 'WRAP'
}

function extractCounterAxisAlign(figmaNode: SceneNode): FigmaLayer['counterAxisAlign'] {
  if (!('counterAxisAlignItems' in figmaNode)) return null
  const align = (figmaNode as FrameNode).counterAxisAlignItems
  // BASELINE only applies to horizontal layouts, treat as MIN for icon purposes
  return align === 'BASELINE' ? 'MIN' : align
}

function extractIsMask(figmaNode: SceneNode): boolean {
  return 'isMask' in figmaNode && (figmaNode as SceneNode & { isMask: boolean }).isMask === true
}

function extractHasImageFill(figmaNode: SceneNode): boolean {
  if (!nodeSupportsFills(figmaNode)) return false
  const fills = figmaNode.fills
  if (!Array.isArray(fills)) return false
  return fills.some(paint => paint.type === 'IMAGE' && paint.visible !== false)
}

export function extractLayerIconInfo(figmaNode: SceneNode): FigmaLayerIconInfo {
  const parentType =
    "parent" in figmaNode && figmaNode.parent && "type" in figmaNode.parent
      ? (figmaNode.parent as BaseNode & { type: string }).type
      : null

  return {
    type: figmaNode.type,
    booleanOperation: extractBooleanOperation(figmaNode),
    layoutMode: extractLayoutMode(figmaNode),
    layoutWrap: extractLayoutWrap(figmaNode),
    counterAxisAlign: extractCounterAxisAlign(figmaNode),
    isMask: extractIsMask(figmaNode),
    hasImageFill: extractHasImageFill(figmaNode),
    layoutPositioning:
      "layoutPositioning" in figmaNode
        ? (figmaNode as SceneNode & { layoutPositioning: "AUTO" | "ABSOLUTE" }).layoutPositioning
        : "AUTO",
    parentType,
  }
}

/**
 * Checks if two rectangular bounds overlap.
 */
function boundsOverlap(
  bounds1: { x: number; y: number; width: number; height: number },
  bounds2: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    bounds1.x < bounds2.x + bounds2.width &&
    bounds1.x + bounds1.width > bounds2.x &&
    bounds1.y < bounds2.y + bounds2.height &&
    bounds1.y + bounds1.height > bounds2.y
  )
}

/**
 * Checks if a Figma node is inside an INSTANCE by walking up the parent chain.
 * Returns true if any ancestor (up to PAGE) is an INSTANCE node.
 *
 * Layers inside instances cannot be modified (ungrouped/removed) via Figma API.
 */
function isNodeInsideInstance(figmaNode: SceneNode): boolean {
  let current: BaseNode | null = figmaNode.parent
  while (current && current.type !== "PAGE") {
    if (current.type === "INSTANCE") {
      return true
    }
    current = current.parent
  }
  return false
}

/**
 * Determines if a Figma node is ABSOLUTE positioned.
 *
 * Only trusts Figma's native layoutPositioning property - the single source of truth.
 * No heuristics or naming conventions; users control positioning via Figma's UI.
 */
function isAbsolutePositioned(figmaNode: SceneNode): boolean {
  // layoutPositioning is from AutoLayoutChildrenMixin - available on children of auto-layout frames
  if ("layoutPositioning" in figmaNode) {
    const node = figmaNode as SceneNode & { layoutPositioning: "AUTO" | "ABSOLUTE" }
    return node.layoutPositioning === "ABSOLUTE"
  }
  return false
}

/**
 * Converts a Figma SceneNode to serializable FigmaLayer data.
 * 
 * INPUT: figmaNode (SceneNode) - Figma's native object with methods
 * OUTPUT: layer (FigmaLayer) - Plain object ready for postMessage
 * 
 * Does not process children - use buildLayerTree for full traversal.
 */
function serializeLayer(
  figmaNode: SceneNode,
  parentId: string | null,
  parentType: string | null,
  rootId: string,
  paintOrder: number,
  depth: number,
  bounds: Rect,
  visibleBoundsRect: Rect,
  floatingAncestorId: string | null
): FigmaLayer | null {
  // Skip invisible layers
  if (!figmaNode.visible) {
    return null
  }

  // Extract render bounds for accurate visual overlap detection
  const renderBounds = extractRenderBounds(figmaNode) || bounds
  const clippedRenderBounds =
    intersectRects(renderBounds, visibleBoundsRect) ?? renderBounds

  // Collect child IDs if node has children
  const childIds = hasChildren(figmaNode)
    ? figmaNode.children.map((child) => child.id)
    : []

  // Extract layout positioning
  const layoutPositioning: "AUTO" | "ABSOLUTE" = isAbsolutePositioned(figmaNode) ? "ABSOLUTE" : "AUTO"

  const { baseColor, figmaFillKind, figmaSolidFillColor } = extractFigmaFillData(figmaNode)
  const { figmaStrokeKind, figmaSolidStrokeColor, figmaStrokeWeight } = extractFigmaStrokeData(figmaNode)
  const { figmaOpacity, figmaBlendMode } = extractFigmaBlendAndOpacity(figmaNode)
  const { figmaHasGlassEffect, figmaGlassEffectBackgroundBlurRadius, figmaHasOtherEffects, figmaEffectsSignature } =
    extractFigmaEffectSummary(figmaNode)
  const { figmaConstraintsHorizontal, figmaConstraintsVertical } = extractFigmaConstraints(figmaNode)
  const layoutMode = extractLayoutMode(figmaNode)
  const layoutWrap = extractLayoutWrap(figmaNode)
  const counterAxisAlign = extractCounterAxisAlign(figmaNode)
  const isMask = extractIsMask(figmaNode)
  const hasImageFill = extractHasImageFill(figmaNode)
  const autoLayoutFrameNode = layoutMode !== null ? (figmaNode as FrameNode) : null
  const autoLayoutChildGrow =
    "layoutGrow" in figmaNode ? (figmaNode as SceneNode & AutoLayoutChildrenMixin).layoutGrow : null
  const autoLayoutChildAlign =
    "layoutAlign" in figmaNode ? (figmaNode as SceneNode & AutoLayoutChildrenMixin).layoutAlign : null

  return {
    id: figmaNode.id,
    name: figmaNode.name,
    rootId: rootId,
    type: figmaNode.type,
    bounds: toSerializableRect(bounds),
    visibleBounds: toSerializableRect(visibleBoundsRect),
    renderBounds: toSerializableRect(clippedRenderBounds),
    isVisible: figmaNode.visible,
    parentId: parentId,
    childIds,
    paintOrder: paintOrder,
    layoutPositioning,
    floatingAncestorId,
    depth: depth,
    baseColor,
    figmaFillKind,
    figmaSolidFillColor,
    figmaStrokeKind,
    figmaSolidStrokeColor,
    figmaStrokeWeight,
    figmaOpacity,
    figmaBlendMode,
    figmaHasGlassEffect,
    figmaGlassEffectBackgroundBlurRadius,
    figmaHasOtherEffects,
    figmaEffectsSignature,
    figmaConstraintsHorizontal,
    figmaConstraintsVertical,
    clipsContent: nodeClipsContent(figmaNode),
    autoLayoutPaddingTop: autoLayoutFrameNode ? autoLayoutFrameNode.paddingTop : null,
    autoLayoutPaddingRight: autoLayoutFrameNode ? autoLayoutFrameNode.paddingRight : null,
    autoLayoutPaddingBottom: autoLayoutFrameNode ? autoLayoutFrameNode.paddingBottom : null,
    autoLayoutPaddingLeft: autoLayoutFrameNode ? autoLayoutFrameNode.paddingLeft : null,
    autoLayoutItemSpacing: autoLayoutFrameNode ? autoLayoutFrameNode.itemSpacing : null,
    autoLayoutPrimaryAxisAlignItems: autoLayoutFrameNode ? autoLayoutFrameNode.primaryAxisAlignItems : null,
    autoLayoutCounterAxisAlignItems: autoLayoutFrameNode ? autoLayoutFrameNode.counterAxisAlignItems : null,
    autoLayoutPrimaryAxisSizingMode: autoLayoutFrameNode ? autoLayoutFrameNode.primaryAxisSizingMode : null,
    autoLayoutCounterAxisSizingMode: autoLayoutFrameNode ? autoLayoutFrameNode.counterAxisSizingMode : null,
    autoLayoutChildGrow,
    autoLayoutChildAlign,
    // Icon mapping properties
    booleanOperation: extractBooleanOperation(figmaNode),
    layoutMode,
    layoutWrap,
    counterAxisAlign,
    isMask,
    hasImageFill,
    parentType,
    isInsideInstance: isNodeInsideInstance(figmaNode),
  }
}

/**
 * Recursively builds a flat array of serialized layer data from a Figma node tree.
 * Preserves parent-child relationships and paint order.
 * Calculates depth based on hierarchy level to maintain clear separation between generations.
 * Tracks "floating subtrees" - ABSOLUTE layers and their descendants.
 *
 * INPUT: rootFigmaNode (SceneNode) - Usually from figma.currentPage.selection
 * OUTPUT: Array of FigmaLayer objects (serialized, ready for UI)
 * 
 * @returns Array of FigmaLayer objects in depth-first order
 */
export function buildLayerTree(
  rootFigmaNode: SceneNode
): FigmaLayer[] {
  const result: FigmaLayer[] = []

  function traverse(
    figmaNode: SceneNode,
    parentId: string | null,
    parentType: string | null,
    rootId: string,
    paintOrder: number,
    currentLevel: number,
    ancestorClipRect: Rect | null,
    inheritedFloatingAncestorId: string | null
  ): void {
    // Check depth limit
    if (currentLevel > MAX_TREE_DEPTH) {
      console.warn(
        `Maximum tree depth (${MAX_TREE_DEPTH}) reached at node ${figmaNode.name}. Stopping traversal.`
      )
      return
    }

    // Skip invisible nodes and their children
    if (!figmaNode.visible) {
      return
    }

    // Calculate base depth for this node based on hierarchy level
    // Paint order elevation will be applied later if conditions are met
    const baseDepth = currentLevel * HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS

    // Serialize the current Figma node to transferable layer data
    const bounds = extractBounds(figmaNode)
    if (!bounds) {
      console.warn(`Layer ${figmaNode.name} (${figmaNode.id}) has no bounds, skipping`)
      return
    }

    const visibleBoundsRect = ancestorClipRect
      ? intersectRects(bounds, ancestorClipRect)
      : bounds

    if (!visibleBoundsRect) {
      return
    }

    // Determine this node's floating ancestor:
    // - If already inside a floating subtree, inherit that ancestor
    // - If this node is ABSOLUTE and not inside a floating subtree, it becomes the root
    // - Otherwise, null (normal flow)
    const isThisNodeAbsolute = isAbsolutePositioned(figmaNode)
    const floatingAncestorId = inheritedFloatingAncestorId !== null
      ? inheritedFloatingAncestorId
      : isThisNodeAbsolute
        ? figmaNode.id
        : null

    const layer = serializeLayer(
      figmaNode,
      parentId,
      parentType,
      rootId,
      paintOrder,
      baseDepth,
      bounds,
      visibleBoundsRect,
      floatingAncestorId
    )
    if (!layer) {
      return
    }

    // Add serialized layer to result
    result.push(layer)

    // Process children recursively
    const childClipRect = nodeClipsContent(figmaNode) ? visibleBoundsRect : ancestorClipRect

    if (hasChildren(figmaNode)) {
      const children = figmaNode.children

      // In auto-layout frames, ABSOLUTE children render on top of flow children.
      // Keep original order within each group.
      const flowChildren: SceneNode[] = []
      const absoluteChildren: SceneNode[] = []
      for (const child of children) {
        if (isAbsolutePositioned(child)) {
          absoluteChildren.push(child)
        } else {
          flowChildren.push(child)
        }
      }

      const orderedChildren = [...flowChildren, ...absoluteChildren]

      for (let i = 0; i < orderedChildren.length; i++) {
        const child = orderedChildren[i]
        traverse(
          child,
          figmaNode.id,
          figmaNode.type, // Pass current node's type as parentType for children
          rootId,
          i, // paintOrder (back-to-front)
          currentLevel + 1,
          childClipRect,
          floatingAncestorId // Children inherit the floating ancestor
        )
      }
    }
  }

  // Start traversal from root with depth 0, not inside any floating subtree
  traverse(rootFigmaNode, null, null, rootFigmaNode.id, 0, 0, null, null)

  // Second pass: Assign discrete elevation slots based on paint order + overlap
  applySmartPaintOrderPacking(result)

  return result
}

/**
 * Pure predicate: Should 'upper' be forced to sit on top of 'lower'?
 * 
 * Implements "Semantic Stacking" with the Floating Subtree Model:
 * 
 * 1. Permeability: Flow layers (not in any floating subtree) ignore entire floating
 *    subtrees. This allows content to "pass through" decorative overlays and state layers.
 * 
 * 2. Physical Overlap: If layers share 2D space and aren't permeable, they must stack.
 * 
 * 3. Absolute Barrier: ABSOLUTE layers float above their Flow siblings (those not in
 *    any floating subtree). This creates the expected "floating" visual effect.
 */
function shouldStack(upper: FigmaLayer, lower: FigmaLayer): boolean {
  // Rule 1: PERMEABILITY - Flow layers ignore entire floating subtrees
  // If 'upper' is in normal flow (not floating) and 'lower' belongs to a floating subtree,
  // then 'upper' can pass through - it doesn't need to stack on top.
  const upperIsFlow = upper.floatingAncestorId === null
  const lowerIsFloating = lower.floatingAncestorId !== null

  if (upperIsFlow && lowerIsFloating) {
    return false // Flow content passes through floating decorations
  }

  // Rule 2: PHYSICAL OVERLAP - Layers occupying the same space must separate
  // Only checked after permeability is ruled out
  if (boundsOverlap(upper.renderBounds, lower.renderBounds)) {
    return true
  }

  // Rule 3: ABSOLUTE BARRIER
  // ABSOLUTE layers float above Flow siblings (those grounded, not in any floating subtree).
  // This doesn't apply against other floating elements to avoid tower-building.
  const areSiblings = upper.parentId === lower.parentId
  const lowerIsGrounded = lower.floatingAncestorId === null

  if (areSiblings && upper.layoutPositioning === "ABSOLUTE" && lowerIsGrounded) {
    return true
  }

  return false
}

/**
 * Assigns discrete elevation slots using a global paint-order pass.
 * The final depth for each layer = slot * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS.
 */
function applySmartPaintOrderPacking(layers: FigmaLayer[]): void {
  if (layers.length === 0) {
    return
  }

  const slotById = new Map<string, number>()

  // Iterate layers in Paint Order (Bottom to Top)
  // Because traverse() adds them in that order (Back-to-Front traversal)
  for (let index = 0; index < layers.length; index += 1) {
    const current = layers[index]

    // Determine Base Slot (Top of Parent)
    const parentSlot = current.parentId ? slotById.get(current.parentId) : undefined
    // If root (no parent slot), start at 0. If child, start at parent + 1.
    const baseSlot = typeof parentSlot === "number" ? parentSlot + 1 : 0
    let requiredSlot = baseSlot

    // Check against all layers below it (previously processed)
    for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
      const previous = layers[previousIndex]
      const previousSlot = slotById.get(previous.id)

      if (typeof previousSlot !== "number") {
        continue
      }

      if (shouldStack(current, previous)) {
        requiredSlot = Math.max(requiredSlot, previousSlot + 1)
      }
    }

    slotById.set(current.id, requiredSlot)
  }

  for (const layer of layers) {
    const slot = slotById.get(layer.id) ?? 0
    layer.depth = slot * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS
  }
}

/**
 * Builds serialized layer data for all selected Figma nodes.
 * Each selection root maintains its own tree structure.
 * 
 * INPUT: selection (readonly SceneNode[]) - From figma.currentPage.selection
 * OUTPUT: { layers, selectedRootIds } - Serialized data ready for UI
 */
export function serializeSelection(selection: readonly SceneNode[]): {
  layers: FigmaLayer[]
  selectedRootIds: string[]
} {
  const allLayers: FigmaLayer[] = []
  const selectedRootIds: string[] = []

  selection.forEach((rootFigmaNode) => {
    const tree = buildLayerTree(rootFigmaNode)

    selectedRootIds.push(rootFigmaNode.id)
    if (tree.length === 0) {
      return
    }

    allLayers.push(...tree)
  })

  return { layers: allLayers, selectedRootIds }
}
