import ui from "../../../dist/ui.html"
import type { PluginRequest } from "../shared/messages"
import {
  clearVisualization,
  computeLayerTreeForUI,
  handleUiReady,
  initializeSelectionListener,
  selectFigmaLayerById,
  selectFigmaLayersById,
  setGlassEnabled,
  setHintsEnabled,
  setTiltViewerRenderState,
  shatterFigmaLayer,
} from "./figma-api/selection-manager"
import { sendPluginVisitorToUI } from "./figma-api/plugin-visitor"

figma.showUI(ui, { width: 800, height: 600 })

initializeSelectionListener()

// Build fingerprinting for private beta testing
// __BUILD_STAMP__ is injected by esbuild during stamped builds (see scripts/build-stamped.js)
declare const __BUILD_STAMP__: string | undefined
if (typeof __BUILD_STAMP__ !== "undefined") {
  console.log(`Build: ${__BUILD_STAMP__}`)
}

figma.ui.onmessage = async (pluginMessage: PluginRequest) => {
  if (!pluginMessage || typeof pluginMessage !== "object") {
    return
  }

  if (pluginMessage.type === "ui-ready") {
    await sendPluginVisitorToUI()
    await handleUiReady()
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
    await selectFigmaLayerById(pluginMessage.payload.figmaLayerId)
    return
  }

  if (pluginMessage.type === "select-layers") {
    await selectFigmaLayersById(pluginMessage.payload.figmaLayerIds)
    return
  }

  if (pluginMessage.type === "tilt-viewer-state") {
    setTiltViewerRenderState(pluginMessage.payload.isRendering3D)
    return
  }

  if (pluginMessage.type === "shatter-layer") {
    await shatterFigmaLayer(
      pluginMessage.payload.figmaLayerId,
      pluginMessage.payload.intent
    )
    return
  }

  if (pluginMessage.type === "set-hints-enabled") {
    await setHintsEnabled(pluginMessage.payload.enabled)
    return
  }

  if (pluginMessage.type === "set-glass-enabled") {
    await setGlassEnabled(pluginMessage.payload.enabled)
    return
  }
}
