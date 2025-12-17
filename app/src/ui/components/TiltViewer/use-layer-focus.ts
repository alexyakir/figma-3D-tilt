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
  Vector3,
} from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { LayerMeshPair } from "./tilt-viewer.types"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import { LAYER_SPACING_SLIDER, sliderToScale } from "../../constants/layer-spacing"
import {
  calculateCameraDistanceToFitBounds,
} from "../../utils/figma-to-3d-coordinates"

interface UseLayerFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  controlsRef: RefObject<OrbitControls | null>
  layerIdToMeshMap: RefObject<Map<string, LayerMeshPair>>
  raycasterRef: RefObject<Raycaster>
  mouseRef: RefObject<Vector2>
  externalFocusedLayerId?: string | null
  onFocusChange?: (layerId: string | null) => void
  layers: FigmaLayer[]
}

export function useLayerFocus({
  canvasRef,
  sceneRef,
  cameraRef,
  controlsRef,
  layerIdToMeshMap,
  raycasterRef,
  mouseRef,
  externalFocusedLayerId,
  onFocusChange,
  layers,
}: UseLayerFocusOptions) {
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(
    typeof externalFocusedLayerId !== "undefined" ? externalFocusedLayerId : null
  )
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const focusOverlayRef = useRef<Group | null>(null)
  const cameraAnimationRef = useRef<number | null>(null)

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
  // Updates border colors based on selection/hover state (no dimming)
  useEffect(() => {
    layerIdToMeshMap.current.forEach((pair, layerId) => {
      const layer = layers.find((l) => l.id === layerId)
      if (!layer) return

      const isSelected = layerId === focusedLayerId
      const isHovered = layerId === hoveredLayerId

      // Update Border Style - Color only, no opacity dimming
      const borderMat = pair.border.material as LineBasicMaterial
      if (isHovered || isSelected) {
        borderMat.color.set(colors.primary)
      } else {
        borderMat.color.set(colors.defaultBorder)
      }
      borderMat.linewidth = 1
      borderMat.needsUpdate = true
    })
  }, [
    focusedLayerId,
    hoveredLayerId,
    layers,
    layerIdToMeshMap,
    colors
  ])

  // --- Interaction Handlers ---

  // Handle Selection Overlay (Corner Handles)
  const removeFocusOverlay = useCallback(() => {
    if (focusOverlayRef.current) {
      focusOverlayRef.current.removeFromParent()
      focusOverlayRef.current.traverse((child) => {
        if (child instanceof Mesh || child instanceof LineSegments) {
          child.geometry.dispose()
          ;(child.material as MeshBasicMaterial | LineBasicMaterial).dispose()
        }
      })
      focusOverlayRef.current = null
    }
  }, [])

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
    // Parent to the mesh so it moves with it during animation
    // Position/Rotation are now relative to the mesh (0,0,0)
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

    mesh.add(group)
    focusOverlayRef.current = group
    
  }, [
    focusedLayerId,
    removeFocusOverlay,
    sceneRef,
    layerIdToMeshMap,
    colors
  ])

  // --- Camera Animation to Selected Slab ---
  useEffect(() => {
    const camera = cameraRef.current
    const controls = controlsRef.current
    if (!camera || !controls) return

    // Cancel any ongoing camera animation
    if (cameraAnimationRef.current !== null) {
      cancelAnimationFrame(cameraAnimationRef.current)
      cameraAnimationRef.current = null
    }

    // Only animate when selecting a layer (not when deselecting)
    if (!focusedLayerId) return

    const meshPair = layerIdToMeshMap.current.get(focusedLayerId)
    if (!meshPair) return

    const mesh = meshPair.box
    const geometry = mesh.geometry as BoxGeometry
    const { width, height } = geometry.parameters

    // Get the slab center in world space (mesh is positioned by its center).
    // We'll frame this point so it stays centered in viewport X/Y.
    const slabCenter = mesh.position.clone()

    // Calculate slab's position at max slider scale (slider animates in parallel)
    const maxDepthScale = sliderToScale(LAYER_SPACING_SLIDER.max)
    const slabBaseDepth = (mesh.userData as { baseDepth?: number }).baseDepth ?? 0
    const slabMaxZ = slabBaseDepth * maxDepthScale

    // Framing goal:
    // - Center-of-mass stays centered (screen X/Y): we target slab center.
    // - Scale feels right (50%–60% viewport coverage): fit slab bounds with ~55% coverage.
    // - Aspect-ratio aware: use bounds-fit rather than a single diagonal heuristic.
    //
    // IMPORTANT: use slabMaxZ so the target doesn't drift while spacing slider animates.
    //
    // IMPORTANT: target the RIGHT FACE center (not slab center) to avoid camera penetration
    // on very wide slabs when viewing from +X. This still centers the slab in screen X/Y
    // because points differing only along the view axis share the same projected position.
    const newTarget = new Vector3(slabCenter.x + width / 2, slabCenter.y, slabMaxZ)

    // Selection angle: always view from the RIGHT (+X) so the user gets a consistent "side" framing.
    // Note: this intentionally overrides the current camera angle (the user explicitly wants this).
    const selectionDir = new Vector3(1, 0, 0)

    // Capture starting pose for animation interpolation.
    const startTarget = controls.target.clone()
    const startCameraPos = camera.position.clone()

    const slabThickness = geometry.parameters.depth
    const halfH = height / 2
    const halfT = slabThickness / 2

    // For a pure right-side view, on-screen size is driven by Y (height) and Z (thickness).
    // X (slab width) is along the view direction and should not affect the "feels right" framing.
    const slabBounds = {
      min: new Vector3(newTarget.x, newTarget.y - halfH, newTarget.z - halfT),
      max: new Vector3(newTarget.x, newTarget.y + halfH, newTarget.z + halfT),
    }

    // Adaptive composition driven ONLY by the right-face size (YZ).
    // Fixed coverage can feel too "in your face" on tiny slabs; we give them more breathing room.
    const slabProjectedDiagonal = Math.sqrt(height * height + slabThickness * slabThickness)

    // Tuned by feel in Figma units:
    // - <= ~80: treat as "tiny" (back camera off a bit)
    // - >= ~400: treat as "large" (use the crisp, close framing)
    const t = Math.max(0, Math.min(1, (slabProjectedDiagonal - 80) / (400 - 80)))
    const viewportCoverage = 0.35 + (0.55 - 0.35) * t

    const slabFitDistance = calculateCameraDistanceToFitBounds({
      bounds: slabBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: selectionDir,
      target: newTarget,
      viewportCoverage,
    })

    const safeDistance = Math.max(slabFitDistance, 1)
    const newCameraPos = newTarget.clone().add(selectionDir.clone().multiplyScalar(safeDistance))

    // Remove zoom limits during animation to allow close zoom
    const savedMinDistance = controls.minDistance
    controls.minDistance = 0

    // Animation parameters
    const ANIMATION_DURATION_MS = 600
    const startedAt = performance.now()
    // Reuse the captured start pose above (also used to preserve direction).

    const easeInOut = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

    const tick = (now: number) => {
      const elapsed = now - startedAt
      const t = Math.min(1, elapsed / ANIMATION_DURATION_MS)
      const e = easeInOut(t)

      // Interpolate target first
      const currentTarget = new Vector3().lerpVectors(startTarget, newTarget, e)
      controls.target.copy(currentTarget)

      // Interpolate camera position linearly
      const currentPos = new Vector3().lerpVectors(startCameraPos, newCameraPos, e)
      
      // Add "fly out" arc to avoid clipping through the scene during large transitions
      // especially when moving from back-to-front or across the hierarchy
      const moveDistance = startCameraPos.distanceTo(newCameraPos)
      if (moveDistance > 10) {
        const arcHeight = moveDistance * 0.25 // Pull back by 25% of travel distance
        const extraDist = Math.sin(e * Math.PI) * arcHeight
        
        const dir = currentPos.clone().sub(currentTarget)
        const len = dir.length()
        if (len > 0.001) {
          dir.normalize().multiplyScalar(len + extraDist)
          currentPos.copy(currentTarget).add(dir)
        }
      }

      camera.position.copy(currentPos)
      controls.update()

      if (t < 1) {
        cameraAnimationRef.current = requestAnimationFrame(tick)
      } else {
        cameraAnimationRef.current = null
      }
    }

    cameraAnimationRef.current = requestAnimationFrame(tick)

    return () => {
      if (cameraAnimationRef.current !== null) {
        cancelAnimationFrame(cameraAnimationRef.current)
        cameraAnimationRef.current = null
      }
      controls.minDistance = savedMinDistance
    }
  }, [focusedLayerId, cameraRef, controlsRef, layerIdToMeshMap])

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
