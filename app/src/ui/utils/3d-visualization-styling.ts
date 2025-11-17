import { HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS } from "../../shared/constants"

/**
 * 3D Visualization Styling Configuration
 * 
 * This file contains ALL styling parameters for the 3D visualization:
 * - Depth spacing between layers (hierarchy and paint order)
 * - Materials (color, opacity, metalness, roughness)
 * - Lighting (ambient, directional)
 * - Camera (FOV, distance)
 * - Controls (orbit, zoom, pan)
 * - Background and fog
 * - Grid & helpers (debugging aids)
 */
export type MaterialVariant = "basic" | "lambert" | "standard"
export type ToneMappingMode = "none" | "aces"
export type OutputColorSpaceMode = "srgb" | "linear"

export interface SceneSettings {
  // Materials
  materialVariant: MaterialVariant
  surfaceColor: string
  surfaceOpacity: number
  surfaceMetalness: number
  surfaceRoughness: number
  surfaceThickness: number
  focusedFigmaCanvasLayerColor: string
  
  // Projector
  projectorEnabled: boolean
  projectorFlipY: boolean
  projectorIntensity: number
  projectorFacingMinDot: number
  projectorFacingSmooth: number
  
  // Lighting
  ambientLightEnabled: boolean
  ambientLightIntensity: number
  ambientLightColor: string
  directionalLightEnabled: boolean
  directionalLightIntensity: number
  directionalLightColor: string
  directionalLightPosition: { x: number; y: number; z: number }
  
  // Shadows
  shadowsEnabled: boolean
  shadowSoftness: number
  
  // Camera
  cameraFOV: number
  cameraInitialDistance: number
  
  // Controls
  orbitSpeed: number
  orbitDamping: number
  zoomSpeed: number
  minZoomDistance: number
  maxZoomDistance: number
  panEnabled: boolean
  autoRotate: boolean
  autoRotateSpeed: number
  
  // Background
  toneMapping: ToneMappingMode
  toneMappingExposure: number
  outputColorSpace: OutputColorSpaceMode
  backgroundColor: string
  fogEnabled: boolean
  fogColor: string
  fogNear: number
  fogFar: number
  
  // Grid & Helpers (development only)
  showGrid: boolean
  gridSize: number
  showAxes: boolean
  showBoundingBoxes: boolean
}

/**
 * Default settings optimized for Figma layer visualization
 */
export const defaultSettings: SceneSettings = {
  // Materials - Lambert shading for depth, projector-ready
  materialVariant: "lambert",
  surfaceColor: "#5F6B83",
  surfaceOpacity: 1,
  surfaceMetalness: .25,
  surfaceRoughness: .4,
  surfaceThickness: HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS * 1.5,
  focusedFigmaCanvasLayerColor: "#4A90E2",
  
  // Projector
  projectorEnabled: true,
  projectorFlipY: false,
  projectorIntensity: 1,
  projectorFacingMinDot: 0.35,
  projectorFacingSmooth: 0.1,
  
  // Lighting - single key light + subtle ambient fill
  ambientLightEnabled: true,
  ambientLightIntensity: 0.15,
  ambientLightColor: "#FFFFFF",
  directionalLightEnabled: true,
  directionalLightIntensity: 0.85,
  directionalLightColor: "#FFFFFF",
  directionalLightPosition: { x: 100, y: 200, z: 100 },
  
  // Shadows - soft penumbra
  shadowsEnabled: true,
  shadowSoftness: 3.0,
  
  // Camera
  cameraFOV: 50,
  cameraInitialDistance: 1.5,
  
  // Controls
  orbitSpeed: 1.0,
  orbitDamping: 0.1,
  zoomSpeed: 1.0,
  minZoomDistance: 0.5,
  maxZoomDistance: 5.0,
  panEnabled: false,
  autoRotate: false,
  autoRotateSpeed: 1.8,
  
  // Background
  toneMapping: "none",
  toneMappingExposure: 1,
  outputColorSpace: "srgb",
  backgroundColor: "#F3F4F7",
  fogEnabled: false,
  fogColor: "#0000FF",
  fogNear: 10,
  fogFar: 1000,
  
  // Grid & Helpers
  showGrid: false,
  gridSize: 1000,
  showAxes: false,
  showBoundingBoxes: false,
}

// Re-export depth spacing constants from shared for convenience
export {
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
  PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS,
} from "../../shared/constants"

export function cloneSceneSettings(settings: SceneSettings): SceneSettings {
  return {
    ...settings,
    directionalLightPosition: { ...settings.directionalLightPosition },
  }
}
