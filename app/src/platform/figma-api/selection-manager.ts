import type {
  LayersNotification,
  SelectionChangedNotification,
} from "../../shared/messages"
import { serializeSelection } from "./node-mapper"

export async function notifyUIOfSelectionChange() {
  const selection = figma.currentPage.selection

  // Notify the iframe UI that the Figma selection changed
  figma.ui.postMessage({
    type: "selection-changed",
    payload: {
      count: selection.length,
      types: selection.map((figmaNode) => figmaNode.type),
    },
  } as SelectionChangedNotification)

  // If something is selected, serialize Figma nodes to layers and send to UI
  if (selection.length > 0) {
    try {
      const { layers, selectedRootIds } = serializeSelection(selection)
      
      figma.ui.postMessage({
        type: "layers",
        payload: { layers, selectedRootIds },
      } as LayersNotification)
    } catch (error) {
      console.error("Failed to serialize selected layers:", error)
    }
  }
}

export function initializeSelectionListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfSelectionChange()
  })
}
