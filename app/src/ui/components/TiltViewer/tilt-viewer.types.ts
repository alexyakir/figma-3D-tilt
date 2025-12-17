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
  onSceneReady?: () => void
  onSceneBuildProgressBarPercent?: (percent: number) => void
  introNonce?: number
  shatterTrigger?: { figmaLayerId: string; nonce: number } | null
  onShatterComplete?: (figmaLayerId: string) => void
  /**
   * Enables a bounded back-and-forth auto-rotate that never swings "behind" the topography.
   * The bounds are centered around the current viewing azimuth at the moment this becomes true.
   */
  autoRotateEnabled?: boolean
}

export type LayerMeshUserData = {
  layerId: string
  /**
   * Unscaled depth in Figma layer units (layer.depth).
   * Used so layerSpacingScale changes can update Z positions without rebuilding meshes.
   */
  baseDepth: number
}

export type LayerMeshPair = {
  box: Mesh
  plane: Mesh
  border: LineSegments
}
