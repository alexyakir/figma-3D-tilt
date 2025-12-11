import type { RefObject } from "react"
import { useCallback, useEffect, useRef, useState, useMemo } from "react"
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
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import type { FigmaLayer } from "../../../shared/types/figma-layer"

interface UseLayerFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  layerIdToMeshMap: RefObject<Map<string, LayerMeshPair>>
  raycasterRef: RefObject<Raycaster>
  mouseRef: RefObject<Vector2>
  externalFocusedLayerId?: string | null
  onFocusChange?: (layerId: string | null) => void
  layers: FigmaLayer[]
  settings: SceneSettings
}

export function useLayerFocus({
  canvasRef,
  sceneRef,
  cameraRef,
  layerIdToMeshMap,
  raycasterRef,
  mouseRef,
  externalFocusedLayerId,
  onFocusChange,
  layers,
  settings,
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
  
  // Memoize colors to avoid recreation
  const colors = useMemo(() => ({
    primary: new Color(primaryColor),
    defaultBorder: new Color(primaryColor).lerp(new Color(0xffffff), 0.4),
    white: new Color(0xffffff)
  }), [primaryColor])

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

  // --- Visual Styling Effect (Consolidated) ---
  // Updates opacity, colors, and borders based on selection/hover state
  useEffect(() => {
    layerIdToMeshMap.current.forEach((pair, layerId) => {
      const layer = layers.find((l) => l.id === layerId)
      if (!layer) return

      const isSelected = layerId === focusedLayerId
      const isHovered = layerId === hoveredLayerId

      // 1. Calculate Opacity
      const effectiveSelected = focusedLayerId === null || isSelected
      const dimFactor = effectiveSelected ? 1.0 : settings.unselectedOpacity

      const hasFill = !!layer.baseColor
      const baseOpacity = hasFill
        ? settings.surfaceOpacity
        : settings.noFillFigmaLayerOpacity
      const finalOpacity = baseOpacity * dimFactor

      // Update Box Material
      const boxMat = pair.box.material as MeshBasicMaterial
      boxMat.opacity = finalOpacity
      boxMat.transparent = finalOpacity < 1
      boxMat.needsUpdate = true

      // Update Plane Material (Skin)
      const planeMat = pair.plane.material as MeshBasicMaterial
      planeMat.opacity = dimFactor
      planeMat.needsUpdate = true

      // 2. Update Border Style
      // pair.border.material is LineBasicMaterial
      const borderMat = pair.border.material as LineBasicMaterial

      // Opacity for border
      borderMat.opacity = dimFactor
      borderMat.transparent = dimFactor < 1

      // Color & Width
      if (isHovered || isSelected) {
        borderMat.color.set(colors.primary)
      } else {
        borderMat.color.set(colors.defaultBorder)
      }
      // Reverted to simple lines
      borderMat.linewidth = 1
      
      borderMat.needsUpdate = true
    })
  }, [
    focusedLayerId,
    hoveredLayerId,
    layers,
    settings,
    layerIdToMeshMap,
    colors
  ])

  // --- Interaction Handlers ---

  // Handle Selection Overlay (Corner Handles)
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
    
    // Create group for handles
    const group = new Group()
    group.position.copy(mesh.position)
    group.rotation.copy(mesh.rotation)
    group.scale.copy(mesh.scale)
    group.renderOrder = 999 // Ensure on top

    // Handle size
    const handleSize = 3
    const handleGeo = new BoxGeometry(handleSize, handleSize, handleSize)
    
    const handleMat = new MeshBasicMaterial({ 
      color: 0xffffff, 
      transparent: true,
      opacity: 0.8,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1000,
      polygonOffsetUnits: -1000
    })
    
    const edgesGeo = new EdgesGeometry(handleGeo)
    const edgesMat = new LineBasicMaterial({ 
      color: colors.primary, 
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
    colors
  ])

  // Click / Drag Detection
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

      const dx = event.clientX - pointerDownPos.x
      const dy = event.clientY - pointerDownPos.y
      const distance = Math.sqrt(dx * dx + dy * dy)
      pointerDownPos = null

      if (distance > CLICK_THRESHOLD_PX) {
        return
      }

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

  // Hover Detection (State Only)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handlePointerMove = (event: PointerEvent) => {
      // Don't update hover state if dragging (optimisation + UX)
      if (isDragging) return 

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
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, layerIdToMeshMap, isDragging])

  // Cursor Update
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (isDragging) {
      canvas.style.cursor = "grabbing"
    } else if (hoveredLayerId) {
      canvas.style.cursor = "pointer"
    } else {
      canvas.style.cursor = "grab"
    }
  }, [hoveredLayerId, isDragging, canvasRef])

  return {
    focusedLayerId,
    setFocusedLayerId,
    removeFocusOverlay,
  }
}
