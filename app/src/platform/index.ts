import ui from "../../../dist/ui.html"
import type { PluginRequest } from "../shared/messages"
import {
  initializeSelectionListener,
  notifyUIOfSelectionChange,
  selectLayerById,
  setTiltViewerRenderState,
} from "./figma-api/selection-manager"

// Initialize plugin UI
figma.showUI(ui, { width: 1200, height: 800 })

// Initialize Figma selection listener
initializeSelectionListener()

// Send initial selection state to UI
notifyUIOfSelectionChange()

figma.ui.onmessage = async (pluginMessage: PluginRequest) => {
  if (!pluginMessage || typeof pluginMessage !== "object") {
    return
  }

  if (pluginMessage.type === "select-layer") {
    await selectLayerById(pluginMessage.payload.layerId)
    return
  }

  if (pluginMessage.type === "tilt-viewer-state") {
    setTiltViewerRenderState(pluginMessage.payload.isRendering3D)
    return
  }
}
