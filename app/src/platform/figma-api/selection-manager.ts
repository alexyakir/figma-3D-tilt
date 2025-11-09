import type { FigmaSelectionChangedNotification, FigmaLayerTreeNotification } from "../../shared/messages"
import { buildLayerTreesFromSelection } from "./layer-mapper"

function logFigmaLayerTree(figmaLayers: ReturnType<typeof buildLayerTreesFromSelection>) {
  if (figmaLayers.length === 0) {
    console.log("📦 Figma layer tree: Empty Figma selection")
    return
  }
  
  console.log(`📦 Figma layer tree built: ${figmaLayers.length} layers from Figma selection`)
  console.log("─────────────────────────────────────────")
  
  const layerMap = new Map(figmaLayers.map((layer) => [layer.id, layer]))
  const roots = figmaLayers.filter((layer) => !layer.parentId || !layerMap.has(layer.parentId))
  
  function printLayer(layer: typeof figmaLayers[0], indent: string, isLast: boolean) {
    const prefix = isLast ? "└─ " : "├─ "
    const childPrefix = indent + (isLast ? "   " : "│  ")
    
    console.log(
      `${indent}${prefix}${layer.name} [${layer.type}] ` +
      `(order: ${layer.paintOrder}, depth: ${layer.depth}, bounds: ${layer.bounds.width}×${layer.bounds.height})`
    )
    
    const children = layer.childrenIds
      .map((id) => layerMap.get(id))
      .filter((child): child is typeof figmaLayers[0] => child !== undefined)
    
    children.forEach((child, index) => {
      printLayer(child, childPrefix, index === children.length - 1)
    })
  }
  
  roots.forEach((root, index) => {
    printLayer(root, "", index === roots.length - 1)
  })
  
  console.log("─────────────────────────────────────────")
}

export async function notifyUIOfFigmaSelectionChange() {
  const figmaSelection = figma.currentPage.selection

  // Notify UI that Figma selection changed
  figma.ui.postMessage({
    type: "figma-selection-changed",
    payload: {
      count: figmaSelection.length,
      types: figmaSelection.map((node) => node.type),
    },
  } as FigmaSelectionChangedNotification)
  
  // If something is selected in Figma, build layer tree from it
  if (figmaSelection.length > 0) {
    try {
      const figmaLayers = buildLayerTreesFromSelection(figmaSelection)
      
      logFigmaLayerTree(figmaLayers)
      
      const rootId = figmaLayers.length > 0 ? figmaLayers[0].id : null
      figma.ui.postMessage({
        type: "figma-layer-tree",
        payload: { figmaLayers, rootId },
      } as FigmaLayerTreeNotification)
    } catch (error) {
      console.error("Failed to build layer tree from Figma selection:", error)
    }
  }
}

export function initializeFigmaSelectionListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfFigmaSelectionChange()
  })
}
