import { Color } from "three"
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
export interface SceneSettings {
  // Materials
  surfaceColor: string
  surfaceOpacity: number
  surfaceMetalness: number
  surfaceRoughness: number
  surfaceThickness: number
  focusedFigmaCanvasLayerColor: string
  
  // Depth Colors
  useDepthGradient: boolean
  depthGradientShallowColor: string
  depthGradientDeepColor: string
  depthGradientSaturation: number
  depthGradientLightness: number
  
  // Lighting
  ambientLightIntensity: number
  ambientLightColor: string
  directionalLightIntensity: number
  directionalLightColor: string
  directionalLightPosition: { x: number; y: number; z: number }
  
  // Shadows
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
  // Materials - tuned for PBR shading with visible depth
  surfaceColor: "#CCCCCC",
  surfaceOpacity: 1,
  surfaceMetalness: .25,
  surfaceRoughness: .4,
  surfaceThickness: HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
  focusedFigmaCanvasLayerColor: "#4A90E2",
  
  // Depth Colors - vibrant gradient from shallow to deep
  useDepthGradient: true,
  depthGradientShallowColor: "#00D4FF", // Cyan
  depthGradientDeepColor: "#FF6B00", // Orange
  depthGradientSaturation: 0.7,
  depthGradientLightness: 0.5,
  
  // Lighting - softer setup with more ambient fill
  ambientLightIntensity: 0.6,
  ambientLightColor: "#FFFFFF",
  directionalLightIntensity: 0.8,
  directionalLightColor: "#FFFFFF",
  directionalLightPosition: { x: 100, y: 200, z: 100 },
  
  // Shadows - soft penumbra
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
  backgroundColor: "#fff",
  fogEnabled: false,
  fogColor: "#0000FF",
  fogNear: 10,
  fogFar: 1000,
  
  // Grid & Helpers
  showGrid: true,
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

/**
 * Calculates layer color based on depth position within scene.
 * Creates color gradient from shallow (cool) to deep (warm) layers.
 * 
 * Returns Color instance for efficient use with material.color.copy() or material.color.set()
 */
export function calculateLayerColorFromDepth(
  layerDepth: number,
  sceneMinLayerDepth: number,
  sceneMaxLayerDepth: number,
  settings: SceneSettings
): Color {
  // If gradient disabled, use base color
  if (!settings.useDepthGradient) {
    return new Color(settings.surfaceColor)
  }
  
  const depthRange = sceneMaxLayerDepth - sceneMinLayerDepth
  const normalizedDepth = depthRange > 0 
    ? (layerDepth - sceneMinLayerDepth) / depthRange 
    : 0.5
  
  // Interpolate between shallow and deep colors
  const shallowColor = new Color(settings.depthGradientShallowColor)
  const deepColor = new Color(settings.depthGradientDeepColor)
  
  const color = shallowColor.lerp(deepColor, normalizedDepth)
  
  // Apply saturation and lightness adjustments
  const hsl = { h: 0, s: 0, l: 0 }
  color.getHSL(hsl)
  hsl.s = settings.depthGradientSaturation
  hsl.l = settings.depthGradientLightness + (normalizedDepth * 0.1)
  
  return new Color().setHSL(hsl.h, hsl.s, hsl.l)
}

