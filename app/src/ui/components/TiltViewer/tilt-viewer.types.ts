import type { Mesh, LineSegments } from "three"
import type { FigmaLayer } from "../../../shared/types/figma-layer"

/**
 * Pure visualization component - renders 3D scene from Figma layer data
 * No application logic, no empty states, no flow control
 * Uses its own compKey for styling - no className prop needed
 */
export interface TiltViewerProps {
  layers: FigmaLayer[]
  selectedRootIds: string[]
  projectorImageUrl: string | null
  layerSpacingScale?: number
  focusedLayerId?: string | null
  onLayerSelect?: (layerId: string | null) => void
}

export type LayerMeshUserData = {
  layerId: string
}

export type LayerMeshPair = {
  box: Mesh
  plane: Mesh
  border: LineSegments
}
