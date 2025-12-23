import type { RefObject } from "react"
import { useCallback, useEffect, useRef, useState, useMemo } from "react"
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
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
import type { LayerMeshPair, LayerMeshUserData } from "./tilt-viewer.types"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import { SLAB_SPACING_SLIDER, sliderToScale } from "../../constants/slab-spacing"
import {
  calculateCameraDistanceToFitBounds,
  calculateSceneBounds,
  figmaToThreeJSCoordinates,
} from "../../utils/figma-to-3d-coordinates"

interface UseSlabFocusOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  controlsRef: RefObject<OrbitControls | null>
  figmaLayerIdToSlabMeshMap: RefObject<Map<string, LayerMeshPair>>
  raycasterRef: RefObject<Raycaster>
  mouseRef: RefObject<Vector2>
  externalFocusedFigmaLayerIds?: string[] | null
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
  cameraRef,
  controlsRef,
  figmaLayerIdToSlabMeshMap,
  raycasterRef,
  mouseRef,
  externalFocusedFigmaLayerIds,
  onFocusChange,
  figmaLayers,
}: UseSlabFocusOptions) {
  const [focusedFigmaLayerIds, setFocusedFigmaLayerIds] = useState<string[]>(
    typeof externalFocusedFigmaLayerIds !== "undefined" ? externalFocusedFigmaLayerIds ?? [] : []
  )
  const [hoveredFigmaLayerId, setHoveredFigmaLayerId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const focusOverlayMapRef = useRef<Map<string, Group>>(new Map())
  const cameraAnimationRef = useRef<number | null>(null)
  const focusedFigmaLayerIdSet = useMemo(() => new Set(focusedFigmaLayerIds), [focusedFigmaLayerIds])
  const singleFocusedFigmaLayerId =
    focusedFigmaLayerIds.length === 1 ? focusedFigmaLayerIds[0] : null

  const primaryColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--primary")
    .trim()
  
  // Memoize colors to avoid recreation
  const colors = useMemo(() => ({
    primary: new Color(primaryColor),
    defaultBorder: new Color(primaryColor).lerp(new Color(0xffffff), 0.4),
  }), [primaryColor])

  useEffect(() => {
    if (typeof externalFocusedFigmaLayerIds === "undefined") {
      return
    }

    const nextFigmaLayerIds = externalFocusedFigmaLayerIds ?? []
    setFocusedFigmaLayerIds((prev) => {
      if (prev.length !== nextFigmaLayerIds.length) {
        return nextFigmaLayerIds
      }
      if (prev.every((figmaLayerId, index) => figmaLayerId === nextFigmaLayerIds[index])) {
        return prev
      }
      return nextFigmaLayerIds
    })
  }, [externalFocusedFigmaLayerIds])

  const updateFocus = useCallback(
    (nextFigmaLayerId: string | null, mode: "replace" | "toggle" = "replace") => {
      setFocusedFigmaLayerIds((prev) => {
        if (!nextFigmaLayerId) {
          return []
        }

        if (mode === "toggle") {
          const alreadySelected = prev.includes(nextFigmaLayerId)
          if (alreadySelected) {
            return prev.filter((id) => id !== nextFigmaLayerId)
          }
          return [...prev, nextFigmaLayerId]
        }

        return [nextFigmaLayerId]
      })
      onFocusChange?.({ figmaLayerId: nextFigmaLayerId, mode })
    },
    [onFocusChange]
  )

  // --- Visual Styling Effect (Consolidated) ---
  // Updates border colors based on selection/hover state (no dimming)
  useEffect(() => {
    figmaLayerIdToSlabMeshMap.current.forEach((pair, figmaLayerId) => {
      const figmaLayer = figmaLayers.find((l) => l.id === figmaLayerId)
      if (!figmaLayer) return

      const isSelected = focusedFigmaLayerIdSet.has(figmaLayerId)
      const isHovered = figmaLayerId === hoveredFigmaLayerId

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
    focusedFigmaLayerIdSet,
    hoveredFigmaLayerId,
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
          ;(child.material as MeshBasicMaterial | LineBasicMaterial).dispose()
        }
      })
    })
    focusOverlayMapRef.current.clear()
  }, [])

  useEffect(() => {
    if (!sceneRef.current) return

    removeFocusOverlay()
    if (focusedFigmaLayerIds.length === 0) {
      return
    }

    const createLBracketGeometry = (S: number, B: number) => {
      // 14 vertices defining the L-bracket shape
      const positions = new Float32Array([
        // Outer cube corners (0-6), excluding origin which is bitten
        S, 0, 0,  // 0
        0, S, 0,  // 1
        0, 0, S,  // 2
        S, S, 0,  // 3
        S, 0, S,  // 4
        0, S, S,  // 5
        S, S, S,  // 6
        // Bite corners on outer faces (7-9)
        B, 0, 0,  // 7
        0, B, 0,  // 8
        0, 0, B,  // 9
        // L-shape inner corners (10-12)
        B, B, 0,  // 10
        B, 0, B,  // 11
        0, B, B,  // 12
        // Bite inner corner (13)
        B, B, B,  // 13
      ])

      // Triangles (CCW winding for outward-facing normals)
      const indices = new Uint16Array([
        // Outer +X face (x=S): quad 0,4,6,3
        0, 4, 6,  0, 6, 3,
        // Outer +Y face (y=S): quad 1,5,6,3
        1, 5, 6,  1, 6, 3,
        // Outer +Z face (z=S): quad 2,4,6,5
        2, 5, 6,  2, 6, 4,

        // L-shaped face at z=0: 6 vertices forming L
        // Outer part: 0,3,10 and 3,1,8 and 8,10,3
        0, 10, 7,  0, 3, 10,  3, 8, 10,  3, 1, 8,
        // L-shaped face at y=0: 6 vertices forming L
        0, 7, 11,  0, 11, 4,  4, 11, 9,  4, 9, 2,
        // L-shaped face at x=0: 6 vertices forming L
        1, 12, 8,  1, 5, 12,  5, 9, 12,  5, 2, 9,

        // Inner faces (walls of the bite cavity)
        // Inner face at x=B: quad 7,11,13,10
        7, 10, 13,  7, 13, 11,
        // Inner face at y=B: quad 8,10,13,12
        8, 12, 13,  8, 13, 10,
        // Inner face at z=B: quad 9,12,13,11
        9, 11, 13,  9, 13, 12,
      ])

      const geo = new BufferGeometry()
      geo.setAttribute("position", new BufferAttribute(positions, 3))
      geo.setIndex(new BufferAttribute(indices, 1))
      geo.computeVertexNormals()
      return geo
    }

    for (const selectedFigmaLayerId of focusedFigmaLayerIds) {
      const meshPair = figmaLayerIdToSlabMeshMap.current.get(selectedFigmaLayerId)
      if (!meshPair) {
        continue
      }
      const mesh = meshPair.box
      const geometry = mesh.geometry as BoxGeometry

      // Create group for handles
      const group = new Group()
      // Parent to the mesh so it moves with it during animation
      // Position/Rotation are now relative to the mesh (0,0,0)
      group.renderOrder = 999 // Ensure on top

      // L-bracket: outer cube with inner corner cube subtracted
      // Bite is 25% volume = side * 0.63 (cube root of 0.25)
      const outerSize = 4
      const biteSize = outerSize * 0.63  // 25% volume

      const handleMat = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })
      const edgesMat = new LineBasicMaterial({ color: colors.primary })

      const { width, height, depth } = geometry.parameters
      const hw = width / 2
      const hh = height / 2
      const hd = depth / 2

      const bracketGeo = createLBracketGeometry(outerSize, biteSize)
      const bracketEdgesGeo = new EdgesGeometry(bracketGeo, 1)

      const corners = [
        { pos: [hw, hh, hd], scale: [1, 1, 1] },
        { pos: [hw, hh, -hd], scale: [1, 1, -1] },
        { pos: [hw, -hh, hd], scale: [1, -1, 1] },
        { pos: [hw, -hh, -hd], scale: [1, -1, -1] },
        { pos: [-hw, hh, hd], scale: [-1, 1, 1] },
        { pos: [-hw, hh, -hd], scale: [-1, 1, -1] },
        { pos: [-hw, -hh, hd], scale: [-1, -1, 1] },
        { pos: [-hw, -hh, -hd], scale: [-1, -1, -1] },
      ]

      corners.forEach(({ pos: [cx, cy, cz], scale: [sx, sy, sz] }) => {
        // Create mesh with shared geometry
        const bracketMesh = new Mesh(bracketGeo, handleMat)
        const bracketEdges = new LineSegments(bracketEdgesGeo, edgesMat)

        // Scale to flip the bracket for each corner direction
        // Negative scale flips the geometry so bite faces inward
        bracketMesh.scale.set(sx, sy, sz)
        bracketEdges.scale.set(sx, sy, sz)

        // Position so inner faces (at biteSize) are flush with slab corner
        // After scaling, local point (B,B,B) becomes (sx*B, sy*B, sz*B)
        // We want that point at (cx, cy, cz), so offset position accordingly
        const px = cx - sx * biteSize
        const py = cy - sy * biteSize
        const pz = cz - sz * biteSize
        bracketMesh.position.set(px, py, pz)
        bracketEdges.position.set(px, py, pz)

        group.add(bracketMesh)
        group.add(bracketEdges)
      })

      mesh.add(group)
      focusOverlayMapRef.current.set(selectedFigmaLayerId, group)
    }
  }, [
    focusedFigmaLayerIds,
    removeFocusOverlay,
    sceneRef,
    figmaLayerIdToSlabMeshMap,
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
    if (focusedFigmaLayerIds.length === 0) return

    let newTarget: Vector3 | null = null
    let newCameraPos: Vector3 | null = null

    if (focusedFigmaLayerIds.length > 1) {
      const maxDepthScale = sliderToScale(SLAB_SPACING_SLIDER.max)
      const sceneBounds = calculateSceneBounds(figmaLayers, { depthScale: maxDepthScale })
      const selectedLayers = figmaLayers.filter((layer) =>
        focusedFigmaLayerIdSet.has(layer.id)
      )
      if (selectedLayers.length === 0) return

      let figmaMinX = Infinity
      let figmaMinY = Infinity
      let figmaMinZ = Infinity
      let figmaMaxX = -Infinity
      let figmaMaxY = -Infinity
      let figmaMaxZ = -Infinity

      for (const figmaLayer of selectedLayers) {
        const bounds = figmaLayer.visibleBounds
        const left = bounds.x
        const right = bounds.x + bounds.width
        const top = bounds.y
        const bottom = bounds.y + bounds.height

        figmaMinX = Math.min(figmaMinX, left)
        figmaMaxX = Math.max(figmaMaxX, right)
        figmaMinY = Math.min(figmaMinY, top)
        figmaMaxY = Math.max(figmaMaxY, bottom)
        const scaledDepth = figmaLayer.depth * maxDepthScale
        figmaMinZ = Math.min(figmaMinZ, scaledDepth)
        figmaMaxZ = Math.max(figmaMaxZ, scaledDepth)
      }

      const topLeft = figmaToThreeJSCoordinates(
        figmaMinX,
        figmaMinY,
        figmaMinZ,
        sceneBounds.center
      )
      const bottomRight = figmaToThreeJSCoordinates(
        figmaMaxX,
        figmaMaxY,
        figmaMaxZ,
        sceneBounds.center
      )

      const bounds = {
        min: new Vector3(
          Math.min(topLeft.x, bottomRight.x),
          Math.min(topLeft.y, bottomRight.y),
          Math.min(topLeft.z, bottomRight.z)
        ),
        max: new Vector3(
          Math.max(topLeft.x, bottomRight.x),
          Math.max(topLeft.y, bottomRight.y),
          Math.max(topLeft.z, bottomRight.z)
        ),
      }
      const boundsSize = bounds.max.clone().sub(bounds.min)
      if (boundsSize.lengthSq() === 0) return

      newTarget = bounds.min.clone().add(bounds.max).multiplyScalar(0.5)

      // Multi-select framing: lock to top/front/right.
      const selectionDir = new Vector3(1, 1, 1).normalize()
      const viewportCoverage = 0.9

      const fitDistance = calculateCameraDistanceToFitBounds({
        bounds,
        fov: camera.fov,
        aspect: camera.aspect,
        cameraDirection: selectionDir,
        target: newTarget,
        viewportCoverage,
      })

      const safeDistance = Math.max(fitDistance, 1)
      newCameraPos = newTarget.clone().add(selectionDir.clone().multiplyScalar(safeDistance))
    } else {
      if (!singleFocusedFigmaLayerId) return

      const focusedSlabMeshPair = figmaLayerIdToSlabMeshMap.current.get(singleFocusedFigmaLayerId)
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
        if (figmaLayerId === singleFocusedFigmaLayerId) return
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
  }, [
    focusedFigmaLayerIds,
    focusedFigmaLayerIdSet,
    singleFocusedFigmaLayerId,
    cameraRef,
    controlsRef,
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

      const camera = cameraRef.current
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
            return !focusedFigmaLayerIdSet.has(figmaLayerId)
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
    cameraRef,
    raycasterRef,
    mouseRef,
    figmaLayerIdToSlabMeshMap,
    updateFocus,
    focusedFigmaLayerIdSet,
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

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      if (!camera) return

      const meshes = Array.from(figmaLayerIdToSlabMeshMap.current.values()).map(
        (pair) => pair.box
      )

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      const newHoveredFigmaLayerId =
        intersects.length > 0
          ? ((intersects[0].object as Mesh).userData.figmaLayerId as string)
          : null

      setHoveredFigmaLayerId(newHoveredFigmaLayerId)
    }

    const handlePointerLeave = () => {
      setHoveredFigmaLayerId(null)
    }

    canvas.addEventListener("pointermove", handlePointerMove)
    canvas.addEventListener("pointerleave", handlePointerLeave)
    return () => {
      canvas.removeEventListener("pointermove", handlePointerMove)
      canvas.removeEventListener("pointerleave", handlePointerLeave)
    }
  }, [canvasRef, cameraRef, raycasterRef, mouseRef, figmaLayerIdToSlabMeshMap, isDragging])

  // Cursor Update
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (isDragging) {
      canvas.style.cursor = "grabbing"
    } else if (hoveredFigmaLayerId) {
      canvas.style.cursor = "pointer"
    } else {
      canvas.style.cursor = "grab"
    }
  }, [hoveredFigmaLayerId, isDragging, canvasRef])

  return {
    focusedFigmaLayerIds,
    setFocusedFigmaLayerIds,
    removeFocusOverlay,
  }
}
