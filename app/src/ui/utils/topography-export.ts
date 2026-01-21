import {
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Texture,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import logoWatermarkUrl from "../assets/logo-watermark.png"

// Preload logo texture
const textureLoader = new TextureLoader()
let logoTexturePromise: Promise<Texture> | null = null

function getLogoTexture(): Promise<Texture> {
  if (!logoTexturePromise) {
    logoTexturePromise = new Promise((resolve, reject) => {
      textureLoader.load(logoWatermarkUrl, resolve, undefined, reject)
    })
  }
  return logoTexturePromise
}

/**
 * Create a logo plane positioned at bottom-right of camera frustum.
 * The plane is placed slightly in front of the near plane so it overlays all content.
 */
function createLogoPlane(
  camera: PerspectiveCamera,
  logoTexture: Texture
): Mesh {
  // Logo size relative to viewport height (adjust as needed)
  const logoViewportFraction = 0.12

  // Distance from camera (just past near plane to be in front of everything)
  const distance = camera.near + 0.01

  // Calculate frustum dimensions at this distance
  const vFov = (camera.fov * Math.PI) / 180
  const frustumHeight = 2 * Math.tan(vFov / 2) * distance
  const frustumWidth = frustumHeight * camera.aspect

  // Logo dimensions
  const logoHeight = frustumHeight * logoViewportFraction
  const image = logoTexture.image as HTMLImageElement | undefined
  const logoAspect = image?.width && image?.height
    ? image.width / image.height
    : 1
  const logoWidth = logoHeight * logoAspect

  // Offset from edges (comfortable padding)
  const padding = frustumHeight * 0.03

  // Create plane geometry
  const geometry = new PlaneGeometry(logoWidth, logoHeight)
  const material = new MeshBasicMaterial({
    map: logoTexture,
    transparent: true,
    depthTest: false, // Always render on top
    depthWrite: false,
  })
  const logoMesh = new Mesh(geometry, material)

  // Position at bottom-right of frustum
  // Camera looks down -Z, so logo is at negative Z from camera
  const x = frustumWidth / 2 - logoWidth / 2 - padding
  const y = -frustumHeight / 2 + logoHeight / 2 + padding
  const z = -distance

  logoMesh.position.set(x, y, z)

  // Inherit camera's world orientation
  logoMesh.quaternion.copy(camera.quaternion)
  logoMesh.position.applyQuaternion(camera.quaternion)
  logoMesh.position.add(camera.position)

  logoMesh.userData.isExportLogo = true
  logoMesh.renderOrder = 999 // Render last

  return logoMesh
}

/**
 * Trigger a file download from a Blob.
 */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export interface ExportContext {
  canvas: HTMLCanvasElement
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  layersGroup: Group
}

/**
 * Export a Three.js Group as a GLB file and trigger download.
 * Includes logo watermark plane.
 */
export async function exportTopographyAsGLB(ctx: ExportContext): Promise<void> {
  const logoTexture = await getLogoTexture()
  const logoMesh = createLogoPlane(ctx.camera, logoTexture)

  // Clone the group and add logo
  const exportGroup = ctx.layersGroup.clone(true)
  exportGroup.add(logoMesh)

  const exporter = new GLTFExporter()
  exporter.parse(
    exportGroup,
    (result) => {
      const blob = new Blob([result as ArrayBuffer], { type: "application/octet-stream" })
      downloadBlob(blob, `figma-3d-tilt-${Date.now()}.glb`)

      // Cleanup
      logoMesh.geometry.dispose()
        ; (logoMesh.material as MeshBasicMaterial).dispose()
    },
    (error) => {
      console.error("GLB export failed:", error)
    },
    { binary: true }
  )
}

/**
 * Capture a WebGL canvas as a PNG and trigger download.
 * Includes logo watermark overlay.
 * Renders at 4x resolution for crisp exports.
 */
export async function exportTopographyAsPNG(ctx: ExportContext): Promise<void> {
  const EXPORT_SCALE = 4 // 4x resolution for high-quality exports

  const logoTexture = await getLogoTexture()
  const logoMesh = createLogoPlane(ctx.camera, logoTexture)

  // Temporarily add logo to scene
  ctx.scene.add(logoMesh)

  // Save current renderer size
  const currentSize = ctx.renderer.getSize(new Vector2())
  const currentPixelRatio = ctx.renderer.getPixelRatio()

  // Temporarily increase resolution for export
  const exportWidth = currentSize.x * EXPORT_SCALE
  const exportHeight = currentSize.y * EXPORT_SCALE

  ctx.renderer.setSize(exportWidth, exportHeight, false)
  ctx.renderer.setPixelRatio(1) // Already scaled up, no need for additional pixel ratio

  // Update camera aspect for new size
  const originalAspect = ctx.camera.aspect
  ctx.camera.aspect = exportWidth / exportHeight
  ctx.camera.updateProjectionMatrix()

  // Render at high resolution
  ctx.renderer.render(ctx.scene, ctx.camera)

  // Capture high-res image
  const dataUrl = ctx.canvas.toDataURL("image/png")
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = `figma-3d-tilt-${Date.now()}.png`
  link.click()

  // Restore original renderer settings
  ctx.renderer.setSize(currentSize.x, currentSize.y, false)
  ctx.renderer.setPixelRatio(currentPixelRatio)

  // Restore camera aspect
  ctx.camera.aspect = originalAspect
  ctx.camera.updateProjectionMatrix()

  // Render once more to restore display
  ctx.scene.remove(logoMesh)
  ctx.renderer.render(ctx.scene, ctx.camera)

  // Cleanup
  logoMesh.geometry.dispose()
    ; (logoMesh.material as MeshBasicMaterial).dispose()
}
