import GUI from "lil-gui"
import { Group, Mesh, Object3D, Texture, MeshBasicMaterial, CanvasTexture } from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import type { SceneSettings } from "./3d-visualization-styling"
import type { RefObject } from "react"

/**
 * Downscale a texture using canvas for smaller GLB file size.
 * Creates a new texture at the specified scale factor.
 */
function downscaleTexture(texture: Texture, scaleFactor: number): Texture {
  const image = texture.image as HTMLImageElement | HTMLCanvasElement | undefined
  if (!image || !image.width || !image.height) return texture

  const newWidth = Math.floor(image.width * scaleFactor)
  const newHeight = Math.floor(image.height * scaleFactor)

  const canvas = document.createElement("canvas")
  canvas.width = newWidth
  canvas.height = newHeight
  const ctx = canvas.getContext("2d")
  if (!ctx) return texture

  ctx.drawImage(image, 0, 0, newWidth, newHeight)

  const downscaled = new CanvasTexture(canvas)
  downscaled.flipY = texture.flipY
  downscaled.colorSpace = texture.colorSpace
  return downscaled
}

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

    // Standard export - unchanged original behavior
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
            link.download = `figma-3d-tilt-${Date.now()}.glb`
            link.click()
            URL.revokeObjectURL(url)
          },
          (error) => {
            console.error("GLB export failed:", error)
          },
          { binary: true }
        )
      }
    }, "downloadGLB").name("Standard")

    // Gallery export - optimized for external viewers like Framer
    exportFolder.add({
      downloadGalleryGLB: async () => {
        const group = layersGroupRef.current
        if (!group) {
          console.warn("No layers group to export")
          return
        }

        // Clone the group to avoid mutating the live scene
        const clonedGroup = group.clone(true)

        // Gallery optimization constants
        const GALLERY_Z_SPACING_MULTIPLIER = 5
        const TEXTURE_DOWNSCALE_FACTOR = 0.5

        // Walk cloned group: multiply Z positions and strip icons
        clonedGroup.traverse((obj) => {
          // Multiply Z position for better depth buffer precision
          obj.position.z *= GALLERY_Z_SPACING_MULTIPLIER

          // Strip icon children (identified by iconFace userData)
          if (obj.children) {
            const toRemove: Object3D[] = []
            for (const child of obj.children) {
              if (child.userData.iconFace) {
                toRemove.push(child)
              }
            }
            toRemove.forEach((child) => obj.remove(child))
          }
        })

        // Downscale textures in materials
        const processedTextures = new Map<Texture, Texture>()
        clonedGroup.traverse((obj) => {
          if (obj instanceof Mesh && obj.material) {
            const mat = obj.material as MeshBasicMaterial
            if (mat.map && !processedTextures.has(mat.map)) {
              const downscaled = downscaleTexture(mat.map, TEXTURE_DOWNSCALE_FACTOR)
              processedTextures.set(mat.map, downscaled)
            }
            if (mat.map && processedTextures.get(mat.map)) {
              mat.map = processedTextures.get(mat.map)!
              mat.needsUpdate = true
            }
          }
        })

        const exporter = new GLTFExporter()
        exporter.parse(
          clonedGroup,
          (result) => {
            const blob = new Blob([result as ArrayBuffer], { type: "application/octet-stream" })
            const url = URL.createObjectURL(blob)
            const link = document.createElement("a")
            link.href = url
            link.download = `topography-gallery-${Date.now()}.glb`
            link.click()
            URL.revokeObjectURL(url)

            // Cleanup cloned resources
            clonedGroup.traverse((obj) => {
              if (obj instanceof Mesh) {
                obj.geometry?.dispose()
                if (obj.material) {
                  const mat = obj.material as MeshBasicMaterial
                  mat.map?.dispose()
                  mat.dispose()
                }
              }
            })
          },
          (error) => {
            console.error("GLB gallery export failed:", error)
          },
          { binary: true }
        )
      }
    }, "downloadGalleryGLB").name("Gallery (Optimized)")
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

