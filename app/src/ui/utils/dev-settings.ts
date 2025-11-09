import GUI from "lil-gui"

/**
 * Comprehensive settings for Three.js scene appearance and behavior
 */
export interface SceneSettings {
  // Materials
  surfaceColor: string
  surfaceOpacity: number
  surfaceMetalness: number
  surfaceRoughness: number
  focusedLayerColor: string
  
  // Depth & Spacing
  depthScale: number
  depthScaleMultiplier: number
  
  // Lighting
  ambientLightIntensity: number
  ambientLightColor: string
  directionalLightIntensity: number
  directionalLightColor: string
  directionalLightPosition: { x: number; y: number; z: number }
  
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
  // Materials
  surfaceColor: "#CCCCCC",
  surfaceOpacity: 1.0,
  surfaceMetalness: 0.0,
  surfaceRoughness: 0.7,
  focusedLayerColor: "#4A90E2",
  
  // Depth & Spacing
  depthScale: 10,
  depthScaleMultiplier: 1.0,
  
  // Lighting
  ambientLightIntensity: 0.6,
  ambientLightColor: "#FFFFFF",
  directionalLightIntensity: 0.8,
  directionalLightColor: "#FFFFFF",
  directionalLightPosition: { x: 100, y: 200, z: 100 },
  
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
  autoRotateSpeed: 2.0,
  
  // Background
  backgroundColor: "#2C2C2C",
  fogEnabled: false,
  fogColor: "#000000",
  fogNear: 10,
  fogFar: 1000,
  
  // Grid & Helpers
  showGrid: false,
  gridSize: 1000,
  showAxes: false,
  showBoundingBoxes: false,
}

/**
 * Creates development GUI for real-time scene tweaking
 * Only shown in development mode
 */
export function createDevGUI(
  settings: SceneSettings,
  onChange: (settings: SceneSettings) => void
): GUI | null {
  // Only show in development
  if (import.meta.env.PROD) {
    return null
  }

  const gui = new GUI({ title: "Scene Settings", width: 320 })

  // Materials folder
  const materials = gui.addFolder("Materials")
  materials.addColor(settings, "surfaceColor").onChange(() => onChange(settings))
  materials.add(settings, "surfaceOpacity", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.add(settings, "surfaceMetalness", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.add(settings, "surfaceRoughness", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.addColor(settings, "focusedLayerColor").onChange(() => onChange(settings))

  // Depth folder
  const depth = gui.addFolder("Depth & Spacing")
  depth.add(settings, "depthScale", 1, 50, 1).onChange(() => onChange(settings))
  depth.add(settings, "depthScaleMultiplier", 0.1, 5, 0.1).onChange(() => onChange(settings))

  // Lighting folder
  const lighting = gui.addFolder("Lighting")
  lighting.add(settings, "ambientLightIntensity", 0, 2, 0.1).onChange(() => onChange(settings))
  lighting.addColor(settings, "ambientLightColor").onChange(() => onChange(settings))
  lighting.add(settings, "directionalLightIntensity", 0, 2, 0.1).onChange(() => onChange(settings))
  lighting.addColor(settings, "directionalLightColor").onChange(() => onChange(settings))
  
  const lightPos = lighting.addFolder("Directional Light Position")
  lightPos.add(settings.directionalLightPosition, "x", -500, 500, 10).onChange(() => onChange(settings))
  lightPos.add(settings.directionalLightPosition, "y", -500, 500, 10).onChange(() => onChange(settings))
  lightPos.add(settings.directionalLightPosition, "z", -500, 500, 10).onChange(() => onChange(settings))

  // Camera folder
  const camera = gui.addFolder("Camera")
  camera.add(settings, "cameraFOV", 20, 120, 1).onChange(() => onChange(settings))
  camera.add(settings, "cameraInitialDistance", 0.5, 5, 0.1).onChange(() => onChange(settings))

  // Controls folder
  const controls = gui.addFolder("Controls")
  controls.add(settings, "orbitSpeed", 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, "orbitDamping", 0, 0.5, 0.01).onChange(() => onChange(settings))
  controls.add(settings, "zoomSpeed", 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, "minZoomDistance", 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, "maxZoomDistance", 2, 10, 0.5).onChange(() => onChange(settings))
  controls.add(settings, "panEnabled").onChange(() => onChange(settings))
  controls.add(settings, "autoRotate").onChange(() => onChange(settings))
  controls.add(settings, "autoRotateSpeed", 0.5, 10, 0.5).onChange(() => onChange(settings))

  // Background folder
  const background = gui.addFolder("Background")
  background.addColor(settings, "backgroundColor").onChange(() => onChange(settings))
  background.add(settings, "fogEnabled").onChange(() => onChange(settings))
  background.addColor(settings, "fogColor").onChange(() => onChange(settings))
  background.add(settings, "fogNear", 1, 500, 10).onChange(() => onChange(settings))
  background.add(settings, "fogFar", 100, 2000, 100).onChange(() => onChange(settings))

  // Grid & Helpers folder
  const helpers = gui.addFolder("Grid & Helpers")
  helpers.add(settings, "showGrid").onChange(() => onChange(settings))
  helpers.add(settings, "gridSize", 100, 5000, 100).onChange(() => onChange(settings))
  helpers.add(settings, "showAxes").onChange(() => onChange(settings))
  helpers.add(settings, "showBoundingBoxes").onChange(() => onChange(settings))

  // Collapse folders by default
  materials.close()
  depth.close()
  lighting.close()
  camera.close()
  controls.close()
  background.close()
  helpers.close()

  return gui
}

