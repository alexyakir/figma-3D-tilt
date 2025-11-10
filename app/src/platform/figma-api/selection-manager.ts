import type {
  FigmaCanvasLayerSnapshotsNotification,
  FigmaCanvasSelectionChangedNotification,
} from "../../shared/messages"
import { buildFigmaCanvasLayerSnapshotsFromSelection } from "./node-mapper"

export async function notifyUIOfFigmaCanvasSelectionChange() {
  const figmaCanvasSelection = figma.currentPage.selection

  // Notify the iframe UI that the Figma canvas selection changed
  figma.ui.postMessage({
    type: "figma-canvas-selection-changed",
    payload: {
      count: figmaCanvasSelection.length,
      types: figmaCanvasSelection.map((figmaCanvasNode) => figmaCanvasNode.type),
    },
  } as FigmaCanvasSelectionChangedNotification)

  // If something is selected in Figma, build serialized canvas layer snapshots from it
  if (figmaCanvasSelection.length > 0) {
    try {
      const { figmaCanvasLayerSnapshots, selectedRootFigmaCanvasNodeIds } =
        buildFigmaCanvasLayerSnapshotsFromSelection(figmaCanvasSelection)
      
      figma.ui.postMessage({
        type: "figma-canvas-layer-snapshots",
        payload: { figmaCanvasLayerSnapshots, selectedRootFigmaCanvasNodeIds },
      } as FigmaCanvasLayerSnapshotsNotification)
    } catch (error) {
      console.error("Failed to build serializable Figma canvas layer snapshots:", error)
    }
  }
}

export function initializeFigmaCanvasSelectionListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfFigmaCanvasSelectionChange()
  })
}
