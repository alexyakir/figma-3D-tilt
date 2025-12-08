import type { FigmaLayer, SerializedColor } from "../../shared/types/figma-layer"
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
 * Checks if a Figma node is a Frame or Group with auto-layout enabled.
 * Note: Only FrameNode has layoutMode; GroupNode never has auto-layout.
 */
function isAutoLayoutContainer(figmaNode: SceneNode): boolean {
  // Only FrameNode can have auto-layout
  if (figmaNode.type !== "FRAME") {
    return false
  }
  
  // Check if FrameNode has layoutMode property
  if ("layoutMode" in figmaNode) {
    const layoutMode = (figmaNode as FrameNode).layoutMode
    return layoutMode !== "NONE"
  }
  
  return false
}

/**
 * Extracts render bounds from a Figma node for accurate visual overlap detection.
 * Uses absoluteRenderBounds if available (actual visual bounds, excludes strokes/effects), falls back to absoluteBoundingBox.
 */
function extractRenderBounds(figmaNode: SceneNode): Rect | null {
  // Prefer absoluteRenderBounds for visual overlap detection (excludes strokes/effects)
  if ("absoluteRenderBounds" in figmaNode && figmaNode.absoluteRenderBounds) {
    return figmaNode.absoluteRenderBounds
  }
  
  // Fallback to absoluteBoundingBox
  if (figmaNode.absoluteBoundingBox) {
    return figmaNode.absoluteBoundingBox
  }
  
  return null
}

function nodeSupportsFills(figmaNode: SceneNode): figmaNode is SceneNode & GeometryMixin {
  return "fills" in figmaNode
}

function nodeClipsContent(figmaNode: SceneNode): boolean {
  return "clipsContent" in figmaNode && figmaNode.clipsContent === true
}

function extractBaseColor(figmaNode: SceneNode): SerializedColor | null {
  if (!nodeSupportsFills(figmaNode)) {
    return null
  }

  const fills = figmaNode.fills
  if (!Array.isArray(fills)) {
    return null
  }

  for (let index = fills.length - 1; index >= 0; index -= 1) {
    const paint = fills[index]
    if (paint.type !== "SOLID" || paint.visible === false || !paint.color) {
      continue
    }

    const opacity = typeof paint.opacity === "number" ? paint.opacity : 1
    return {
      r: paint.color.r,
      g: paint.color.g,
      b: paint.color.b,
      a: opacity,
    }
  }

  return null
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
  rootId: string,
  paintOrder: number,
  depth: number,
  parentIsAutoLayout: boolean,
  bounds: Rect,
  visibleBoundsRect: Rect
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
    parentIsAutoLayout: parentIsAutoLayout,
    depth: depth,
    baseColor: extractBaseColor(figmaNode),
  }
}

/**
 * Recursively builds a flat array of serialized layer data from a Figma node tree.
 * Preserves parent-child relationships and paint order.
 * Calculates depth based on hierarchy level to maintain clear separation between generations.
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
    rootId: string,
    paintOrder: number,
    currentLevel: number,
    parentIsAutoLayout: boolean,
    ancestorClipRect: Rect | null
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

    const layer = serializeLayer(
      figmaNode,
      parentId,
      rootId,
      paintOrder,
      baseDepth,
      parentIsAutoLayout,
      bounds,
      visibleBoundsRect
    )
    if (!layer) {
      return
    }

    // Add serialized layer to result
    result.push(layer)

    // Check if this node is an auto-layout container for its children
    const isAutoLayout = isAutoLayoutContainer(figmaNode)

    // Process children recursively
    const childClipRect = nodeClipsContent(figmaNode) ? visibleBoundsRect : ancestorClipRect

    if (hasChildren(figmaNode)) {
      const children = figmaNode.children
      // Iterate backwards (Back-to-Front paint order)
      // So that when we pack, the "Back" layers get assigned slots first,
      // and "Front" layers stack on top of them.
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i]
        // Figma index i: 0 is Front, Length-1 is Back.
        // We want paintOrder: 0 is Back, Higher is Front.
        // So paintOrder = (children.length - 1) - i.
        const siblingPaintOrder = (children.length - 1) - i
        traverse(
          child,
          figmaNode.id,
          rootId,
          siblingPaintOrder,
          currentLevel + 1,
          isAutoLayout,
          childClipRect
        )
      }
    }
  }

  // Start traversal from root with depth 0 (root has no parent, so parentIsAutoLayout is false)
  traverse(rootFigmaNode, null, rootFigmaNode.id, 0, 0, false, null)

  // Second pass: Assign discrete elevation slots based on paint order + overlap
  applySmartPaintOrderPacking(result)

  return result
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

  for (let index = 0; index < layers.length; index += 1) {
    const current = layers[index]

    const parentSlot = current.parentId ? slotById.get(current.parentId) : undefined
    let requiredSlot = typeof parentSlot === "number" ? parentSlot + 1 : 0

    for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
      const previous = layers[previousIndex]
      const previousSlot = slotById.get(previous.id)
      if (typeof previousSlot !== "number") {
        continue
      }

      if (boundsOverlap(current.renderBounds, previous.renderBounds)) {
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
