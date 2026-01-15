import GUI from "lil-gui"
import { Group } from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import type { SceneSettings } from "./3d-visualization-styling"
import type { RefObject } from "react"

/**
 * Creates development GUI for real-time 3D visualization styling tweaking.
 * Only shown in development mode.
 * 
 * This GUI allows you to adjust all appearance settings for the 3D visualization:
 * - Materials (color, opacity, thickness)
 * - Camera (FOV, distance)
 * - Controls (orbit, zoom, pan)
 * - Background and fog
 * - Grid & helpers (debugging aids)
 * - Export (download GLB)
 */
export function createDevGUI(
  settings: SceneSettings,
  onChange: (settings: SceneSettings) => void,
  layersGroupRef?: RefObject<Group | null>
): GUI {
  const gui = new GUI({ title: "Scene Settings", width: 320 })

  // Export folder (at top for visibility)
  if (layersGroupRef) {
    const exportFolder = gui.addFolder("Export")
    exportFolder.add({
      downloadGLB: () => {
        const group = layersGroupRef.current
        if (!group) {
          console.warn("No layers group to export")
          return
        }

        const exporter = new GLTFExporter()
        exporter.parse(
          group,
          (result) => {
            const blob = new Blob([result as ArrayBuffer], { type: "application/octet-stream" })
            const url = URL.createObjectURL(blob)
            const link = document.createElement("a")
            link.href = url
            link.download = `topography-${Date.now()}.glb`
            link.click()
            URL.revokeObjectURL(url)
          },
          (error) => {
            console.error("GLB export failed:", error)
          },
          { binary: true }
        )
      }
    }, "downloadGLB").name("Download GLB")
  }

  // Materials folder
  const materials = gui.addFolder("Materials")
  materials.addColor(settings, "noFillFigmaLayerColor").name("Figma Layer With No Fill Color").onChange(() => onChange(settings))
  materials.add(settings, "noFillFigmaLayerOpacity", 0, 1, 0.01).name("Figma Layer With No Fill Opacity").onChange(() => onChange(settings))
  materials.add(settings, "surfaceOpacity", 0, 1, 0.01).name("Layer Opacity").onChange(() => onChange(settings))
  materials.add(settings, "unselectedOpacity", 0, 1, 0.01).name("Unselected Opacity").onChange(() => onChange(settings))
  materials.add(settings, "surfaceThickness", 0, 100, 0.5).onChange(() => onChange(settings))
  materials.addColor(settings, "focusedFigmaCanvasLayerColor").name("Focused Highlight Color").onChange(() => onChange(settings))

  const skin = gui.addFolder("Skin Texture")
  skin.add(settings, "skinEnabled").name("Enabled").onChange(() => onChange(settings))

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
  background.add(settings, "fogEnabled").onChange(() => onChange(settings))
  background.addColor(settings, "fogColor").onChange(() => onChange(settings))
  background.add(settings, "fogNear", 1, 500, 10).onChange(() => onChange(settings))
  background.add(settings, "fogFar", 100, 2000, 100).onChange(() => onChange(settings))

  // Grid & Helpers folder
  const helpers = gui.addFolder("Grid & Helpers")
  helpers.add(settings, "showGrid").onChange(() => onChange(settings))
  helpers.add(settings, "gridSize", 100, 5000, 100).onChange(() => onChange(settings))
  helpers.add(settings, "showAxes").onChange(() => onChange(settings))

  // Collapse all folders by default
  materials.close()
  skin.close()
  camera.close()
  controls.close()
  renderer.close()
  background.close()
  helpers.close()

  // Collapse the entire GUI panel by default
  gui.close()

  return gui
}

