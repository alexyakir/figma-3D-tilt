import type { FigmaCanvasLayerSnapshot } from "../../../shared/types/figma-canvas-layer-snapshot"

export interface TiltViewerProps {
  figmaCanvasLayerSnapshots: FigmaCanvasLayerSnapshot[]
  selectedRootFigmaCanvasNodeIds: string[]
  onFocusedFigmaCanvasLayerChange?: (figmaCanvasLayerId: string | null) => void
}

