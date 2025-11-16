import type {
  LayersNotification,
  ProjectorImageNotification,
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

    await sendProjectorImage(selection[0])
  } else {
    await sendProjectorImage(undefined)
  }
}

export function initializeSelectionListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfSelectionChange()
  })
}

async function sendProjectorImage(rootNode: SceneNode | undefined) {
  if (!rootNode || !("exportAsync" in rootNode)) {
    figma.ui.postMessage({
      type: "projector-image",
      payload: {},
    } as ProjectorImageNotification)
    return
  }

  try {
    const bytes = await rootNode.exportAsync({
      format: "PNG",
      useAbsoluteBounds: true,
      constraint: { type: "SCALE", value: 1 },
    })

    figma.ui.postMessage({
      type: "projector-image",
      payload: { bytes },
    } as ProjectorImageNotification)
  } catch (error) {
    console.error("Failed to export projector image:", error)
    figma.ui.postMessage({
      type: "projector-image",
      payload: {},
    } as ProjectorImageNotification)
  }
}
