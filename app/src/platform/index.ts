import ui from "../../../dist/ui.html"
import type { PluginRequest } from "../shared/messages"
import {
  clearVisualization,
  computeLayerTreeForUI,
  handleUiReady,
  initializeSelectionListener,
  selectLayerById,
  setTiltViewerRenderState,
} from "./figma-api/selection-manager"

figma.showUI(ui, { width: 800, height: 600 })

initializeSelectionListener()

figma.ui.onmessage = async (pluginMessage: PluginRequest) => {
  if (!pluginMessage || typeof pluginMessage !== "object") {
    return
  }

  if (pluginMessage.type === "ui-ready") {
    handleUiReady()
    return
  }

  if (pluginMessage.type === "compute-layers") {
    await computeLayerTreeForUI()
    return
  }

  if (pluginMessage.type === "clear-scene") {
    clearVisualization()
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
