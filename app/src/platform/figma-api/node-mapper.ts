import type { FigmaLayer } from "../../shared/types/figma-layer"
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
  depth: number
): FigmaLayer | null {
  // Skip invisible layers
  if (!figmaNode.visible) {
    return null
  }

  // Extract bounds
  const bounds = extractBounds(figmaNode)
  if (!bounds) {
    console.warn(`Layer ${figmaNode.name} (${figmaNode.id}) has no bounds, skipping`)
    return null
  }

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
    isVisible: figmaNode.visible,
    parentId: parentId,
    childIds,
    paintOrder: paintOrder,
    depth: depth,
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
    currentLevel: number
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

    // Calculate depth for this node based on hierarchy level
    const depth =
      currentLevel * HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS +
      paintOrder * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS

    // Serialize the current Figma node to transferable layer data
    const layer = serializeLayer(
      figmaNode,
      parentId,
      rootId,
      paintOrder,
      depth
    )
    if (!layer) {
      return
    }

    // Add serialized layer to result
    result.push(layer)

    // Process children recursively
    if (hasChildren(figmaNode)) {
      figmaNode.children.forEach((child, index) => {
        traverse(child, figmaNode.id, rootId, index, currentLevel + 1)
      })
    }
  }

  // Start traversal from root with depth 0
  traverse(rootFigmaNode, null, rootFigmaNode.id, 0, 0)

  return result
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

