import type { FigmaCanvasLayerSnapshot } from "../../shared/types/figma-canvas-layer-snapshot"
import {
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
  PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS,
} from "../../shared/types/figma-canvas-layer-snapshot"

/**
 * Maximum tree depth to prevent performance issues with deeply nested structures.
 */
const MAX_TREE_DEPTH = 15

/**
 * Extracts bounds from a Figma node.
 * Uses absoluteBoundingBox with fallback to absoluteRenderBounds.
 * Returns null if no bounds are available.
 * 
 * Returns Figma's Rect type directly.
 */
function extractBounds(figmaCanvasNode: SceneNode): Rect | null {
  // Try absoluteBoundingBox first (already a Rect)
  if (figmaCanvasNode.absoluteBoundingBox) {
    return figmaCanvasNode.absoluteBoundingBox
  }

  // Fallback to absoluteRenderBounds if available (also a Rect)
  if ("absoluteRenderBounds" in figmaCanvasNode && figmaCanvasNode.absoluteRenderBounds) {
    return figmaCanvasNode.absoluteRenderBounds
  }

  return null
}

/**
 * Checks if a node has children (is a container type).
 */
function hasChildren(figmaCanvasNode: SceneNode): figmaCanvasNode is SceneNode & ChildrenMixin {
  return "children" in figmaCanvasNode && Array.isArray(figmaCanvasNode.children)
}

/**
 * Converts a single Figma canvas node to a serializable snapshot.
 * Does not process children - use buildFigmaCanvasLayerSnapshotTree for full traversal.
 */
function mapFigmaCanvasNodeToSnapshot(
  figmaCanvasNode: SceneNode,
  parentId: string | null,
  rootNodeId: string,
  paintOrder: number,
  depth: number
): FigmaCanvasLayerSnapshot | null {
  // Skip invisible nodes
  if (!figmaCanvasNode.visible) {
    return null
  }

  // Extract bounds
  const bounds = extractBounds(figmaCanvasNode)
  if (!bounds) {
    console.warn(`Node ${figmaCanvasNode.name} (${figmaCanvasNode.id}) has no bounds, skipping`)
    return null
  }

  // Collect child IDs if node has children
  const childFigmaCanvasLayerIds = hasChildren(figmaCanvasNode)
    ? figmaCanvasNode.children.map((child) => child.id)
    : []

  return {
    figmaCanvasNodeId: figmaCanvasNode.id,
    figmaCanvasLayerName: figmaCanvasNode.name,
    selectedRootFigmaCanvasNodeId: rootNodeId,
    figmaCanvasNodeType: figmaCanvasNode.type,
    absoluteFigmaCanvasBounds: bounds,
    isVisibleOnFigmaCanvas: figmaCanvasNode.visible,
    parentFigmaCanvasLayerId: parentId,
    childFigmaCanvasLayerIds,
    paintOrderIndexWithinFigmaParent: paintOrder,
    computedPluginSceneDepthIn3DUnits: depth,
  }
}

/**
 * Recursively builds a flat array of Figma canvas layer snapshots from a Figma node tree.
 * Preserves parent-child relationships and paint order.
 * Calculates depth based on hierarchy level to maintain clear separation between generations.
 *
 * @param rootNode - The starting node (usually from figma.currentPage.selection)
 * @returns Array of FigmaCanvasLayerSnapshot objects in depth-first order
 */
export function buildFigmaCanvasLayerSnapshotTree(
  rootFigmaCanvasNode: SceneNode
): FigmaCanvasLayerSnapshot[] {
  const result: FigmaCanvasLayerSnapshot[] = []

  function traverse(
    figmaCanvasNode: SceneNode,
    parentId: string | null,
    rootNodeId: string,
    paintOrder: number,
    currentLevel: number
  ): void {
    // Check depth limit
    if (currentLevel > MAX_TREE_DEPTH) {
      console.warn(
        `Maximum tree depth (${MAX_TREE_DEPTH}) reached at node ${figmaCanvasNode.name}. Stopping traversal.`
      )
      return
    }

    // Skip invisible nodes and their children
    if (!figmaCanvasNode.visible) {
      return
    }

    // Calculate depth for this node based on hierarchy level
    const depth =
      currentLevel * HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS +
      paintOrder * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS

    // Map the current Figma canvas node to its transferable snapshot representation
    const canvasLayerSnapshot = mapFigmaCanvasNodeToSnapshot(
      figmaCanvasNode,
      parentId,
      rootNodeId,
      paintOrder,
      depth
    )
    if (!canvasLayerSnapshot) {
      return
    }

    // Add to result
    result.push(canvasLayerSnapshot)

    // Process children recursively
    if (hasChildren(figmaCanvasNode)) {
      figmaCanvasNode.children.forEach((child, index) => {
        traverse(child, figmaCanvasNode.id, rootNodeId, index, currentLevel + 1)
      })
    }
  }

  // Start traversal from root with depth 0
  traverse(rootFigmaCanvasNode, null, rootFigmaCanvasNode.id, 0, 0)

  return result
}

/**
 * Builds serializable snapshots for multiple selected Figma canvas roots.
 * Each root maintains its own tree structure.
 */
export function buildFigmaCanvasLayerSnapshotsFromSelection(selection: readonly SceneNode[]): {
  figmaCanvasLayerSnapshots: FigmaCanvasLayerSnapshot[]
  selectedRootFigmaCanvasNodeIds: string[]
} {
  const allSnapshots: FigmaCanvasLayerSnapshot[] = []
  const selectedRootFigmaCanvasNodeIds: string[] = []

  selection.forEach((figmaCanvasRoot) => {
    const tree = buildFigmaCanvasLayerSnapshotTree(figmaCanvasRoot)

    selectedRootFigmaCanvasNodeIds.push(figmaCanvasRoot.id)
    if (tree.length === 0) {
      return
    }

    allSnapshots.push(...tree)
  })

  return { figmaCanvasLayerSnapshots: allSnapshots, selectedRootFigmaCanvasNodeIds }
}

