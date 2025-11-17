import GUI from "lil-gui"
import type { SceneSettings } from "./3d-visualization-styling"

/**
 * Creates development GUI for real-time 3D visualization styling tweaking.
 * Only shown in development mode.
 * 
 * This GUI allows you to adjust all appearance settings for the 3D visualization:
 * - Materials (color, opacity, metalness, roughness)
 * - Lighting (ambient, directional)
 * - Camera (FOV, distance)
 * - Controls (orbit, zoom, pan)
 * - Background and fog
 * - Grid & helpers (debugging aids)
 */
export function createDevGUI(
  settings: SceneSettings,
  onChange: (settings: SceneSettings) => void
): GUI {
  const gui = new GUI({ title: "Scene Settings", width: 320 })

  // Materials folder
  const materials = gui.addFolder("Materials")
  materials.add(settings, "materialVariant", ["basic", "lambert", "standard"]).name("Material Type").onChange(() => onChange(settings))
  materials.addColor(settings, "surfaceColor").name("Base Color (if gradient off)").onChange(() => onChange(settings))
  materials.add(settings, "surfaceOpacity", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.add(settings, "surfaceMetalness", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.add(settings, "surfaceRoughness", 0, 1, 0.01).onChange(() => onChange(settings))
  materials.add(settings, "surfaceThickness", 0, 20, 0.5).onChange(() => onChange(settings))
  materials.addColor(settings, "focusedFigmaCanvasLayerColor").name("Focused Layer Color").onChange(() => onChange(settings))

  const projection = gui.addFolder("Front Projection")
  projection.add(settings, "projectorEnabled").name("Enabled").onChange(() => onChange(settings))
  projection.add(settings, "projectorFlipY").name("Flip Y").onChange(() => onChange(settings))
  projection.add(settings, "projectorIntensity", 0, 2, 0.05).name("Intensity").onChange(() => onChange(settings))
  projection.add(settings, "projectorFacingMinDot", 0, 1, 0.01).name("Facing Threshold").onChange(() => onChange(settings))
  projection.add(settings, "projectorFacingSmooth", 0.01, 0.5, 0.01).name("Facing Softness").onChange(() => onChange(settings))

  // Lighting folder
  const lighting = gui.addFolder("Lighting & Shadows")
  lighting.add(settings, "ambientLightEnabled").name("Ambient Enabled").onChange(() => onChange(settings))
  lighting.add(settings, "ambientLightIntensity", 0, 2, 0.1).name("Ambient Intensity").onChange(() => onChange(settings))
  lighting.addColor(settings, "ambientLightColor").name("Ambient Color").onChange(() => onChange(settings))
  lighting.add(settings, "directionalLightEnabled").name("Directional Enabled").onChange(() => onChange(settings))
  lighting.add(settings, "directionalLightIntensity", 0, 2, 0.1).name("Directional Intensity").onChange(() => onChange(settings))
  lighting.addColor(settings, "directionalLightColor").name("Directional Color").onChange(() => onChange(settings))
  lighting.add(settings, "shadowsEnabled").name("Shadows Enabled").onChange(() => onChange(settings))
  lighting.add(settings, "shadowSoftness", 0, 10, 0.5).name("Shadow Softness").onChange(() => onChange(settings))
  
  const lightPos = lighting.addFolder("Directional Light Position")
  lightPos.add(settings.directionalLightPosition, "x", -500, 500, 10).onChange(() => onChange(settings))
  lightPos.add(settings.directionalLightPosition, "y", -500, 500, 10).onChange(() => onChange(settings))
  lightPos.add(settings.directionalLightPosition, "z", -500, 500, 10).onChange(() => onChange(settings))

  // Camera folder
  const camera = gui.addFolder("Camera")
  camera.add(settings, "cameraFOV", 20, 120, 1).onChange(() => onChange(settings))
  camera.add(settings, "cameraInitialDistance", 0.5, 5, 0.1).onChange(() => onChange(settings))

  // Renderer folder
  const renderer = gui.addFolder("Renderer")
  renderer.add(settings, "toneMapping", ["none", "aces"]).name("Tone Mapping").onChange(() => onChange(settings))
  renderer.add(settings, "toneMappingExposure", 0.1, 3, 0.05).name("Exposure").onChange(() => onChange(settings))
  renderer.add(settings, "outputColorSpace", ["srgb", "linear"]).name("Output Color Space").onChange(() => onChange(settings))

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

  // Keep lighting open for immediate tweaking; collapse others by default
  materials.open()
  projection.open()
  lighting.open()
  camera.close()
  controls.close()
  renderer.close()
  background.close()
  helpers.close()

  return gui
}
