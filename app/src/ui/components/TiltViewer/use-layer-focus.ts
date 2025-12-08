import type { RefObject } from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
} from "three"
import type { LayerMeshPair } from "./tilt-viewer.types"

interface UseLayerFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  layerIdToMeshMap: RefObject<Map<string, LayerMeshPair>>
  raycasterRef: RefObject<Raycaster>
  mouseRef: RefObject<Vector2>
  highlightColor: string
  externalFocusedLayerId?: string | null
  onFocusChange?: (layerId: string | null) => void
}

export function useLayerFocus({
  canvasRef,
  sceneRef,
  cameraRef,
  layerIdToMeshMap,
  raycasterRef,
  mouseRef,
  highlightColor,
  externalFocusedLayerId,
  onFocusChange,
}: UseLayerFocusOptions) {
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(
    typeof externalFocusedLayerId !== "undefined" ? externalFocusedLayerId : null
  )
  const focusOverlayRef = useRef<Group | null>(null)

  useEffect(() => {
    if (typeof externalFocusedLayerId === "undefined") {
      return
    }

    setFocusedLayerId(externalFocusedLayerId ?? null)
  }, [externalFocusedLayerId])

  const updateFocus = useCallback(
    (nextLayerId: string | null) => {
      setFocusedLayerId(nextLayerId)
      onFocusChange?.(nextLayerId)
    },
    [onFocusChange]
  )

  const removeFocusOverlay = useCallback(() => {
    const scene = sceneRef.current
    if (scene && focusOverlayRef.current) {
      scene.remove(focusOverlayRef.current)
      focusOverlayRef.current.traverse((child) => {
        if (child instanceof Mesh) {
          child.geometry.dispose()
          ;(child.material as MeshBasicMaterial).dispose()
        }
      })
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

    const meshPair = layerIdToMeshMap.current.get(focusedLayerId)
    if (!meshPair) {
      return
    }
    const mesh = meshPair.box
    const geometry = mesh.geometry as BoxGeometry
    
    // Create group for spheres
    const group = new Group()
    group.position.copy(mesh.position)
    group.rotation.copy(mesh.rotation)
    group.scale.copy(mesh.scale)
    group.renderOrder = 999 // Ensure on top

    // Sphere size relative to thickness, or fixed?
    // Thickness is ~20. Sphere radius 3 looks good.
    const sphereGeo = new SphereGeometry(3, 16, 16)
    const sphereMat = new MeshBasicMaterial({ color: highlightColor, depthTest: false })

    const { width, height, depth } = geometry.parameters
    const hw = width / 2
    const hh = height / 2
    const hd = depth / 2

    const corners = [
      [hw, hh, hd], [hw, hh, -hd], [hw, -hh, hd], [hw, -hh, -hd],
      [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, hd], [-hw, -hh, -hd]
    ]

    corners.forEach(([x, y, z]) => {
      const s = new Mesh(sphereGeo, sphereMat)
      s.position.set(x, y, z)
      group.add(s)
    })

    scene.add(group)
    focusOverlayRef.current = group

  }, [
    focusedLayerId,
    removeFocusOverlay,
    sceneRef,
    layerIdToMeshMap,
    highlightColor,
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
      const meshes = Array.from(layerIdToMeshMap.current.values()).map(
        (pair) => pair.box
      )

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object as Mesh
        const layerId = intersectedMesh.userData.layerId as string
        updateFocus(layerId)
      } else {
        updateFocus(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, layerIdToMeshMap, updateFocus])

  return {
    focusedLayerId,
    setFocusedLayerId,
    removeFocusOverlay,
  }
}
