import type {
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Texture,
  Color,
  Matrix4,
  Vector3,
} from "three"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import type { MaterialVariant } from "../../utils/3d-visualization-styling"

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
}

export type LayerMeshUserData = {
  layerId: string
  baseColor: Color | null
  baseOpacity: number
}

export type ProjectorUniforms = {
  uProjectorTexture: { value: Texture }
  uProjectorDepthTexture: { value: Texture }
  uProjectorEnabled: { value: boolean }
  uProjectorIntensity: { value: number }
  uProjectorFlipY: { value: boolean }
  uProjectorViewProjection: { value: Matrix4 }
  uProjectorForwardWorld: { value: Vector3 }
  uProjectorFacingMinDot: { value: number }
  uProjectorFacingSmooth: { value: number }
  uProjectorDepthBias: { value: number }
}

export type ProjectorMaterial = (
  | MeshBasicMaterial
  | MeshLambertMaterial
  | MeshStandardMaterial
) & {
  userData: MeshStandardMaterial["userData"] & {
    materialVariant?: MaterialVariant
    projectorPerMeshUniforms?: {
      baseColor: { value: Color }
      baseOpacity: { value: number }
    }
  }
}
