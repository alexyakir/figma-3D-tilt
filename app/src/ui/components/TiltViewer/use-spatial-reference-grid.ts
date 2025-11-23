import { useCallback, useRef } from "react"
import type { RefObject } from "react"
import { AxesHelper, GridHelper, Scene } from "three"
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import type { LayerMeshPair } from "./tilt-viewer.types"

/**
 * Spatial Reference Grid for 3D Figma Layer Visualization
 * 
 * Provides visual reference elements to help understand the 3D space:
 * - Grid at bottom: Shows the floor plane beneath all Figma layers
 * - XYZ axes (dev only): Red=X, Green=Y, Blue=Z coordinate indicators
 * 
 * Toggle these via the dev GUI panel in development mode.
 */
interface SpatialReferenceOptions {
  showGrid: SceneSettings["showGrid"]
  gridSize: SceneSettings["gridSize"]
  showAxes: SceneSettings["showAxes"]
  gridBottomYPosition?: number
}

export function useSpatialReferenceGrid(
  sceneRef: RefObject<Scene | null>,
  layerIdToMeshMap: RefObject<Map<string, LayerMeshPair>>
) {
  const gridRef = useRef<GridHelper | null>(null)
  const axesRef = useRef<AxesHelper | null>(null)

  const disposeGrid = useCallback(() => {
    const scene = sceneRef.current
    if (!scene || !gridRef.current) {
      return
    }

    scene.remove(gridRef.current)
    gridRef.current.geometry.dispose()
    if (Array.isArray(gridRef.current.material)) {
      gridRef.current.material.forEach((material) => material.dispose())
    } else {
      gridRef.current.material.dispose()
    }
    gridRef.current = null
  }, [sceneRef])

  const disposeAxes = useCallback(() => {
    const scene = sceneRef.current
    if (!scene || !axesRef.current) {
      return
    }

    scene.remove(axesRef.current)
    axesRef.current.dispose()
    axesRef.current = null
  }, [sceneRef])

  const clearSpatialReference = useCallback(() => {
    disposeGrid()
    disposeAxes()
  }, [disposeAxes, disposeGrid])

  const updateSpatialReference = useCallback(
    ({ showGrid, gridSize, showAxes, gridBottomYPosition }: SpatialReferenceOptions) => {
      const scene = sceneRef.current
      if (!scene) return

      // Grid at bottom of 3D structure
      if (showGrid) {
        if (!gridRef.current) {
          gridRef.current = new GridHelper(gridSize, gridSize / 10)
          scene.add(gridRef.current)
        }
        
        // Position grid at bottom of Figma layer structure
        if (gridBottomYPosition !== undefined) {
          gridRef.current.position.y = gridBottomYPosition
        }
      } else if (!showGrid && gridRef.current) {
        disposeGrid()
      }

      // XYZ axes (dev only)
      if (showAxes && !axesRef.current) {
        axesRef.current = new AxesHelper(gridSize / 2)
        scene.add(axesRef.current)
      } else if (!showAxes && axesRef.current) {
        disposeAxes()
      }
    },
    [disposeAxes, disposeGrid, layerIdToMeshMap, sceneRef]
  )

  return {
    updateSpatialReference,
    clearSpatialReference,
  }
}
