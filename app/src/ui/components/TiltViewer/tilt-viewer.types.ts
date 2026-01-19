import type { Mesh, LineSegments } from "three"
import type { FigmaLayer } from "../../../shared/types/figma-layer"

export type ExportFormat = "png" | "glb"

/**
 * Imperative handle exposed by TiltViewer for parent-triggered actions.
 */
export type TiltViewerHandle = {
  exportPNG: () => void
  exportGLB: () => void
}

/**
 * Pure visualization component - renders 3D scene from Figma layer data
 * No application logic, no empty states, no flow control
 */
export interface TiltViewerProps {
  className?: string
  figmaLayers: FigmaLayer[]
  selectedRootIds: string[]
  skinImageUrl: string | null
  /** Root bounds from Figma's absoluteBoundingBox, used for UV mapping alignment */
  skinRootBounds: { x: number; y: number; width: number; height: number } | null
  slabSpacingScale?: number
  focusedSlabIds?: string[]
  onFigmaLayerSelect?: (selection: { figmaLayerId: string | null; mode: "replace" | "toggle" }) => void
  onSceneReady?: () => void
  onSceneBuildProgressBarPercent?: (percent: number) => void
  introNonce?: number
  shatterTrigger?: { figmaLayerIds: string[]; nonce: number } | null
  onShatterComplete?: (figmaLayerId: string) => void
  /**
   * Called when a shatter operation is rejected (e.g., instance-locked layers).
   * Receives a handler that triggers camera shake for tactile "disagreement" feedback.
   */
  onShatterRejected?: (handler: () => void) => void
  /**
   * Enables a bounded back-and-forth auto-rotate that never swings "behind" the topography.
   * The bounds are centered around the current viewing azimuth at the moment this becomes true.
   */
  autoRotateEnabled?: boolean
  /**
   * Increment to trigger a camera reset to default view position.
   */
  resetViewNonce?: number
  /**
   * Enable glass material for no-fill slabs. When false, uses basic material for performance.
   */
  glassEnabled?: boolean
  /**
   * Show skin projection (rendered appearance texture). When false, hides skin meshes.
   */
  skinEnabled?: boolean
}

export type LayerMeshUserData = {
  figmaLayerId: string
  /**
   * Unscaled depth in Figma layer units (layer.depth).
   * Used so slabSpacingScale changes can update Z positions without rebuilding meshes.
   */
  baseDepth: number
  /**
   * Whether this slab has a Figma fill. Used for runtime glass material toggling.
   */
  hasFill: boolean
}

export type LayerMeshPair = {
  box: Mesh
  plane: Mesh
  border: LineSegments
}
