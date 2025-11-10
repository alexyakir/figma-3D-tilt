import type { SerializableFigmaNode } from "../../shared/types/serializable-figma-node"
import {
  DEPTH_STEP_IN_3D_UNITS,
  SIBLING_DEPTH_STEP_IN_3D_UNITS,
} from "../../shared/types/serializable-figma-node"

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
function extractBounds(node: SceneNode): Rect | null {
  // Try absoluteBoundingBox first (already a Rect)
  if (node.absoluteBoundingBox) {
    return node.absoluteBoundingBox
  }
  
  // Fallback to absoluteRenderBounds if available (also a Rect)
  if ("absoluteRenderBounds" in node && node.absoluteRenderBounds) {
    return node.absoluteRenderBounds
  }
  
  return null
}

/**
 * Checks if a node has children (is a container type).
 */
function hasChildren(node: SceneNode): node is SceneNode & ChildrenMixin {
  return "children" in node && Array.isArray(node.children)
}

/**
 * Converts a single Figma node to SerializableFigmaNode.
 * Does not process children - use buildFigmaNodeTree for full tree traversal.
 */
function mapFigmaNodeToSerializable(
  node: SceneNode,
  parentId: string | null,
  rootNodeId: string,
  paintOrder: number,
  depth: number
): SerializableFigmaNode | null {
  // Skip invisible nodes
  if (!node.visible) {
    return null
  }
  
  // Extract bounds
  const bounds = extractBounds(node)
  if (!bounds) {
    console.warn(`Node ${node.name} (${node.id}) has no bounds, skipping`)
    return null
  }
  
  // Collect child IDs if node has children
  const childrenIds = hasChildren(node) ? node.children.map((child) => child.id) : []
  
  return {
    id: node.id,
    name: node.name,
    rootNodeId,
    type: node.type,
    bounds,
    visible: node.visible,
    parentId,
    childrenIds,
    paintOrder,
    depth,
  }
}

/**
 * Recursively builds a flat array of SerializableFigmaNode objects from a Figma node tree.
 * Preserves parent-child relationships and paint order.
 * Calculates depth based on hierarchy level to maintain clear separation between generations.
 * 
 * @param rootNode - The starting node (usually from figma.currentPage.selection)
 * @returns Array of SerializableFigmaNode objects in depth-first order
 */
export function buildFigmaNodeTree(rootNode: SceneNode): SerializableFigmaNode[] {
  const result: SerializableFigmaNode[] = []

  function traverse(
    node: SceneNode,
    parentId: string | null,
    rootNodeId: string,
    paintOrder: number,
    currentLevel: number
  ): void {
    // Check depth limit
    if (currentLevel > MAX_TREE_DEPTH) {
      console.warn(
        `Maximum tree depth (${MAX_TREE_DEPTH}) reached at node ${node.name}. Stopping traversal.`
      )
      return
    }
    
    // Skip invisible nodes and their children
    if (!node.visible) {
      return
    }
    
    // Calculate depth for this node based on hierarchy level
    const depth =
      currentLevel * DEPTH_STEP_IN_3D_UNITS +
      paintOrder * SIBLING_DEPTH_STEP_IN_3D_UNITS

    // Map node to serializable form
    const serializableNode = mapFigmaNodeToSerializable(
      node,
      parentId,
      rootNodeId,
      paintOrder,
      depth
    )
    if (!serializableNode) {
      return
    }
    
    // Add to result
    result.push(serializableNode)
    
    // Process children recursively
    if (hasChildren(node)) {
      node.children.forEach((child, index) => {
        traverse(child, node.id, rootNodeId, index, currentLevel + 1)
      })
    }
  }

  // Start traversal from root with depth 0
  traverse(rootNode, null, rootNode.id, 0, 0)

  return result
}

/**
 * Builds serializable node trees for multiple selected Figma nodes.
 * Each root maintains its own tree structure.
 */
export function buildSerializableFigmaNodesFromSelection(selection: readonly SceneNode[]): {
  nodes: SerializableFigmaNode[]
  rootIds: string[]
} {
  const allNodes: SerializableFigmaNode[] = []
  const rootIds: string[] = []

  selection.forEach((node) => {
    const tree = buildFigmaNodeTree(node)

    rootIds.push(node.id)
    if (tree.length === 0) {
      return
    }

    allNodes.push(...tree)
  })

  return { nodes: allNodes, rootIds }
}

