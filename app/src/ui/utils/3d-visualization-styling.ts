/**
 * 3D Visualization Styling Configuration
 * 
 * This file contains ALL styling parameters for the 3D visualization:
 * - Depth spacing between layers (hierarchy and paint order)
 * - Materials (color, opacity, thickness)
 * - Camera (FOV, distance)
 * - Controls (orbit, zoom, pan)
 * - Background and fog
 * - Grid & helpers (debugging aids)
 */
export type ToneMappingMode = "none" | "aces"
export type OutputColorSpaceMode = "srgb" | "linear"

export interface SceneSettings {
  // Materials
  noFillFigmaLayerColor: string
  noFillFigmaLayerOpacity: number
  surfaceOpacity: number
  unselectedOpacity: number
  surfaceThickness: number
  focusedFigmaCanvasLayerColor: string
  
  // Skin (front-face texture showing rendered appearance)
  skinEnabled: boolean
  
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
}

/**
 * Default settings optimized for Figma layer visualization
 */
export const defaultSettings: SceneSettings = {
  // Materials
  noFillFigmaLayerColor: "#EDEDED",
  noFillFigmaLayerOpacity: 0.8,
  surfaceOpacity: 1,
  unselectedOpacity: 0.2,
  surfaceThickness: 20,
  focusedFigmaCanvasLayerColor: "#4A90E2",
  
  // Skin (front-face texture showing rendered appearance)
  skinEnabled: true,
  
  // Camera
  cameraFOV: 50,
  cameraInitialDistance: 1.5,
  
  // Controls
  orbitSpeed: 1.0,
  orbitDamping: 0.1,
  zoomSpeed: 1.0,
  minZoomDistance: 0.15,
  maxZoomDistance: 5.0,
  panEnabled: false,
  autoRotate: false,
  autoRotateSpeed: 1.8,
  
  // Background
  toneMapping: "none",
  toneMappingExposure: 1,
  outputColorSpace: "srgb",
  backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--background-secondary'),
  fogEnabled: false,
  fogColor: "#0000FF",
  fogNear: 10,
  fogFar: 1000,
  
  // Grid & Helpers
  showGrid: false,
  gridSize: 1000,
  showAxes: false,
}

// Re-export depth spacing constants from shared for convenience
export {
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
  PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS,
} from "../../shared/constants"

export function cloneSceneSettings(settings: SceneSettings): SceneSettings {
  return {
    ...settings,
  }
}
