import type { FigmaSelectionChangedNotification, SerializableFigmaNodesNotification } from "../../shared/messages"
import { buildSerializableFigmaNodesFromSelection } from "./node-mapper"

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
  
  // If something is selected in Figma, build serializable nodes from it
  if (figmaSelection.length > 0) {
    try {
      const serializableNodes = buildSerializableFigmaNodesFromSelection(figmaSelection)
      
      const rootId = serializableNodes.length > 0 ? serializableNodes[0].id : null
      figma.ui.postMessage({
        type: "serializable-figma-nodes",
        payload: { nodes: serializableNodes, rootId },
      } as SerializableFigmaNodesNotification)
    } catch (error) {
      console.error("Failed to build serializable Figma nodes from selection:", error)
    }
  }
}

export function initializeFigmaSelectionListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfFigmaSelectionChange()
  })
}
