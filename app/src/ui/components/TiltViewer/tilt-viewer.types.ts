import type { FigmaCanvasLayerSnapshot } from "../../../shared/types/figma-canvas-layer-snapshot"

/**
 * Pure visualization component - renders 3D scene from Figma layer data
 * No application logic, no empty states, no flow control
 * Uses its own compKey for styling - no className prop needed
 */
export interface TiltViewerProps {
  figmaCanvasLayerSnapshots: FigmaCanvasLayerSnapshot[]
  selectedRootFigmaCanvasNodeIds: string[]
  onFocusedFigmaCanvasLayerChange?: (figmaCanvasLayerId: string | null) => void
}

