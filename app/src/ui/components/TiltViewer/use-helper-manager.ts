import { useCallback, useRef } from "react"
import type { MutableRefObject } from "react"
import { AxesHelper, BoxHelper, GridHelper, Mesh, Scene } from "three"
import type { SceneSettings } from "../../utils/3d-visualization-styling"

/**
 * "Helpers" are Three.js visual debugging tools (dev only):
 * - GridHelper: Floor grid for spatial reference
 * - AxesHelper: X/Y/Z axes indicators (red=X, green=Y, blue=Z)
 * - BoxHelper: Yellow wireframe boxes around meshes
 * 
 * Toggle these via the dev GUI panel (lil-gui) in development mode
 */
interface HelperManagerOptions {
  showGrid: SceneSettings["showGrid"]
  gridSize: SceneSettings["gridSize"]
  showAxes: SceneSettings["showAxes"]
  showBoundingBoxes: SceneSettings["showBoundingBoxes"]
}

export function useHelperManager(
  sceneRef: MutableRefObject<Scene | null>,
  figmaCanvasLayerIdToMeshMapRef: MutableRefObject<Map<string, Mesh>>
) {
  const gridHelperRef = useRef<GridHelper | null>(null)
  const axesHelperRef = useRef<AxesHelper | null>(null)
  const boundingBoxHelpersRef = useRef<BoxHelper[]>([])

  const clearHelpers = useCallback(() => {
    const scene = sceneRef.current
    if (!scene) return

    if (gridHelperRef.current) {
      scene.remove(gridHelperRef.current)
      gridHelperRef.current = null
    }

    if (axesHelperRef.current) {
      scene.remove(axesHelperRef.current)
      axesHelperRef.current = null
    }

    boundingBoxHelpersRef.current.forEach((helper) => scene.remove(helper))
    boundingBoxHelpersRef.current = []
  }, [sceneRef])

  const updateHelpers = useCallback(
    ({ showGrid, gridSize, showAxes, showBoundingBoxes }: HelperManagerOptions) => {
      const scene = sceneRef.current
      if (!scene) return

      if (showGrid && !gridHelperRef.current) {
        gridHelperRef.current = new GridHelper(gridSize, gridSize / 10)
        scene.add(gridHelperRef.current)
      } else if (!showGrid && gridHelperRef.current) {
        scene.remove(gridHelperRef.current)
        gridHelperRef.current = null
      }

      if (showAxes && !axesHelperRef.current) {
        axesHelperRef.current = new AxesHelper(gridSize / 2)
        scene.add(axesHelperRef.current)
      } else if (!showAxes && axesHelperRef.current) {
        scene.remove(axesHelperRef.current)
        axesHelperRef.current = null
      }

      if (showBoundingBoxes && boundingBoxHelpersRef.current.length === 0) {
        figmaCanvasLayerIdToMeshMapRef.current.forEach((mesh) => {
          const boxHelper = new BoxHelper(mesh, 0xffff00)
          scene.add(boxHelper)
          boundingBoxHelpersRef.current.push(boxHelper)
        })
      } else if (!showBoundingBoxes && boundingBoxHelpersRef.current.length > 0) {
        boundingBoxHelpersRef.current.forEach((helper) => scene.remove(helper))
        boundingBoxHelpersRef.current = []
      }
    },
    [figmaCanvasLayerIdToMeshMapRef, sceneRef]
  )

  return {
    updateHelpers,
    clearHelpers,
  }
}
