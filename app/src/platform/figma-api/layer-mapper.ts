import type { Layer } from "../../shared/types/layer"
import { DEPTH_STEP } from "../../shared/types/layer"

const MAX_TREE_DEPTH = 15

function extractBounds(node: SceneNode): Rect | null {
  if (node.absoluteBoundingBox) {
    return node.absoluteBoundingBox
  }
  
  if ("absoluteRenderBounds" in node && node.absoluteRenderBounds) {
    return node.absoluteRenderBounds
  }
  
  return null
}

function hasChildren(node: SceneNode): node is SceneNode & ChildrenMixin {
  return "children" in node && Array.isArray(node.children)
}

function mapNodeToLayer(
  node: SceneNode,
  parentId: string | null,
  paintOrder: number,
  depth: number
): Layer | null {
  if (!node.visible) {
    return null
  }
  
  const bounds = extractBounds(node)
  if (!bounds) {
    console.warn(`Layer ${node.name} (${node.id}) has no bounds, skipping`)
    return null
  }
  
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
 * Recursively builds flat array of layers from Figma node tree.
 * Preserves parent-child relationships and paint order.
 */
export function buildLayerTree(rootNode: SceneNode): Layer[] {
  const result: Layer[] = []
  
  function traverse(
    node: SceneNode,
    parentId: string | null,
    paintOrder: number,
    parentDepth: number,
    currentLevel: number
  ): void {
    if (currentLevel > MAX_TREE_DEPTH) {
      console.warn(
        `Maximum tree depth (${MAX_TREE_DEPTH}) reached at ${node.name}. Stopping traversal.`
      )
      return
    }
    
    if (!node.visible) {
      return
    }
    
    const depth = parentDepth + paintOrder * DEPTH_STEP
    const layer = mapNodeToLayer(node, parentId, paintOrder, depth)
    
    if (!layer) {
      return
    }
    
    result.push(layer)
    
    if (hasChildren(node)) {
      node.children.forEach((child, index) => {
        traverse(child, node.id, index, depth, currentLevel + 1)
      })
    }
  }
  
  traverse(rootNode, null, 0, 0, 0)
  
  return result
}

/**
 * Builds layer trees for multiple selected nodes.
 */
export function buildLayerTreesFromSelection(selection: readonly SceneNode[]): Layer[] {
  const allLayers: Layer[] = []
  
  for (const node of selection) {
    const tree = buildLayerTree(node)
    allLayers.push(...tree)
  }
  
  return allLayers
}
