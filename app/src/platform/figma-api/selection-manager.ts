import type {
  FigmaLayerTreeNotification,
  FigmaSelectionChangedNotification,
  ProjectorImageNotification,
} from "../../shared/messages"
import type { FigmaLayer } from "../../shared/types/figma-layer"
import { extractLayerIconInfo, serializeSelection } from "./node-mapper"

let cachedLayerIds = new Set<string>()
let tiltViewerActive = false

function updateLayerCache(layers: FigmaLayer[]) {
  cachedLayerIds = new Set(layers.map((layer) => layer.id))
}

function clearLayerCache() {
  cachedLayerIds.clear()
}

function isSceneNode(node: BaseNode | SceneNode | null): node is SceneNode {
  return !!node && "visible" in node
}

/**
 * Sends lightweight selection notification to UI.
 * Contains only count, rootId, and rootName - never computes layers.
 */
export function sendLightweightSelectionNotification() {
  const selection = figma.currentPage.selection

  const rootId = selection.length > 0 ? selection[0].id : null
  const rootName = selection.length > 0 ? selection[0].name : null
  const rootIconInfo = selection.length > 0 ? extractLayerIconInfo(selection[0]) : null

  figma.ui.postMessage({
    type: "figma-selection-changed",
    payload: {
      count: selection.length,
      rootId,
      rootName,
      rootIconInfo,
    },
  } as FigmaSelectionChangedNotification)
}

/**
 * Initializes the Figma selection change listener.
 * On every selection change, sends ONLY lightweight notification.
 */
export function initializeSelectionListener() {
  figma.on("selectionchange", () => {
    sendLightweightSelectionNotification()
  })
}

/**
 * Called when UI is ready - sends current selection state.
 */
export function handleUiReady() {
  sendLightweightSelectionNotification()
}

/**
 * Computes the full layer tree for the current selection.
 * Only called when user explicitly clicks "Visualize".
 */
export async function computeLayerTreeForUI() {
  const selection = figma.currentPage.selection

  if (selection.length === 0) {
    console.warn("Cannot compute layers: no selection")
    return
  }

  const rootFigmaNode = selection[0]
  const { layers } = serializeSelection(selection)

  updateLayerCache(layers)
  tiltViewerActive = true

  figma.ui.postMessage({
    type: "figma-layer-tree",
    payload: {
      figmaLayers: layers,
      visualizedRootId: rootFigmaNode.id,
      visualizedRootName: rootFigmaNode.name,
    },
  } as FigmaLayerTreeNotification)

  await sendProjectorImage(rootFigmaNode)
}

/**
 * Clears visualization state and caches.
 * Called when user clicks Clear (X) to exit visualization.
 */
export function clearVisualization() {
  tiltViewerActive = false
  clearLayerCache()

  figma.ui.postMessage({
    type: "projector-image",
    payload: {},
  } as ProjectorImageNotification)
}

export function setTiltViewerRenderState(isRendering3D: boolean) {
  tiltViewerActive = isRendering3D
  if (!isRendering3D) {
    return
  }

  if (cachedLayerIds.size === 0) {
    console.warn(
      "Tilt viewer activated without cached layer data. Selection sync will be limited until a selection is serialized."
    )
  }
}

export async function selectLayerById(layerId: string) {
  if (!tiltViewerActive) {
    console.warn("Ignoring select-layer request because 3D rendering is not active.")
    return
  }

  if (!cachedLayerIds.has(layerId)) {
    console.warn("Layer", layerId, "is not part of the current 3D structure.")
    return
  }

  const node = figma.getNodeById(layerId)
  if (!isSceneNode(node)) {
    console.warn("Layer", layerId, "is no longer available in the document.")
    return
  }

  figma.currentPage.selection = [node]

  try {
    figma.viewport.scrollAndZoomIntoView([node])
  } catch (error) {
    console.warn("Failed to scroll selection into view:", error)
  }
}

async function sendProjectorImage(rootFigmaNode: SceneNode | undefined) {
  if (!rootFigmaNode || !("exportAsync" in rootFigmaNode)) {
    figma.ui.postMessage({
      type: "projector-image",
      payload: {},
    } as ProjectorImageNotification)
    return
  }

  try {
    const bytes = await rootFigmaNode.exportAsync({
      format: "PNG",
      useAbsoluteBounds: true,
      constraint: { type: "SCALE", value: 2 },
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
