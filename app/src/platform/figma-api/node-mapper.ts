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
const MAX_TREE_DEPTH = 100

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
 * Uses absoluteRenderBounds if available (actual visual bounds), falls back to absoluteBoundingBox.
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
  parentIsAutoLayout: boolean
): FigmaLayer | null {
  // Skip invisible layers
  if (!figmaNode.visible) {
    return null
  }

  // Extract bounds for positioning
  const bounds = extractBounds(figmaNode)
  if (!bounds) {
    console.warn(`Layer ${figmaNode.name} (${figmaNode.id}) has no bounds, skipping`)
    return null
  }

  // Extract render bounds for accurate visual overlap detection
  const renderBounds = extractRenderBounds(figmaNode) || bounds

  // Collect child IDs if node has children
  const childIds = hasChildren(figmaNode)
    ? figmaNode.children.map((child) => child.id)
    : []

  return {
    id: figmaNode.id,
    name: figmaNode.name,
    rootId: rootId,
    type: figmaNode.type,
    bounds: bounds,
    renderBounds: renderBounds,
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
    parentIsAutoLayout: boolean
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
    const layer = serializeLayer(
      figmaNode,
      parentId,
      rootId,
      paintOrder,
      baseDepth,
      parentIsAutoLayout
    )
    if (!layer) {
      return
    }

    // Add serialized layer to result
    result.push(layer)

    // Check if this node is an auto-layout container for its children
    const isAutoLayout = isAutoLayoutContainer(figmaNode)

    // Process children recursively
    if (hasChildren(figmaNode)) {
      figmaNode.children.forEach((child, index) => {
        traverse(child, figmaNode.id, rootId, index, currentLevel + 1, isAutoLayout)
      })
    }
  }

  // Start traversal from root with depth 0 (root has no parent, so parentIsAutoLayout is false)
  traverse(rootFigmaNode, null, rootFigmaNode.id, 0, 0, false)

  // Second pass: Apply paint order elevation for overlapping siblings in non-auto-layout containers
  applyPaintOrderElevation(result)

  return result
}

/**
 * Applies paint order elevation to siblings that overlap.
 * Only applies to children of non-auto-layout Frames or Groups.
 * Siblings without overlap remain at the same elevation.
 */
function applyPaintOrderElevation(layers: FigmaLayer[]): void {
  // Group layers by parent
  const layersByParent = new Map<string | null, FigmaLayer[]>()
  for (const layer of layers) {
    const parentId = layer.parentId
    if (!layersByParent.has(parentId)) {
      layersByParent.set(parentId, [])
    }
    layersByParent.get(parentId)!.push(layer)
  }

  // Process each parent's children
  for (const [parentId, siblings] of layersByParent) {
    // Need at least 2 siblings to have overlap
    if (siblings.length < 2) {
      continue
    }

    // Skip if parent is auto-layout (paint order doesn't affect elevation)
    if (siblings[0].parentIsAutoLayout) {
      continue
    }

    // Find the parent layer to check if it's a Frame or Group
    const parentLayer = parentId ? layers.find(l => l.id === parentId) : null
    // If parent exists in layers, it must be a Frame or Group to apply elevation
    // If parent doesn't exist (null parentId or not in selection), skip to be safe
    if (parentId === null) {
      continue
    }
    if (parentLayer && parentLayer.type !== "FRAME" && parentLayer.type !== "GROUP") {
      continue
    }
    // If parentId exists but parentLayer is null, parent is outside selection - skip
    if (parentId !== null && !parentLayer) {
      continue
    }

    const siblingsSorted = [...siblings].sort((a, b) => a.paintOrder - b.paintOrder)
    const slotAssignments = new Map<string, number>()
    let hasOverlap = false

    for (let i = 0; i < siblingsSorted.length; i++) {
      const current = siblingsSorted[i]
      const usedSlots = new Set<number>()

      for (let j = 0; j < i; j++) {
        const previous = siblingsSorted[j]
        if (!slotAssignments.has(previous.id)) {
          continue
        }

        if (boundsOverlap(current.renderBounds, previous.renderBounds)) {
          hasOverlap = true
          usedSlots.add(slotAssignments.get(previous.id) ?? 0)
        }
      }

      let slotIndex = 0
      while (usedSlots.has(slotIndex)) {
        slotIndex++
      }
      slotAssignments.set(current.id, slotIndex)
    }

    if (!hasOverlap) {
      continue
    }

    siblingsSorted.forEach((layer) => {
      const slotIndex = slotAssignments.get(layer.id) ?? 0
      const elevationOffset = slotIndex * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS

      applyElevationOffsetToSubtree(layer, layersByParent, elevationOffset)
    })

  }
}

/**
 * Applies a depth offset to the specified layer and all of its descendants.
 * Offsets are added to the current depth, preserving previously applied
 * elevations when nested overlapping groups are processed.
 */
function applyElevationOffsetToSubtree(
  rootLayer: FigmaLayer,
  layersByParent: Map<string | null, FigmaLayer[]>,
  elevationOffset: number
): void {
  if (elevationOffset === 0) {
    return
  }

  const stack: FigmaLayer[] = [rootLayer]

  while (stack.length > 0) {
    const current = stack.pop()!
    current.depth = current.depth + elevationOffset

    const children = layersByParent.get(current.id)
    if (children) {
      stack.push(...children)
    }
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
