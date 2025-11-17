import { useCallback, useEffect, useRef, useState } from "react"
import type { MutableRefObject, RefObject } from "react"
import {
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
} from "three"
import type { SceneSettings } from "../../utils/3d-visualization-styling"

interface UseLayerFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: MutableRefObject<Scene | null>
  cameraRef: MutableRefObject<PerspectiveCamera | null>
  layerIdToMeshMap: MutableRefObject<Map<string, Mesh>>
  raycasterRef: MutableRefObject<Raycaster>
  mouseRef: MutableRefObject<Vector2>
  settings: SceneSettings
}

export function useLayerFocus({
  canvasRef,
  sceneRef,
  cameraRef,
  layerIdToMeshMap,
  raycasterRef,
  mouseRef,
  settings,
}: UseLayerFocusOptions) {
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  const focusOverlayRef = useRef<Mesh | null>(null)

  const removeFocusOverlay = useCallback(() => {
    const overlay = focusOverlayRef.current
    const scene = sceneRef.current
    if (overlay && scene) {
      scene.remove(overlay)
      overlay.geometry.dispose()
      ;(overlay.material as MeshBasicMaterial).dispose()
      focusOverlayRef.current = null
    }
  }, [sceneRef])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    removeFocusOverlay()
    if (!focusedLayerId) {
      return
    }

    const mesh = layerIdToMeshMap.current.get(focusedLayerId)
    if (!mesh) {
      return
    }

    const overlayGeometry = mesh.geometry.clone()
    const overlayMaterial = new MeshBasicMaterial({
      color: settings.focusedFigmaCanvasLayerColor,
      opacity: 0.35,
      transparent: true,
      depthWrite: false,
    })
    const overlayMesh = new Mesh(overlayGeometry, overlayMaterial)
    overlayMesh.position.copy(mesh.position)
    overlayMesh.rotation.copy(mesh.rotation)
    overlayMesh.scale.copy(mesh.scale.clone().multiplyScalar(1.02))
    scene.add(overlayMesh)
    focusOverlayRef.current = overlayMesh
  }, [
    focusedLayerId,
    removeFocusOverlay,
    sceneRef,
    layerIdToMeshMap,
    settings.focusedFigmaCanvasLayerColor,
  ])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      const meshes = Array.from(layerIdToMeshMap.current.values())

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object as Mesh
        const layerId = intersectedMesh.userData.layerId as string
        setFocusedLayerId(layerId)
      } else {
        setFocusedLayerId(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, layerIdToMeshMap])

  return {
    focusedLayerId,
    setFocusedLayerId,
    removeFocusOverlay,
  }
}

