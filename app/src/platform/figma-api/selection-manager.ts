import type {
  FigmaLayerTreeNotification,
  FigmaSelectionChangedNotification,
  GlassEnabledNotification,
  HintsEnabledNotification,
  ShatterResultNotification,
  SkinImageNotification,
} from "../../shared/messages"
import type { FigmaLayer } from "../../shared/types/figma-layer"
import { extractLayerIconInfo, serializeSelection } from "./node-mapper"

let cachedFigmaLayerIds = new Set<string>()
let tiltViewerActive = false

const STORAGE_KEY_HINTS_ENABLED = "pref.hintsEnabled"
const STORAGE_KEY_HIDE_MULTI_SELECT_HINT_LEGACY = "pref.hideMultiSelectHint"
const STORAGE_KEY_GLASS_ENABLED = "pref.glassEnabled"

async function getHintsEnabled(): Promise<boolean> {
  try {
    const value = await figma.clientStorage.getAsync(STORAGE_KEY_HINTS_ENABLED)
    if (typeof value === "boolean") {
      return value
    }

    // Backward compat: older builds stored a "hide multi-select hint" boolean.
    const legacyHide = await figma.clientStorage.getAsync(STORAGE_KEY_HIDE_MULTI_SELECT_HINT_LEGACY)
    const enabled = legacyHide === true ? false : true
    await figma.clientStorage.setAsync(STORAGE_KEY_HINTS_ENABLED, enabled)
    return enabled
  } catch (error) {
    console.warn("Failed to read hints preference:", error)
    return true
  }
}

export async function setHintsEnabled(enabled: boolean): Promise<void> {
  try {
    await figma.clientStorage.setAsync(STORAGE_KEY_HINTS_ENABLED, enabled)
  } catch (error) {
    console.warn("Failed to persist hints preference:", error)
  }

  figma.ui.postMessage({
    type: "hints-enabled",
    payload: { enabled },
  } as HintsEnabledNotification)
}

async function getGlassEnabled(): Promise<boolean> {
  try {
    const value = await figma.clientStorage.getAsync(STORAGE_KEY_GLASS_ENABLED)
    if (typeof value === "boolean") {
      return value
    }
    return true // Default to enabled
  } catch (error) {
    console.warn("Failed to read glass preference:", error)
    return true
  }
}

export async function setGlassEnabled(enabled: boolean): Promise<void> {
  try {
    await figma.clientStorage.setAsync(STORAGE_KEY_GLASS_ENABLED, enabled)
  } catch (error) {
    console.warn("Failed to persist glass preference:", error)
  }

  figma.ui.postMessage({
    type: "glass-enabled",
    payload: { enabled },
  } as GlassEnabledNotification)
}

function updateFigmaLayerCache(figmaLayers: FigmaLayer[]) {
  cachedFigmaLayerIds = new Set(figmaLayers.map((figmaLayer) => figmaLayer.id))
}

function clearFigmaLayerCache() {
  cachedFigmaLayerIds.clear()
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
export async function handleUiReady() {
  // Send persisted UI preferences first so UI can render/behave correctly.
  const hintsEnabled = await getHintsEnabled()
  figma.ui.postMessage({
    type: "hints-enabled",
    payload: { enabled: hintsEnabled },
  } as HintsEnabledNotification)

  const glassEnabled = await getGlassEnabled()
  figma.ui.postMessage({
    type: "glass-enabled",
    payload: { enabled: glassEnabled },
  } as GlassEnabledNotification)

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

  updateFigmaLayerCache(layers)
  tiltViewerActive = true

  figma.ui.postMessage({
    type: "figma-layer-tree",
    payload: {
      figmaLayers: layers,
      visualizedRootId: rootFigmaNode.id,
      visualizedRootName: rootFigmaNode.name,
    },
  } as FigmaLayerTreeNotification)

  await sendSkinImage(rootFigmaNode)
}

/**
 * Clears visualization state and caches.
 * Called when user clicks Clear (X) to exit visualization.
 */
export function clearVisualization() {
  tiltViewerActive = false
  clearFigmaLayerCache()

  figma.ui.postMessage({
    type: "skin-image",
    payload: {},
  } as SkinImageNotification)
}

export function setTiltViewerRenderState(isRendering3D: boolean) {
  tiltViewerActive = isRendering3D
  if (!isRendering3D) {
    return
  }

  if (cachedFigmaLayerIds.size === 0) {
    console.warn(
      "Tilt viewer activated without cached layer data. Selection sync will be limited until a selection is serialized."
    )
  }
}

export async function selectFigmaLayerById(figmaLayerId: string) {
  if (!tiltViewerActive) {
    console.warn("Ignoring select-layer request because 3D rendering is not active.")
    return
  }

  if (!cachedFigmaLayerIds.has(figmaLayerId)) {
    console.warn("Layer", figmaLayerId, "is not part of the current 3D structure.")
    return
  }

  const figmaSceneNode = await figma.getNodeByIdAsync(figmaLayerId)
  if (!isSceneNode(figmaSceneNode)) {
    console.warn("Layer", figmaLayerId, "is no longer available in the document.")
    return
  }

  figma.currentPage.selection = [figmaSceneNode]

  try {
    figma.viewport.scrollAndZoomIntoView([figmaSceneNode])
  } catch (error) {
    console.warn("Failed to scroll selection into view:", error)
  }
}

export async function selectFigmaLayersById(figmaLayerIds: string[]) {
  if (!tiltViewerActive) {
    console.warn("Ignoring select-layers request because 3D rendering is not active.")
    return
  }

  if (figmaLayerIds.length === 0) {
    return
  }

  const uniqueFigmaLayerIds = Array.from(new Set(figmaLayerIds))
  const selectedFigmaSceneNodes: SceneNode[] = []

  for (const figmaLayerId of uniqueFigmaLayerIds) {
    if (!cachedFigmaLayerIds.has(figmaLayerId)) {
      console.warn("Layer", figmaLayerId, "is not part of the current 3D structure.")
      continue
    }

    const figmaSceneNode = await figma.getNodeByIdAsync(figmaLayerId)
    if (!isSceneNode(figmaSceneNode)) {
      console.warn("Layer", figmaLayerId, "is no longer available in the document.")
      continue
    }

    selectedFigmaSceneNodes.push(figmaSceneNode)
  }

  if (selectedFigmaSceneNodes.length === 0) {
    return
  }

  figma.currentPage.selection = selectedFigmaSceneNodes

  try {
    figma.viewport.scrollAndZoomIntoView(selectedFigmaSceneNodes)
  } catch (error) {
    console.warn("Failed to scroll selection into view:", error)
  }
}

async function sendSkinImage(rootFigmaNode: SceneNode | undefined) {
  if (!rootFigmaNode || !("exportAsync" in rootFigmaNode)) {
    figma.ui.postMessage({
      type: "skin-image",
      payload: {},
    } as SkinImageNotification)
    return
  }

  try {
    // Detect if we should include content outside the bounding box.
    // When clipsContent=false and children overflow, we need to export the full render
    // area so UV mapping aligns with the actual exported PNG dimensions.
    const clipsContent = "clipsContent" in rootFigmaNode ? rootFigmaNode.clipsContent : true
    const renderBounds = "absoluteRenderBounds" in rootFigmaNode ? rootFigmaNode.absoluteRenderBounds : null
    const boundingBox = rootFigmaNode.absoluteBoundingBox

    // Check if there's actual overflow that would be visible
    const hasVisibleOverflow = !clipsContent && renderBounds && boundingBox && (
      renderBounds.x < boundingBox.x ||
      renderBounds.y < boundingBox.y ||
      renderBounds.x + renderBounds.width > boundingBox.x + boundingBox.width ||
      renderBounds.y + renderBounds.height > boundingBox.y + boundingBox.height
    )

    const bytes = await rootFigmaNode.exportAsync({
      format: "PNG",
      useAbsoluteBounds: !hasVisibleOverflow,
      constraint: { type: "SCALE", value: 2 },
    })

    // CRITICAL: UV mapping must use the same bounds as the export
    // - No overflow: export clips to boundingBox, UV uses boundingBox
    // - Overflow: export includes full render area, UV uses renderBounds
    const rootBounds = hasVisibleOverflow ? renderBounds : boundingBox

    figma.ui.postMessage({
      type: "skin-image",
      payload: { bytes, rootBounds },
    } as SkinImageNotification)
  } catch (error) {
    console.error("Failed to export skin image:", error)
    figma.ui.postMessage({
      type: "skin-image",
      payload: {},
    } as SkinImageNotification)
  }
}

/**
 * Checks if a node is inside a component instance by walking up parent chain.
 * Returns true if any ancestor is an INSTANCE node.
 */
function isFigmaNodeInsideInstance(node: SceneNode): boolean {
  let current: BaseNode | null = node.parent
  while (current && current.type !== "PAGE") {
    if (current.type === "INSTANCE") {
      return true
    }
    current = current.parent
  }
  return false
}

/**
 * Shatter (ungroup or remove) a Figma layer.
 * - Guards: must be in cache and tiltViewerActive
 * - Protection: rejects if layer is inside an INSTANCE
 * - Executes: ungroup (children move to parent) or remove (node + children deleted)
 * - Re-selects the visualized root after operation
 */
export async function shatterFigmaLayer(
  figmaLayerId: string,
  _intent: "ungroup" | "remove"
): Promise<void> {
  if (!tiltViewerActive) {
    console.warn("Ignoring shatter-layer request because 3D rendering is not active.")
    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "rejected",
        figmaLayerId,
        reason: "not-rendering",
      },
    } as ShatterResultNotification)
    return
  }

  if (!cachedFigmaLayerIds.has(figmaLayerId)) {
    console.warn("Layer", figmaLayerId, "is not part of the current 3D structure.")
    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "rejected",
        figmaLayerId,
        reason: "not-in-structure",
      },
    } as ShatterResultNotification)
    return
  }

  const figmaSceneNode = await figma.getNodeByIdAsync(figmaLayerId)
  if (!isSceneNode(figmaSceneNode)) {
    console.warn("Layer", figmaLayerId, "is no longer available in the document.")
    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "rejected",
        figmaLayerId,
        reason: "node-unavailable",
      },
    } as ShatterResultNotification)
    return
  }

  // Protection check: reject if inside an instance
  if (isFigmaNodeInsideInstance(figmaSceneNode)) {
    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "rejected",
        figmaLayerId,
        reason: "inside-instance",
      },
    } as ShatterResultNotification)
    return
  }

  // Find the root node for re-selection after shatter
  const rootFigmaLayerId = Array.from(cachedFigmaLayerIds)[0]
  const rootNode = rootFigmaLayerId ? await figma.getNodeByIdAsync(rootFigmaLayerId) : null
  const isShatteringRoot = figmaLayerId === rootFigmaLayerId

  try {
    // Core rule: frames with children should always be ungrouped (preserve children),
    // frames without children should be removed entirely.
    // The "intent" from UI is a hint but we enforce child preservation here.
    const hasChildren = "children" in figmaSceneNode && figmaSceneNode.children.length > 0

    if (hasChildren) {
      // Capture the first child BEFORE ungrouping - it will become the new selection
      // when shattering the root (since root.parent becomes null after ungroup)
      const firstChild = (figmaSceneNode as FrameNode).children[0]

      // Always ungroup if there are children - never delete them
      figma.ungroup(figmaSceneNode)

      // Re-select: if we shattered the root, select the first promoted child
      // Otherwise, re-select the original root
      if (isShatteringRoot && firstChild && isSceneNode(firstChild)) {
        figma.currentPage.selection = [firstChild]
      } else if (rootNode && isSceneNode(rootNode) && rootNode.parent) {
        figma.currentPage.selection = [rootNode]
      }
    } else {
      // No children: safe to remove completely
      figmaSceneNode.remove()

      // Re-select root if still valid (and not the removed node)
      if (!isShatteringRoot && rootNode && isSceneNode(rootNode) && rootNode.parent) {
        figma.currentPage.selection = [rootNode]
      }
      // If we removed the root with no children, selection is empty - that's OK
    }

    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "success",
        figmaLayerId,
      },
    } as ShatterResultNotification)
  } catch (error) {
    console.error("Failed to shatter layer:", error)
    // On error, treat as rejection (unexpected failure)
    figma.ui.postMessage({
      type: "shatter-result",
      payload: {
        status: "rejected",
        figmaLayerId,
      },
    } as ShatterResultNotification)
  }
}

