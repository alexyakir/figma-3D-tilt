import { Vector3 } from "three"
import type { FigmaLayer } from "../../shared/types/figma-layer"

/**
 * Scene bounds including min/max coordinates and calculated center point in 3D space
 */
export interface SceneBounds {
  min: Vector3  // In Three.js space (Y-flipped, centered)
  max: Vector3  // In Three.js space (Y-flipped, centered)
  center: Vector3  // In Figma space (scaled depths, needed for bounds calculation)
  unscaledCenterZ: number  // Unscaled Z center for mesh positioning
  diagonal: number
  sceneMinLayerDepth: number  // Shallowest layer depth in scene
  sceneMaxLayerDepth: number  // Deepest layer depth in scene
}

/**
 * Calculates 3D bounding box containing all layers in Three.js space
 * Returns bounds ALREADY converted to Three.js coordinates (Y-flipped and centered)
 */
export function calculateSceneBounds(
  figmaLayers: FigmaLayer[],
  options?: { depthScale?: number }
): SceneBounds {
  const depthScale = options?.depthScale ?? 1
  if (figmaLayers.length === 0) {
    return {
      min: new Vector3(0, 0, 0),
      max: new Vector3(0, 0, 0),
      center: new Vector3(0, 0, 0),
      unscaledCenterZ: 0,
      diagonal: 0,
      sceneMinLayerDepth: 0,
      sceneMaxLayerDepth: 0,
    }
  }

  // First pass: calculate Figma space bounds to get scene center
  let figmaMinX = Infinity
  let figmaMinY = Infinity
  let figmaMinZ = Infinity
  let figmaMaxX = -Infinity
  let figmaMaxY = -Infinity
  let figmaMaxZ = -Infinity
  let unscaledMinZ = Infinity
  let unscaledMaxZ = -Infinity

  for (const figmaLayer of figmaLayers) {
    const bounds = figmaLayer.visibleBounds
    const left = bounds.x
    const right = bounds.x + bounds.width
    const top = bounds.y
    const bottom = bounds.y + bounds.height

    figmaMinX = Math.min(figmaMinX, left)
    figmaMaxX = Math.max(figmaMaxX, right)
    figmaMinY = Math.min(figmaMinY, top)
    figmaMaxY = Math.max(figmaMaxY, bottom)
    const scaledDepth = figmaLayer.depth * depthScale
    figmaMinZ = Math.min(figmaMinZ, scaledDepth)
    figmaMaxZ = Math.max(figmaMaxZ, scaledDepth)
    // Track unscaled depths for mesh positioning
    unscaledMinZ = Math.min(unscaledMinZ, figmaLayer.depth)
    unscaledMaxZ = Math.max(unscaledMaxZ, figmaLayer.depth)
  }

  // Calculate scene center in Figma space
  const figmaCenter = new Vector3(
    (figmaMinX + figmaMaxX) / 2,
    (figmaMinY + figmaMaxY) / 2,
    (figmaMinZ + figmaMaxZ) / 2
  )
  // Unscaled Z center for mesh positioning (so meshes can be centered independent of scale)
  const unscaledCenterZ = (unscaledMinZ + unscaledMaxZ) / 2

  // Second pass: convert corner points to Three.js space
  // Use centered Z values to match how meshes are positioned
  const centeredMinZ = (unscaledMinZ - unscaledCenterZ) * (options?.depthScale ?? 1)
  const centeredMaxZ = (unscaledMaxZ - unscaledCenterZ) * (options?.depthScale ?? 1)
  const topLeft = figmaToThreeJSCoordinates(figmaMinX, figmaMinY, centeredMinZ, figmaCenter)
  const bottomRight = figmaToThreeJSCoordinates(figmaMaxX, figmaMaxY, centeredMaxZ, figmaCenter)

  // In Three.js space after Y-flip:
  // - topLeft.y is actually the TOP (was min in Figma, becomes max in Three.js)
  // - bottomRight.y is actually the BOTTOM (was max in Figma, becomes min in Three.js)
  const min = new Vector3(
    Math.min(topLeft.x, bottomRight.x),
    Math.min(topLeft.y, bottomRight.y),  // Bottom in Three.js
    Math.min(topLeft.z, bottomRight.z)
  )
  
  const max = new Vector3(
    Math.max(topLeft.x, bottomRight.x),
    Math.max(topLeft.y, bottomRight.y),  // Top in Three.js
    Math.max(topLeft.z, bottomRight.z)
  )

  // Center remains in Figma space - needed for mesh positioning via figmaToThreeJSCoordinates
  const center = figmaCenter

  const diagonal = Math.sqrt(
    Math.pow(max.x - min.x, 2) + 
    Math.pow(max.y - min.y, 2) + 
    Math.pow(max.z - min.z, 2)
  )

  return { 
    min, 
    max, 
    center,
    unscaledCenterZ,
    diagonal, 
    sceneMinLayerDepth: figmaMinZ, 
    sceneMaxLayerDepth: figmaMaxZ 
  }
}

/**
 * Converts Figma coordinates (top-left origin, +Y pointing down) 
 * to Three.js coordinates (center origin, +Y pointing up)
 * 
 * Note: Only X and Y are centered via sceneCenter. Z is passed through
 * unchanged because Z centering requires using unscaledCenterZ from SceneBounds
 * (to avoid mixing scaled bounds center with unscaled depth values).
 */
export function figmaToThreeJSCoordinates(
  figmaX: number,
  figmaY: number,
  figmaZ: number,
  sceneCenter: Vector3
): Vector3 {
  return new Vector3(
    figmaX - sceneCenter.x,
    -(figmaY - sceneCenter.y), // Flip Y axis
    figmaZ                      // Z handled separately in mesh creation
  )
}

/**
 * Gets Three.js mesh center position from Figma layer bounds
 */
export function getFigmaLayerMeshCenter(
  figmaLayer: FigmaLayer
): { x: number; y: number; z: number } {
  const bounds = figmaLayer.visibleBounds
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
    z: figmaLayer.depth,
  }
}

/**
 * Calculates optimal camera distance to fit entire scene in view
 */
export function calculateCameraDistance(
  sceneDiagonal: number,
  fov: number,
  distanceMultiplier: number = 1.5
): number {
  const fovRadians = (fov * Math.PI) / 180
  const distance = (sceneDiagonal / 2) / Math.tan(fovRadians / 2)
  return distance * distanceMultiplier
}

/**
 * Calculates the camera distance required to fit the given scene bounds into the viewport,
 * for a specific viewing direction. This accounts for viewport aspect ratio (unlike diagonal-only fit).
 *
 * Assumptions:
 * - Target is at the origin (0,0,0)
 * - Bounds are in the same world space (centered around origin)
 * - cameraDirection is the vector from target -> camera (i.e. camera position when target is origin)
 */
export function calculateCameraDistanceToFitBounds(options: {
  bounds: Pick<SceneBounds, "min" | "max">
  fov: number
  aspect: number
  cameraDirection: Vector3
  target?: Vector3
  viewportCoverage?: number
}): number {
  const { bounds, fov, aspect, cameraDirection } = options
  const viewportCoverage = options.viewportCoverage ?? 1
  const target = options.target ?? new Vector3(0, 0, 0)

  const size = bounds.max.clone().sub(bounds.min)
  if (size.lengthSq() === 0) return 0

  const dir = cameraDirection.clone().normalize()
  if (dir.lengthSq() === 0) return 0

  // Camera forward points from camera -> target. With target at origin, that is -dir.
  const forward = dir.clone().negate().normalize()

  // Build an orthonormal basis (right/up/forward) for the camera orientation.
  let right = new Vector3(0, 1, 0).cross(forward)
  if (right.lengthSq() < 1e-8) {
    // If forward is near world-up, choose a different up axis.
    right = new Vector3(0, 0, 1).cross(forward)
  }
  right.normalize()
  const up = forward.clone().cross(right).normalize()

  const corners = [
    new Vector3(bounds.min.x, bounds.min.y, bounds.min.z).sub(target),
    new Vector3(bounds.min.x, bounds.min.y, bounds.max.z).sub(target),
    new Vector3(bounds.min.x, bounds.max.y, bounds.min.z).sub(target),
    new Vector3(bounds.min.x, bounds.max.y, bounds.max.z).sub(target),
    new Vector3(bounds.max.x, bounds.min.y, bounds.min.z).sub(target),
    new Vector3(bounds.max.x, bounds.min.y, bounds.max.z).sub(target),
    new Vector3(bounds.max.x, bounds.max.y, bounds.min.z).sub(target),
    new Vector3(bounds.max.x, bounds.max.y, bounds.max.z).sub(target),
  ]

  const fovRadians = (fov * Math.PI) / 180
  const tanHalfFov = Math.tan(fovRadians / 2)
  const safeAspect = aspect > 0 ? aspect : 1

  const safeCoverage = Math.max(1e-6, viewportCoverage)

  // Depth-aware fit:
  // For each corner, require that its projected x/y fit inside the frustum at depth (d - p·dir).
  // Solve for d and take the maximum required distance across corners.
  let requiredDistance = 0
  for (const c of corners) {
    const x = Math.abs(c.dot(right))
    const y = Math.abs(c.dot(up))
    const pDotDir = c.dot(dir)

    const reqForY = pDotDir + y / (tanHalfFov * safeCoverage)
    const reqForX = pDotDir + x / (tanHalfFov * safeAspect * safeCoverage)
    requiredDistance = Math.max(requiredDistance, reqForX, reqForY)
  }

  return Math.max(0, requiredDistance)
}

/**
 * Positions camera at default angle (45 degrees) viewing scene center
 * Note: Meshes are already centered at origin (0,0,0) so camera positions relative to origin
 */
export function positionCameraAtDefaultAngle(
  camera: { position: Vector3 },
  distance: number,
  _sceneCenter: Vector3
): void {
  const angle = Math.PI / 4 // 45 degrees
  // Position camera relative to origin since meshes are centered there
  camera.position.set(
    distance * Math.cos(angle),
    distance * Math.sin(angle),
    distance
  )
}

