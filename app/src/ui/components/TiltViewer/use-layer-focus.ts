import type { RefObject } from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  BoxGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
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
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const focusOverlayRef = useRef<Group | null>(null)

  const primaryColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--primary")
    .trim()
  const defaultBorderColorRef = useRef(new Color(primaryColor).lerp(new Color(0xffffff), 0.4))
  const hoverBorderColorRef = useRef(new Color(primaryColor))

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
        if (child instanceof Mesh || child instanceof LineSegments) {
          child.geometry.dispose()
          ;(child.material as MeshBasicMaterial | LineBasicMaterial).dispose()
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
    
    // Create group for handles (instead of spheres)
    const group = new Group()
    group.position.copy(mesh.position)
    group.rotation.copy(mesh.rotation)
    group.scale.copy(mesh.scale)
    group.renderOrder = 999 // Ensure on top

    // Handle size (cubes to mimic Figma squares in 3D)
    const handleSize = 6
    const handleGeo = new BoxGeometry(handleSize, handleSize, handleSize)
    
    // Fill Material:
    // 1. depthTest: true - ensures self-occlusion (front faces hide back faces).
    // 2. polygonOffset: true - pulls the mesh "forward" in depth buffer so it overlays scene objects.
    const handleMat = new MeshBasicMaterial({ 
      color: 0xffffff, 
      transparent: true,
      opacity: 0.8,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1000,
      polygonOffsetUnits: -1000
    })
    
    // Border Material:
    // Similar to fill, but we offset it slightly more to prevent z-fighting with the fill.
    const edgesGeo = new EdgesGeometry(handleGeo)
    const edgesMat = new LineBasicMaterial({ 
      color: highlightColor, 
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1002,
      polygonOffsetUnits: -1002
    })

    const { width, height, depth } = geometry.parameters
    const hw = width / 2
    const hh = height / 2
    const hd = depth / 2

    const corners = [
      [hw, hh, hd], [hw, hh, -hd], [hw, -hh, hd], [hw, -hh, -hd],
      [-hw, hh, hd], [-hw, hh, -hd], [-hw, -hh, hd], [-hw, -hh, -hd]
    ]

    corners.forEach(([x, y, z]) => {
      const s = new Mesh(handleGeo, handleMat)
      s.position.set(x, y, z)
      
      const border = new LineSegments(edgesGeo, edgesMat)
      s.add(border)
      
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

  // Click detection with movement threshold to distinguish from drag/pan
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const CLICK_THRESHOLD_PX = 5
    let pointerDownPos: { x: number; y: number } | null = null

    const handlePointerDown = (event: PointerEvent) => {
      pointerDownPos = { x: event.clientX, y: event.clientY }
      setIsDragging(true)
    }

    const handlePointerUp = (event: PointerEvent) => {
      setIsDragging(false)

      if (!pointerDownPos) return

      // Check if mouse moved too much (was a drag, not a click)
      const dx = event.clientX - pointerDownPos.x
      const dy = event.clientY - pointerDownPos.y
      const distance = Math.sqrt(dx * dx + dy * dy)
      pointerDownPos = null

      if (distance > CLICK_THRESHOLD_PX) {
        // Was a drag/pan, not a click - ignore
        return
      }

      // It's a click - do raycast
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

    canvas.addEventListener("pointerdown", handlePointerDown)
    canvas.addEventListener("pointerup", handlePointerUp)
    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown)
      canvas.removeEventListener("pointerup", handlePointerUp)
    }
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, layerIdToMeshMap, updateFocus])

  // Hover detection
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handlePointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      if (!camera) return

      const meshes = Array.from(layerIdToMeshMap.current.values()).map(
        (pair) => pair.box
      )

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      const newHoveredId =
        intersects.length > 0
          ? ((intersects[0].object as Mesh).userData.layerId as string)
          : null

      setHoveredLayerId(newHoveredId)

      // Apply hover styling immediately to avoid waiting for state effect tick
      layerIdToMeshMap.current.forEach((pair, layerId) => {
        const borderMat = pair.border.material as LineBasicMaterial
        if (layerId === newHoveredId) {
          borderMat.color.copy(hoverBorderColorRef.current)
          borderMat.linewidth = 4
        } else {
          borderMat.color.copy(defaultBorderColorRef.current)
          borderMat.linewidth = 1
        }
        borderMat.needsUpdate = true
      })
    }

    const handlePointerLeave = () => {
      setHoveredLayerId(null)
    }

    canvas.addEventListener("pointermove", handlePointerMove)
    canvas.addEventListener("pointerleave", handlePointerLeave)
    return () => {
      canvas.removeEventListener("pointermove", handlePointerMove)
      canvas.removeEventListener("pointerleave", handlePointerLeave)
    }
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, layerIdToMeshMap])

  // Update border colors and cursor based on hover/drag state
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    // Update cursor: grabbing during drag, pointer on hover, grab otherwise
    if (isDragging) {
      canvas.style.cursor = "grabbing"
    } else if (hoveredLayerId) {
      canvas.style.cursor = "pointer"
    } else {
      canvas.style.cursor = "grab"
    }

    layerIdToMeshMap.current.forEach((pair, layerId) => {
      const borderMat = pair.border.material as LineBasicMaterial
      if (layerId === hoveredLayerId) {
        borderMat.color.copy(hoverBorderColorRef.current)
        borderMat.linewidth = 4
      } else {
        borderMat.color.copy(defaultBorderColorRef.current)
        borderMat.linewidth = 1
      }
    })
  }, [hoveredLayerId, isDragging, canvasRef, layerIdToMeshMap])

  return {
    focusedLayerId,
    setFocusedLayerId,
    removeFocusOverlay,
  }
}
