import type { RefObject } from "react"
import { useCallback, useEffect, useRef, useState, useMemo } from "react"
import {
  BoxGeometry,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three"
import type { LayerMeshPair, LayerMeshUserData } from "./tilt-viewer.types"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import { SLAB_SPACING_SLIDER, sliderToScale } from "../../utils/slab-spacing"
import { calculateCameraDistanceToFitBounds } from "../../utils/figma-to-3d-coordinates"
import { createFocusOverlay } from "./focus-overlay"
import { calculateCameraPoseForBounds, useTiltCameraAttachVersion, type TiltCameraAuthority } from "./use-tilt-camera-authority"

interface UseSlabFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: RefObject<Scene | null>
  cameraAuthority: TiltCameraAuthority
  figmaLayerIdToSlabMeshMap: RefObject<Map<string, LayerMeshPair>>
  raycasterRef: RefObject<Raycaster>
  mouseRef: RefObject<Vector2>
  externalFocusedSlabIds?: string[] | null
  onFocusChange?: (selection: { figmaLayerId: string | null; mode: "replace" | "toggle" }) => void
  figmaLayers: FigmaLayer[]
}

type SlabFocusViewSide = "right" | "left" | "top" | "bottom"

type ThreeJSSlabAabb = {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

type ThreeJSProjectedYZRect = {
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

type ThreeJSProjectedXZRect = {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

function getThreeJSSlabAabbFromMesh(
  slabBoxMesh: Mesh,
  slabDepthScale: number | null
): ThreeJSSlabAabb | null {
  const slabGeometry = slabBoxMesh.geometry as BoxGeometry | undefined
  const slabGeometryParams = slabGeometry?.parameters
  if (!slabGeometryParams) return null

  const slabUserData = slabBoxMesh.userData as Partial<LayerMeshUserData>
  const slabCenterZ =
    typeof slabDepthScale === "number" &&
      Number.isFinite(slabDepthScale) &&
      typeof slabUserData.baseDepth === "number"
      ? slabUserData.baseDepth * slabDepthScale
      : slabBoxMesh.position.z

  const slabCenterX = slabBoxMesh.position.x
  const slabCenterY = slabBoxMesh.position.y
  const slabHalfWidth = slabGeometryParams.width / 2
  const slabHalfHeight = slabGeometryParams.height / 2
  const slabHalfDepth = slabGeometryParams.depth / 2

  return {
    minX: slabCenterX - slabHalfWidth,
    maxX: slabCenterX + slabHalfWidth,
    minY: slabCenterY - slabHalfHeight,
    maxY: slabCenterY + slabHalfHeight,
    minZ: slabCenterZ - slabHalfDepth,
    maxZ: slabCenterZ + slabHalfDepth,
  }
}

function getThreeJSProjectedYZRectFromAabb(threeJSSlabAabb: ThreeJSSlabAabb): ThreeJSProjectedYZRect {
  return {
    minY: threeJSSlabAabb.minY,
    maxY: threeJSSlabAabb.maxY,
    minZ: threeJSSlabAabb.minZ,
    maxZ: threeJSSlabAabb.maxZ,
  }
}

function getThreeJSProjectedXZRectFromAabb(threeJSSlabAabb: ThreeJSSlabAabb): ThreeJSProjectedXZRect {
  return {
    minX: threeJSSlabAabb.minX,
    maxX: threeJSSlabAabb.maxX,
    minZ: threeJSSlabAabb.minZ,
    maxZ: threeJSSlabAabb.maxZ,
  }
}

function getThreeJSProjectedYZRectOverlapArea(
  rectA: ThreeJSProjectedYZRect,
  rectB: ThreeJSProjectedYZRect
): number {
  const overlapY = Math.max(0, Math.min(rectA.maxY, rectB.maxY) - Math.max(rectA.minY, rectB.minY))
  const overlapZ = Math.max(0, Math.min(rectA.maxZ, rectB.maxZ) - Math.max(rectA.minZ, rectB.minZ))
  return overlapY * overlapZ
}

function getThreeJSProjectedXZRectOverlapArea(
  rectA: ThreeJSProjectedXZRect,
  rectB: ThreeJSProjectedXZRect
): number {
  const overlapX = Math.max(0, Math.min(rectA.maxX, rectB.maxX) - Math.max(rectA.minX, rectB.minX))
  const overlapZ = Math.max(0, Math.min(rectA.maxZ, rectB.maxZ) - Math.max(rectA.minZ, rectB.minZ))
  return overlapX * overlapZ
}

function pickSlabFocusViewSide(options: {
  focusedSlabAabb: ThreeJSSlabAabb
  otherSlabAabbs: ThreeJSSlabAabb[]
  preferredSlabFocusViewSide?: SlabFocusViewSide
}): SlabFocusViewSide {
  const { focusedSlabAabb, otherSlabAabbs } = options
  const preferredSlabFocusViewSide = options.preferredSlabFocusViewSide ?? "right"
  const threeJSSlabOcclusionEpsilonWorldUnits = 0.01

  const focusedYZRect = getThreeJSProjectedYZRectFromAabb(focusedSlabAabb)
  const focusedXZRect = getThreeJSProjectedXZRectFromAabb(focusedSlabAabb)
  const focusedYZArea = Math.max(1e-6, (focusedYZRect.maxY - focusedYZRect.minY) * (focusedYZRect.maxZ - focusedYZRect.minZ))
  const focusedXZArea = Math.max(1e-6, (focusedXZRect.maxX - focusedXZRect.minX) * (focusedXZRect.maxZ - focusedXZRect.minZ))

  const scoreForSide = (slabFocusViewSide: SlabFocusViewSide) => {
    let totalOverlapArea = 0

    for (const otherSlabAabb of otherSlabAabbs) {
      if (slabFocusViewSide === "right") {
        if (otherSlabAabb.maxX <= focusedSlabAabb.maxX + threeJSSlabOcclusionEpsilonWorldUnits) continue
        const otherYZRect = getThreeJSProjectedYZRectFromAabb(otherSlabAabb)
        totalOverlapArea += getThreeJSProjectedYZRectOverlapArea(focusedYZRect, otherYZRect)
      } else if (slabFocusViewSide === "left") {
        if (otherSlabAabb.minX >= focusedSlabAabb.minX - threeJSSlabOcclusionEpsilonWorldUnits) continue
        const otherYZRect = getThreeJSProjectedYZRectFromAabb(otherSlabAabb)
        totalOverlapArea += getThreeJSProjectedYZRectOverlapArea(focusedYZRect, otherYZRect)
      } else if (slabFocusViewSide === "top") {
        if (otherSlabAabb.maxY <= focusedSlabAabb.maxY + threeJSSlabOcclusionEpsilonWorldUnits) continue
        const otherXZRect = getThreeJSProjectedXZRectFromAabb(otherSlabAabb)
        totalOverlapArea += getThreeJSProjectedXZRectOverlapArea(focusedXZRect, otherXZRect)
      } else {
        if (otherSlabAabb.minY >= focusedSlabAabb.minY - threeJSSlabOcclusionEpsilonWorldUnits) continue
        const otherXZRect = getThreeJSProjectedXZRectFromAabb(otherSlabAabb)
        totalOverlapArea += getThreeJSProjectedXZRectOverlapArea(focusedXZRect, otherXZRect)
      }
    }

    const focusedFaceArea = slabFocusViewSide === "right" || slabFocusViewSide === "left" ? focusedYZArea : focusedXZArea
    const overlapRatio = totalOverlapArea / focusedFaceArea
    return 1 - Math.min(1, overlapRatio)
  }

  const slabFocusViewSideScores = {
    right: scoreForSide("right"),
    left: scoreForSide("left"),
    top: scoreForSide("top"),
    bottom: scoreForSide("bottom"),
  }

  const slabFocusViewSideScoreEpsilon = 0.01
  let bestSlabFocusViewSide = preferredSlabFocusViewSide
  let bestSlabFocusViewScore = slabFocusViewSideScores[preferredSlabFocusViewSide]

  const slabFocusViewSides: SlabFocusViewSide[] = ["right", "left", "top", "bottom"]
  for (const slabFocusViewSide of slabFocusViewSides) {
    const slabFocusViewScore = slabFocusViewSideScores[slabFocusViewSide]
    if (slabFocusViewScore > bestSlabFocusViewScore + slabFocusViewSideScoreEpsilon) {
      bestSlabFocusViewSide = slabFocusViewSide
      bestSlabFocusViewScore = slabFocusViewScore
    }
  }

  return bestSlabFocusViewSide
}

export function useSlabFocus({
  canvasRef,
  sceneRef,
  cameraAuthority,
  figmaLayerIdToSlabMeshMap,
  raycasterRef,
  mouseRef,
  externalFocusedSlabIds,
  onFocusChange,
  figmaLayers,
}: UseSlabFocusOptions) {
  const cameraAttachVersion = useTiltCameraAttachVersion(cameraAuthority)
  const [focusedSlabIds, setFocusedSlabIds] = useState<string[]>(
    typeof externalFocusedSlabIds !== "undefined" ? externalFocusedSlabIds ?? [] : []
  )
  const [hoveredSlabId, setHoveredSlabId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const focusOverlayMapRef = useRef<Map<string, Group>>(new Map())
  const cameraAnimationRef = useRef<number | null>(null)
  const focusedSlabIdSet = useMemo(() => new Set(focusedSlabIds), [focusedSlabIds])
  const singleFocusedSlabId =
    focusedSlabIds.length === 1 ? focusedSlabIds[0] : null

  const primaryColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--primary")
    .trim()

  // Memoize colors to avoid recreation
  const colors = useMemo(() => ({
    primary: new Color(primaryColor),
    defaultBorder: new Color(primaryColor).lerp(new Color(0xffffff), 0.4),
  }), [primaryColor])

  useEffect(() => {
    if (typeof externalFocusedSlabIds === "undefined") {
      return
    }

    const nextSlabIds = externalFocusedSlabIds ?? []
    setFocusedSlabIds((prev) => {
      if (prev.length !== nextSlabIds.length) {
        return nextSlabIds
      }
      if (prev.every((slabId, index) => slabId === nextSlabIds[index])) {
        return prev
      }
      return nextSlabIds
    })
  }, [externalFocusedSlabIds])

  const updateFocus = useCallback(
    (nextSlabId: string | null, mode: "replace" | "toggle" = "replace") => {
      setFocusedSlabIds((prev) => {
        if (!nextSlabId) {
          return []
        }

        if (mode === "toggle") {
          const alreadySelected = prev.includes(nextSlabId)
          if (alreadySelected) {
            return prev.filter((id) => id !== nextSlabId)
          }
          return [...prev, nextSlabId]
        }

        return [nextSlabId]
      })
      onFocusChange?.({ figmaLayerId: nextSlabId, mode })
    },
    [onFocusChange]
  )

  // --- Visual Styling Effect (Consolidated) ---
  // Updates border colors based on selection/hover state (no dimming)
  useEffect(() => {
    figmaLayerIdToSlabMeshMap.current.forEach((pair, figmaLayerId) => {
      const figmaLayer = figmaLayers.find((l) => l.id === figmaLayerId)
      if (!figmaLayer) return

      const isSelected = focusedSlabIdSet.has(figmaLayerId)
      const isHovered = figmaLayerId === hoveredSlabId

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
    focusedSlabIdSet,
    hoveredSlabId,
    figmaLayers,
    figmaLayerIdToSlabMeshMap,
    colors
  ])

  // --- Interaction Handlers ---

  // Handle Selection Overlay (Corner Handles)
  const removeFocusOverlay = useCallback(() => {
    focusOverlayMapRef.current.forEach((group) => {
      group.removeFromParent()
      group.traverse((child) => {
        if (child instanceof Mesh || child instanceof LineSegments) {
          child.geometry.dispose()
            ; (child.material as MeshBasicMaterial | LineBasicMaterial).dispose()
        }
      })
    })
    focusOverlayMapRef.current.clear()
  }, [])

  useEffect(() => {
    if (!sceneRef.current) return

    removeFocusOverlay()
    if (focusedSlabIds.length === 0) {
      return
    }

    for (const selectedSlabId of focusedSlabIds) {
      const meshPair = figmaLayerIdToSlabMeshMap.current.get(selectedSlabId)
      if (!meshPair) {
        continue
      }

      const group = createFocusOverlay(meshPair.box, colors)

      meshPair.box.add(group)
      focusOverlayMapRef.current.set(selectedSlabId, group)
    }
  }, [
    focusedSlabIds,
    removeFocusOverlay,
    sceneRef,
    figmaLayerIdToSlabMeshMap,
    colors
  ])

  // --- Camera Animation to Selected Slab ---
  useEffect(() => {
    const three = cameraAuthority.getThree()
    const camera = three?.camera ?? null
    const controls = three?.controls ?? null
    if (!camera || !controls) return

    // Cancel any ongoing camera animation
    if (cameraAnimationRef.current !== null) {
      cancelAnimationFrame(cameraAnimationRef.current)
      cameraAnimationRef.current = null
    }

    // Only animate when selecting a layer (not when deselecting)
    if (focusedSlabIds.length === 0) return

    let newTarget: Vector3 | null = null
    let newCameraPos: Vector3 | null = null

    if (focusedSlabIds.length > 1) {
      // Compute bounds directly from mesh world positions
      let minX = Infinity, minY = Infinity, minZ = Infinity
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
      let foundAny = false

      for (const slabId of focusedSlabIds) {
        const meshPair = figmaLayerIdToSlabMeshMap.current.get(slabId)
        if (!meshPair) continue
        foundAny = true

        const box = meshPair.box
        const geom = box.geometry as BoxGeometry
        const { width, height, depth } = geom.parameters
        const pos = box.position

        minX = Math.min(minX, pos.x - width / 2)
        maxX = Math.max(maxX, pos.x + width / 2)
        minY = Math.min(minY, pos.y - height / 2)
        maxY = Math.max(maxY, pos.y + height / 2)
        minZ = Math.min(minZ, pos.z - depth / 2)
        maxZ = Math.max(maxZ, pos.z + depth / 2)
      }

      if (!foundAny) return

      const bounds = {
        min: new Vector3(minX, minY, minZ),
        max: new Vector3(maxX, maxY, maxZ),
      }
      const boundsSize = bounds.max.clone().sub(bounds.min)
      if (boundsSize.lengthSq() === 0) return

      // Isometric corner view for multi-selection
      const isometricDir = new Vector3(1, 1, 1)
      const pose = calculateCameraPoseForBounds({
        bounds: { min: bounds.min, max: bounds.max, diagonal: boundsSize.length() },
        fov: camera.fov,
        aspect: camera.aspect,
        viewportCoverage: 0.75,
        direction: isometricDir,
      })
      newTarget = pose.target
      newCameraPos = pose.position
    } else {
      if (!singleFocusedSlabId) return

      const focusedSlabMeshPair = figmaLayerIdToSlabMeshMap.current.get(singleFocusedSlabId)
      if (!focusedSlabMeshPair) return

      const focusedSlabBoxMesh = focusedSlabMeshPair.box
      const focusedSlabGeometry = focusedSlabBoxMesh.geometry as BoxGeometry
      const focusedSlabGeometryParams = focusedSlabGeometry.parameters
      const focusedSlabWidth = focusedSlabGeometryParams.width
      const focusedSlabHeight = focusedSlabGeometryParams.height
      const focusedSlabThickness = focusedSlabGeometryParams.depth

      const maxDepthScale = sliderToScale(SLAB_SPACING_SLIDER.max)
      const focusedSlabUserData = focusedSlabBoxMesh.userData as Partial<LayerMeshUserData>
      const focusedSlabMaxZ =
        typeof focusedSlabUserData.baseDepth === "number"
          ? focusedSlabUserData.baseDepth * maxDepthScale
          : focusedSlabBoxMesh.position.z

      const focusedSlabAabb = getThreeJSSlabAabbFromMesh(focusedSlabBoxMesh, maxDepthScale)
      if (!focusedSlabAabb) return

      const otherSlabAabbs: ThreeJSSlabAabb[] = []
      figmaLayerIdToSlabMeshMap.current.forEach((pair, figmaLayerId) => {
        if (figmaLayerId === singleFocusedSlabId) return
        const otherSlabAabb = getThreeJSSlabAabbFromMesh(pair.box, maxDepthScale)
        if (otherSlabAabb) {
          otherSlabAabbs.push(otherSlabAabb)
        }
      })

      const slabFocusViewSide = pickSlabFocusViewSide({
        focusedSlabAabb,
        otherSlabAabbs,
        preferredSlabFocusViewSide: "right",
      })

      const focusedSlabCenterX = focusedSlabBoxMesh.position.x
      const focusedSlabCenterY = focusedSlabBoxMesh.position.y
      const slabHalfWidth = focusedSlabWidth / 2
      const slabHalfHeight = focusedSlabHeight / 2
      const slabHalfThickness = focusedSlabThickness / 2

      let slabFocusViewDirection: Vector3 | null = null
      let slabFaceBounds: { min: Vector3; max: Vector3 } | null = null
      let slabProjectedDiagonal = 0

      if (slabFocusViewSide === "left") {
        newTarget = new Vector3(focusedSlabCenterX - slabHalfWidth, focusedSlabCenterY, focusedSlabMaxZ)
        slabFocusViewDirection = new Vector3(-1, 0, 0)
        slabFaceBounds = {
          min: new Vector3(newTarget.x, newTarget.y - slabHalfHeight, newTarget.z - slabHalfThickness),
          max: new Vector3(newTarget.x, newTarget.y + slabHalfHeight, newTarget.z + slabHalfThickness),
        }
        slabProjectedDiagonal = Math.sqrt(
          focusedSlabHeight * focusedSlabHeight + focusedSlabThickness * focusedSlabThickness
        )
      } else if (slabFocusViewSide === "top") {
        newTarget = new Vector3(focusedSlabCenterX, focusedSlabCenterY + slabHalfHeight, focusedSlabMaxZ)
        slabFocusViewDirection = new Vector3(0, 1, 0)
        slabFaceBounds = {
          min: new Vector3(newTarget.x - slabHalfWidth, newTarget.y, newTarget.z - slabHalfThickness),
          max: new Vector3(newTarget.x + slabHalfWidth, newTarget.y, newTarget.z + slabHalfThickness),
        }
        slabProjectedDiagonal = Math.sqrt(
          focusedSlabWidth * focusedSlabWidth + focusedSlabThickness * focusedSlabThickness
        )
      } else if (slabFocusViewSide === "bottom") {
        newTarget = new Vector3(focusedSlabCenterX, focusedSlabCenterY - slabHalfHeight, focusedSlabMaxZ)
        slabFocusViewDirection = new Vector3(0, -1, 0)
        slabFaceBounds = {
          min: new Vector3(newTarget.x - slabHalfWidth, newTarget.y, newTarget.z - slabHalfThickness),
          max: new Vector3(newTarget.x + slabHalfWidth, newTarget.y, newTarget.z + slabHalfThickness),
        }
        slabProjectedDiagonal = Math.sqrt(
          focusedSlabWidth * focusedSlabWidth + focusedSlabThickness * focusedSlabThickness
        )
      } else {
        newTarget = new Vector3(focusedSlabCenterX + slabHalfWidth, focusedSlabCenterY, focusedSlabMaxZ)
        slabFocusViewDirection = new Vector3(1, 0, 0)
        slabFaceBounds = {
          min: new Vector3(newTarget.x, newTarget.y - slabHalfHeight, newTarget.z - slabHalfThickness),
          max: new Vector3(newTarget.x, newTarget.y + slabHalfHeight, newTarget.z + slabHalfThickness),
        }
        slabProjectedDiagonal = Math.sqrt(
          focusedSlabHeight * focusedSlabHeight + focusedSlabThickness * focusedSlabThickness
        )
      }

      if (!newTarget || !slabFocusViewDirection || !slabFaceBounds) return

      // Framing goal:
      // - Center-of-mass stays centered (screen X/Y): we target the slab face center.
      // - Scale feels right (50%–60% viewport coverage): fit slab bounds with ~55% coverage.
      // - Aspect-ratio aware: use bounds-fit rather than a single diagonal heuristic.
      //
      // IMPORTANT: use focusedSlabMaxZ so the target doesn't drift while spacing slider animates.
      // IMPORTANT: target the visible face center to avoid camera penetration on large slabs.
      const t = Math.max(0, Math.min(1, (slabProjectedDiagonal - 80) / (400 - 80)))
      const viewportCoverage = 0.35 + (0.55 - 0.35) * t

      const slabFitDistance = calculateCameraDistanceToFitBounds({
        bounds: slabFaceBounds,
        fov: camera.fov,
        aspect: camera.aspect,
        cameraDirection: slabFocusViewDirection,
        target: newTarget,
        viewportCoverage,
      })

      const safeDistance = Math.max(slabFitDistance, 1)
      newCameraPos = newTarget.clone().add(slabFocusViewDirection.clone().multiplyScalar(safeDistance))
    }

    if (!newTarget || !newCameraPos) {
      return
    }

    // Capture starting pose for animation interpolation.
    const startTarget = controls.target.clone()
    const startCameraPos = camera.position.clone()

    // Remove zoom limits during animation to allow close zoom
    const savedMinDistance = controls.minDistance
    cameraAuthority.mutateControls((controlsNow) => {
      controlsNow.minDistance = 0
    })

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

      cameraAuthority.setPose({ target: currentTarget, position: currentPos })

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
      cameraAuthority.mutateControls((controlsNow) => {
        controlsNow.minDistance = savedMinDistance
      })
    }
  }, [
    focusedSlabIds,
    focusedSlabIdSet,
    singleFocusedSlabId,
    cameraAuthority,
    cameraAttachVersion,
    figmaLayerIdToSlabMeshMap,
    figmaLayers,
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

      const camera = cameraAuthority.getThree()?.camera ?? null
      const raycaster = raycasterRef.current
      const meshes = Array.from(figmaLayerIdToSlabMeshMap.current.values()).map(
        (pair) => pair.box
      )

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        let selectedIntersection = intersects[0]
        if (event.shiftKey) {
          const unselectedIntersection = intersects.find((intersect) => {
            const figmaLayerId = (intersect.object as Mesh).userData.figmaLayerId as string
            return !focusedSlabIdSet.has(figmaLayerId)
          })
          if (unselectedIntersection) {
            selectedIntersection = unselectedIntersection
          }
        }

        const intersectedMesh = selectedIntersection.object as Mesh
        const figmaLayerId = intersectedMesh.userData.figmaLayerId as string
        updateFocus(figmaLayerId, event.shiftKey ? "toggle" : "replace")
      } else {
        updateFocus(null, "replace")
      }
    }

    canvas.addEventListener("pointerdown", handlePointerDown)
    canvas.addEventListener("pointerup", handlePointerUp)
    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown)
      canvas.removeEventListener("pointerup", handlePointerUp)
    }
  }, [
    canvasRef,
    cameraAuthority,
    raycasterRef,
    mouseRef,
    figmaLayerIdToSlabMeshMap,
    updateFocus,
    focusedSlabIdSet,
  ])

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

      const camera = cameraAuthority.getThree()?.camera ?? null
      const raycaster = raycasterRef.current
      if (!camera) return

      const meshes = Array.from(figmaLayerIdToSlabMeshMap.current.values()).map(
        (pair) => pair.box
      )

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      const newHoveredSlabId =
        intersects.length > 0
          ? ((intersects[0].object as Mesh).userData.figmaLayerId as string)
          : null

      setHoveredSlabId(newHoveredSlabId)
    }

    const handlePointerLeave = () => {
      setHoveredSlabId(null)
    }

    canvas.addEventListener("pointermove", handlePointerMove)
    canvas.addEventListener("pointerleave", handlePointerLeave)
    return () => {
      canvas.removeEventListener("pointermove", handlePointerMove)
      canvas.removeEventListener("pointerleave", handlePointerLeave)
    }
  }, [canvasRef, cameraAuthority, raycasterRef, mouseRef, figmaLayerIdToSlabMeshMap, isDragging])

  // Cursor Update
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (isDragging) {
      canvas.style.cursor = "grabbing"
    } else if (hoveredSlabId) {
      canvas.style.cursor = "pointer"
    } else {
      canvas.style.cursor = "grab"
    }
  }, [hoveredSlabId, isDragging, canvasRef])

  return {
    focusedSlabIds,
    setFocusedSlabIds,
    removeFocusOverlay,
  }
}
