import { Vector3 } from "three"
import type { FigmaCanvasLayerSnapshot } from "../../shared/types/figma-canvas-layer-snapshot"

/**
 * Scene bounds including min/max coordinates and calculated center point in 3D space
 */
export interface ThreeJSSceneBounds {
  min: Vector3
  max: Vector3
  center: Vector3
  diagonal: number
}

/**
 * Calculates 3D bounding box containing all Figma canvas layers in Three.js space
 */
export function calculateThreeJSSceneBoundsFromFigmaCanvasLayerSnapshots(
  figmaCanvasLayerSnapshots: FigmaCanvasLayerSnapshot[]
): ThreeJSSceneBounds {
  if (figmaCanvasLayerSnapshots.length === 0) {
    return {
      min: new Vector3(0, 0, 0),
      max: new Vector3(0, 0, 0),
      center: new Vector3(0, 0, 0),
      diagonal: 0,
    }
  }

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (const figmaCanvasLayerSnapshot of figmaCanvasLayerSnapshots) {
    const { absoluteFigmaCanvasBounds, computedPluginSceneDepthIn3DUnits } =
      figmaCanvasLayerSnapshot
    const left = absoluteFigmaCanvasBounds.x
    const right = absoluteFigmaCanvasBounds.x + absoluteFigmaCanvasBounds.width
    const top = absoluteFigmaCanvasBounds.y
    const bottom = absoluteFigmaCanvasBounds.y + absoluteFigmaCanvasBounds.height

    minX = Math.min(minX, left)
    maxX = Math.max(maxX, right)
    minY = Math.min(minY, top)
    maxY = Math.max(maxY, bottom)
    minZ = Math.min(minZ, computedPluginSceneDepthIn3DUnits)
    maxZ = Math.max(maxZ, computedPluginSceneDepthIn3DUnits)
  }

  const min = new Vector3(minX, minY, minZ)
  const max = new Vector3(maxX, maxY, maxZ)
  const center = new Vector3(
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2
  )

  const diagonal = Math.sqrt(
    Math.pow(maxX - minX, 2) + 
    Math.pow(maxY - minY, 2) + 
    Math.pow(maxZ - minZ, 2)
  )

  return { min, max, center, diagonal }
}

/**
 * Converts Figma coordinates (top-left origin, +Y pointing down) 
 * to Three.js coordinates (center origin, +Y pointing up)
 */
export function convertFigmaCanvasCoordinatesToThreeJSSpace(
  figmaX: number,
  figmaY: number,
  figmaZ: number,
  sceneCenter: Vector3
): Vector3 {
  return new Vector3(
    figmaX - sceneCenter.x,
    -(figmaY - sceneCenter.y), // Flip Y axis
    figmaZ
  )
}

/**
 * Gets Three.js mesh center position from Figma node bounds
 */
export function getFigmaCanvasLayerSnapshotMeshCenter(
  figmaCanvasLayerSnapshot: FigmaCanvasLayerSnapshot
): { x: number; y: number; z: number } {
  return {
    x:
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.x +
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.width / 2,
    y:
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.y +
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.height / 2,
    z: figmaCanvasLayerSnapshot.computedPluginSceneDepthIn3DUnits,
  }
}

/**
 * Calculates optimal Three.js camera distance to fit entire scene in view
 */
export function calculateThreeJSCameraDistance(
  sceneDiagonal: number,
  fov: number,
  distanceMultiplier: number = 1.5
): number {
  const fovRadians = (fov * Math.PI) / 180
  const distance = (sceneDiagonal / 2) / Math.tan(fovRadians / 2)
  return distance * distanceMultiplier
}

/**
 * Positions Three.js camera at default angle (45 degrees) viewing scene center
 * Note: Meshes are already centered at origin (0,0,0) so camera positions relative to origin
 */
export function positionThreeJSCameraAtDefaultAngle(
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

