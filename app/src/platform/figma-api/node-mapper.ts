import type { NodeModel } from "../../shared/types/node-model"
import { DEPTH_STEP } from "../../shared/types/node-model"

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
 * Converts a single Figma node to NodeModel.
 * Does not process children - use buildNodeTree for full tree traversal.
 */
function mapNodeToModel(
  node: SceneNode,
  parentId: string | null,
  paintOrder: number,
  depth: number
): NodeModel | null {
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
 * Recursively builds a flat array of NodeModel objects from a Figma node tree.
 * Preserves parent-child relationships and paint order.
 * Calculates depth based on paint order and parent depth.
 * 
 * @param rootNode - The starting node (usually from figma.currentPage.selection)
 * @returns Array of NodeModel objects in depth-first order
 */
export function buildNodeTree(rootNode: SceneNode): NodeModel[] {
  const result: NodeModel[] = []
  
  function traverse(
    node: SceneNode,
    parentId: string | null,
    paintOrder: number,
    parentDepth: number,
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
    
    // Calculate depth for this node
    const depth = parentDepth + paintOrder * DEPTH_STEP
    
    // Map node to model
    const nodeModel = mapNodeToModel(node, parentId, paintOrder, depth)
    if (!nodeModel) {
      return
    }
    
    // Add to result
    result.push(nodeModel)
    
    // Process children recursively
    if (hasChildren(node)) {
      node.children.forEach((child, index) => {
        traverse(child, node.id, index, depth, currentLevel + 1)
      })
    }
  }
  
  // Start traversal from root with depth 0
  traverse(rootNode, null, 0, 0, 0)
  
  return result
}

/**
 * Builds node trees for multiple selected nodes.
 * Each root maintains its own tree structure.
 */
export function buildNodeTreesFromSelection(selection: readonly SceneNode[]): NodeModel[] {
  const allNodes: NodeModel[] = []
  
  for (const node of selection) {
    const tree = buildNodeTree(node)
    allNodes.push(...tree)
  }
  
  return allNodes
}

