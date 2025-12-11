import type {
  LayersNotification,
  ProjectorImageNotification,
  SelectionChangedNotification,
} from "../../shared/messages"
import type { FigmaLayer } from "../../shared/types/figma-layer"
import { serializeSelection } from "./node-mapper"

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

function selectionWithinCachedStructure(selection: readonly SceneNode[]): boolean {
  if (!tiltViewerActive) {
    return false
  }

  if (selection.length === 0 || cachedLayerIds.size === 0) {
    return false
  }

  return selection.every((node) => cachedLayerIds.has(node.id))
}

type NotifyOptions = {
  includeLayerPayload?: boolean
}

export async function notifyUIOfSelectionChange(options?: NotifyOptions) {
  const includeLayerPayload = options?.includeLayerPayload ?? true
  const selection = figma.currentPage.selection

  figma.ui.postMessage({
    type: "selection-changed",
    payload: {
      count: selection.length,
      types: selection.map((figmaNode) => figmaNode.type),
      selectedNodeIds: selection.map((figmaNode) => figmaNode.id),
    },
  } as SelectionChangedNotification)

  if (selection.length === 0) {
    clearLayerCache()
    if (includeLayerPayload) {
      await sendProjectorImage(undefined)
    }
    return
  }

  if (!includeLayerPayload) {
    return
  }

  try {
    const { layers, selectedRootIds } = serializeSelection(selection)
    updateLayerCache(layers)

    figma.ui.postMessage({
      type: "layers",
      payload: { layers, selectedRootIds },
    } as LayersNotification)

    await sendProjectorImage(selection[0])
  } catch (error) {
    console.error("Failed to serialize selected layers:", error)
  }
}

export function initializeSelectionListener() {
  figma.on("selectionchange", async () => {
    const selection = figma.currentPage.selection
    const shouldSkipLayerPayload = selectionWithinCachedStructure(selection)
    await notifyUIOfSelectionChange({
      includeLayerPayload: !shouldSkipLayerPayload,
    })
  })
}

export function setTiltViewerRenderState(isRendering3D: boolean) {
  tiltViewerActive = isRendering3D
  if (!isRendering3D) {
    // When exiting 3D mode we allow future selection changes to refresh data normally.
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
