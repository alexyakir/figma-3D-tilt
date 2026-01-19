import { useCallback, useEffect, useRef, useMemo } from "react"
import type { RefObject } from "react"
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  EdgesGeometry,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  Texture,
  TextureLoader,
  Vector3,
  LineSegments,
  LineBasicMaterial,
} from "three"

import type { FigmaLayer } from "../../../shared/types/figma-layer"
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import { getFigmaLayerIcons } from "../../utils/figma-layer-icon"
import {
  calculateSceneBounds,
  figmaToThreeJSCoordinates,
  getFigmaLayerMeshCenter,
  calculateCameraDistanceToFitBounds,
} from "../../utils/figma-to-3d-coordinates"
import type { SceneBounds } from "../../utils/figma-to-3d-coordinates"
import type {
  LayerMeshUserData,
  LayerMeshPair,
} from "./tilt-viewer.types"
import type { TiltSceneHandles } from "./use-tilt-scene"
import { useTiltCameraAttachVersion, type TiltCameraAuthority } from "./use-tilt-camera-authority"

interface UseFigmaLayerSlabsParams {
  figmaLayers: FigmaLayer[]
  settings: SceneSettings
  slabSpacingScale: number
  figmaLayerIdToSlabMeshMap: RefObject<Map<string, LayerMeshPair>>
  skinTextureRef: RefObject<Texture | null>
  /** Root bounds from Figma's absoluteBoundingBox - authoritative for UV mapping */
  skinRootBounds: { x: number; y: number; width: number; height: number } | null
  layersGroupRef: TiltSceneHandles["layersGroupRef"]
  removeFocusOverlay: () => void
  clearSpatialReference: () => void
  updateSpatialReference: (options: {
    showGrid: boolean
    gridSize: number
    showAxes: boolean
    gridBottomYPosition: number
  }) => void
  setGridBottomYPosition: (value: number) => void
  onSceneReady?: () => void
  onSceneBuildProgressBarPercent?: (percent: number) => void
  cameraAuthority: TiltCameraAuthority
  glassEnabled: boolean
}

type Rect = { x: number; y: number; width: number; height: number }

// Read CSS variable directly - no prop drilling needed
const getPrimaryColor = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#0d99ff"

// Shared texture loader and cache to avoid redundant loads during large scene builds
const sharedTextureLoader = new TextureLoader()
const textureCache = new Map<string, Texture>()

const minDepthOffset = 0.01

// Icon rendering constants
const ICON_MAX_SIZE = 16
const ICON_PADDING_FACTOR = 0.7 // 70% of face dimension
const ICON_FACE_OFFSET = 0.1 // Distance from slab face
const ICON_OVERLAY_OFFSET = 0.05 // Overlay depth above icon

export function useFigmaLayerSlabs({
  figmaLayers,
  settings,
  slabSpacingScale,
  figmaLayerIdToSlabMeshMap,
  skinTextureRef,
  skinRootBounds,
  layersGroupRef,
  removeFocusOverlay,
  clearSpatialReference,
  updateSpatialReference,
  setGridBottomYPosition,
  onSceneReady,
  onSceneBuildProgressBarPercent,
  cameraAuthority,
  glassEnabled,
}: UseFigmaLayerSlabsParams) {
  const primaryColor = getPrimaryColor()
  // Calculate default border color (lighter version of primary) to match useLayerFocus
  // This ensures borders look correct immediately upon creation/updates without waiting for hover effects
  const defaultBorderColor = useMemo(() => new Color(primaryColor).lerp(new Color(0xffffff), 0.4), [primaryColor])
  const cameraAttachVersion = useTiltCameraAttachVersion(cameraAuthority)

  const previousFigmaLayersRef = useRef<FigmaLayer[] | null>(null)
  const previousCameraSettingsKeyRef = useRef<string>("")
  const meshCreationAbortRef = useRef<{ cancelled: boolean } | null>(null)
  const latestSlabSpacingScaleRef = useRef<number>(slabSpacingScale)

  useEffect(() => {
    latestSlabSpacingScaleRef.current = slabSpacingScale
  }, [slabSpacingScale])

  const computeVisibleRectsForFigmaLayer = useCallback((current: FigmaLayer, allFigmaLayers: FigmaLayer[]) => {
    let visibleParts: Rect[] = [current.visibleBounds]

    for (let i = 0; i < allFigmaLayers.length; i++) {
      const other = allFigmaLayers[i]
      if (other.id === current.id) continue

      const isAbove = other.depth > current.depth
      const isSameDepthAbove = other.depth === current.depth && other.paintOrder > current.paintOrder
      if (!isAbove && !isSameDepthAbove) continue

      const nextParts: Rect[] = []
      for (const part of visibleParts) {
        nextParts.push(...subtractRect(part, other.visibleBounds))
      }
      visibleParts = nextParts
      if (visibleParts.length === 0) break
    }

    return visibleParts
  }, [])

  const createMeshFromFigmaLayer = useCallback(
    (
      figmaLayer: FigmaLayer,
      sceneBounds: SceneBounds,
      figmaBounds: FigmaCanvasBounds,
      visibleRects: Rect[]
    ): LayerMeshPair | null => {
      const slabThickness = Math.max(0.1, settings.surfaceThickness)
      const geometryBounds = figmaLayer.visibleBounds
      const width = geometryBounds.width
      const height = geometryBounds.height

      // Determine box color and opacity
      // Use baseColor if available, otherwise fallback
      const hasFill = !!figmaLayer.baseColor
      const boxColor = hasFill
        ? new Color(figmaLayer.baseColor!.r, figmaLayer.baseColor!.g, figmaLayer.baseColor!.b)
        : new Color(settings.noFillFigmaLayerColor)

      const baseOpacity = hasFill ? settings.surfaceOpacity : settings.noFillFigmaLayerOpacity

      const boxGeometry = new BoxGeometry(width, height, slabThickness)

      // Use glass material for no-fill slabs (when enabled), basic material for filled slabs
      const boxMaterial = hasFill
        ? new MeshBasicMaterial({
          color: boxColor,
          transparent: baseOpacity < 1,
          opacity: baseOpacity,
        })
        : glassEnabled
          ? new MeshPhysicalMaterial({
            color: 0xffffff,
            transmission: 0.85,
            roughness: 0.35,
            metalness: 0,
            ior: 1.45,
            thickness: slabThickness,
            transparent: true,
          })
          : new MeshBasicMaterial({
            color: new Color(settings.noFillFigmaLayerColor),
            transparent: settings.noFillFigmaLayerOpacity < 1,
            opacity: settings.noFillFigmaLayerOpacity,
          })

      const boxMesh = new Mesh(boxGeometry, boxMaterial)
      boxMesh.layers.enable(1)

      // Add Border (Bounding Box) using standard LineSegments
      const borderGeometry = new EdgesGeometry(boxGeometry)
      const borderMaterial = new LineBasicMaterial({
        color: defaultBorderColor
      })
      const borderMesh = new LineSegments(borderGeometry, borderMaterial)
      borderMesh.raycast = () => { } // Disable raycast so it doesn't block hover/click on box
      boxMesh.add(borderMesh)

      // Create icons on multiple faces (top, left, right)
      // Only create if topography is expanded (spacing > threshold)
      const icons = getFigmaLayerIcons(figmaLayer)
      let iconTexture = textureCache.get(icons.base)
      if (!iconTexture) {
        iconTexture = sharedTextureLoader.load(icons.base)
        textureCache.set(icons.base, iconTexture)
      }

      // Size icons proportionally to each face (with max cap)
      const topIconSize = Math.min(width, slabThickness, ICON_MAX_SIZE) * ICON_PADDING_FACTOR
      const sideIconSize = Math.min(height, slabThickness, ICON_MAX_SIZE) * ICON_PADDING_FACTOR

      // Face configurations: centered on each face
      const faces = [
        {
          name: "top",
          size: topIconSize,
          pos: [0, height / 2 + ICON_FACE_OFFSET, 0],
          rot: [-Math.PI / 2, 0, 0],
        },
        {
          name: "bottom",
          size: topIconSize,
          pos: [0, -height / 2 - ICON_FACE_OFFSET, 0],
          rot: [Math.PI / 2, 0, 0],
        },
        {
          name: "left",
          size: sideIconSize,
          pos: [-width / 2 - ICON_FACE_OFFSET, 0, 0],
          rot: [0, -Math.PI / 2, 0],
        },
        {
          name: "right",
          size: sideIconSize,
          pos: [width / 2 + ICON_FACE_OFFSET, 0, 0],
          rot: [0, Math.PI / 2, 0],
        },
      ] as const

      for (const face of faces) {
        const iconMaterial = new MeshBasicMaterial({
          map: iconTexture,
          transparent: true,
          opacity: 0,  // Start hidden, visibility effect will set initial state
        })
        const iconMesh = new Mesh(new PlaneGeometry(face.size, face.size), iconMaterial)
        iconMesh.position.set(face.pos[0], face.pos[1], face.pos[2])
        iconMesh.rotation.set(face.rot[0], face.rot[1], face.rot[2])
        iconMesh.userData.iconFace = face.name
        iconMesh.raycast = () => { } // Disable raycast so it doesn't block hover/click on box
        boxMesh.add(iconMesh)

        // Add absolute position overlay if present
        if (icons.absoluteOverlay) {
          let overlayTexture = textureCache.get(icons.absoluteOverlay)
          if (!overlayTexture) {
            overlayTexture = sharedTextureLoader.load(icons.absoluteOverlay)
            textureCache.set(icons.absoluteOverlay, overlayTexture)
          }
          const overlayMaterial = new MeshBasicMaterial({
            map: overlayTexture,
            transparent: true,
            opacity: 0,
          })
          const overlayMesh = new Mesh(new PlaneGeometry(face.size, face.size), overlayMaterial)
          overlayMesh.position.copy(iconMesh.position)
          // Offset slightly in face normal direction
          if (face.name === "top") overlayMesh.position.y += ICON_OVERLAY_OFFSET
          else if (face.name === "bottom") overlayMesh.position.y -= ICON_OVERLAY_OFFSET
          else if (face.name === "left") overlayMesh.position.x -= ICON_OVERLAY_OFFSET
          else overlayMesh.position.x += ICON_OVERLAY_OFFSET
          overlayMesh.rotation.copy(iconMesh.rotation)
          overlayMesh.userData.iconFace = face.name
          overlayMesh.userData.isOverlay = true
          overlayMesh.raycast = () => { } // Disable raycast so it doesn't block hover/click on box
          boxMesh.add(overlayMesh)
        }
      }

      const center = getFigmaLayerMeshCenter(figmaLayer)
      // Convert X and Y through centering utility (Z handled separately)
      const centerPositionXY = figmaToThreeJSCoordinates(center.x, center.y, 0, sceneBounds.center)
      // Center Z using unscaled center, then apply scale
      // This ensures meshes are positioned around (0,0,0) in Three.js space
      const centeredDepth = center.z - sceneBounds.unscaledCenterZ
      const scaledCenteredDepth = centeredDepth * latestSlabSpacingScaleRef.current
      boxMesh.position.set(centerPositionXY.x, centerPositionXY.y, scaledCenteredDepth)

      const meshUserData = boxMesh.userData as LayerMeshUserData
      meshUserData.figmaLayerId = figmaLayer.id
      // Store unscaled centered depth - slider effect will multiply by scale
      meshUserData.baseDepth = centeredDepth
      // Store fill state for runtime glass toggling
      meshUserData.hasFill = hasFill

      // Create Skin Geometry from visible rects
      let planeMesh: Mesh
      if (visibleRects.length > 0) {
        const planeGeometry = createFragmentedPlaneGeometry(
          visibleRects,
          geometryBounds,
          figmaBounds
        )
        const planeMaterial = new MeshBasicMaterial({
          transparent: true,
          depthTest: true,
          depthWrite: false,
          side: FrontSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
        planeMesh = new Mesh(planeGeometry, planeMaterial)
        planeMesh.layers.enable(1)
        planeMesh.visible = false

        planeMesh.position.set(
          centerPositionXY.x,
          centerPositionXY.y,
          scaledCenteredDepth + slabThickness / 2 + 0.05
        )

        // Set render order to ensure back-to-front rendering
        planeMesh.renderOrder = figmaLayer.depth

        const activeTexture = skinTextureRef.current
        if (activeTexture) {
          planeMaterial.map = activeTexture
          planeMaterial.needsUpdate = true
          planeMesh.visible = settings.skinEnabled
        }
      } else {
        planeMesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial())
        planeMesh.visible = false
      }

      return { box: boxMesh, plane: planeMesh, border: borderMesh }
    },
    [
      skinTextureRef,
      settings,
      defaultBorderColor,
      glassEnabled,
    ]
  )

  // Scene finalization - called after all meshes are created
  const finalizeSceneSetup = useCallback(
    (bounds: SceneBounds, shouldResetCamera: boolean, cameraSettingsKey: string) => {
      const three = cameraAuthority.getThree()
      if (!three) return

      if (shouldResetCamera) {
        cameraAuthority.resetToDefaultView(bounds, settings.cameraFOV)
      }

      cameraAuthority.setClippingPlanes(bounds.diagonal * 0.01, bounds.diagonal * 10)

      cameraAuthority.setDistanceLimits(
        bounds.diagonal * settings.minZoomDistance,
        bounds.diagonal * settings.maxZoomDistance
      )

      const newGridBottomYPosition = bounds.min.y
      setGridBottomYPosition(newGridBottomYPosition)
      updateSpatialReference({
        showGrid: settings.showGrid,
        gridSize: settings.gridSize,
        showAxes: settings.showAxes,
        gridBottomYPosition: newGridBottomYPosition,
      })

      previousFigmaLayersRef.current = figmaLayers
      previousCameraSettingsKeyRef.current = cameraSettingsKey
    },
    [
      cameraAuthority,
      figmaLayers,
      settings.cameraFOV,
      settings.minZoomDistance,
      settings.maxZoomDistance,
      settings.showGrid,
      settings.gridSize,
      settings.showAxes,
      setGridBottomYPosition,
      updateSpatialReference,
    ]
  )

  // Apply slabSpacingScale changes without rebuilding meshes (slider smoothness)
  useEffect(() => {
    const three = cameraAuthority.getThree()
    const camera = three?.camera ?? null
    const controls = three?.controls ?? null
    if (!camera || !controls) return

    const slabThickness = Math.max(0.1, settings.surfaceThickness)
    const planeZOffset = slabThickness / 2 + 0.05
    const scaledDepthFactor = Math.max(slabSpacingScale, minDepthOffset)

    figmaLayerIdToSlabMeshMap.current.forEach((pair) => {
      const meshUserData = pair.box.userData as LayerMeshUserData
      const scaledDepth = meshUserData.baseDepth * scaledDepthFactor
      pair.box.position.z = scaledDepth
      pair.plane.position.z = scaledDepth + planeZOffset
    })

    // Update camera/controls ranges to match new scene diagonal without resetting view
    const bounds = calculateSceneBounds(figmaLayers, { depthScale: slabSpacingScale })
    cameraAuthority.setClippingPlanes(bounds.diagonal * 0.01, bounds.diagonal * 10)
    cameraAuthority.setDistanceLimits(
      bounds.diagonal * settings.minZoomDistance,
      bounds.diagonal * settings.maxZoomDistance
    )

    // If spacing increased and the scene would overflow the viewport, only zoom OUT to fit.
    // Never zoom in automatically; user intent wins.
    //
    // IMPORTANT: Do NOT overwrite `controls.target` here.
    // Selection focus (useLayerFocus) owns the target while the user is inspecting a slab.
    // Overwriting it causes the camera to swing "behind" the selection during the slider jump.
    const viewportCoverage = 0.9
    const boundsCenter = bounds.min.clone().add(bounds.max).multiplyScalar(0.5)
    const isCenteredOnScene = controls.target.distanceTo(boundsCenter) < Math.max(1e-3, bounds.diagonal * 1e-3)
    const target = isCenteredOnScene ? boundsCenter : controls.target.clone()
    const dir = camera.position.clone().sub(target)

    if (isCenteredOnScene && dir.lengthSq() > 0) {
      dir.normalize()
      const fitDistance = calculateCameraDistanceToFitBounds({
        bounds,
        fov: camera.fov,
        aspect: camera.aspect,
        cameraDirection: dir,
        target,
        viewportCoverage,
      })
      const currentDistance = camera.position.distanceTo(target)
      if (currentDistance < fitDistance) {
        cameraAuthority.setPose({
          position: target.clone().add(dir.multiplyScalar(fitDistance)),
        })
      }
    }
  }, [
    slabSpacingScale,
    figmaLayers,
    cameraAuthority,
    cameraAttachVersion,
    figmaLayerIdToSlabMeshMap,
    settings.surfaceThickness,
    settings.minZoomDistance,
    settings.maxZoomDistance,
  ])

  // Mesh Creation Effect
  useEffect(() => {
    const figmaLayersChanged = previousFigmaLayersRef.current !== figmaLayers
    const cameraSettingsKey = `${settings.cameraFOV}|${settings.cameraInitialDistance}|${settings.minZoomDistance}|${settings.maxZoomDistance}`
    const cameraSettingsChanged = previousCameraSettingsKeyRef.current !== cameraSettingsKey
    const shouldResetCamera = figmaLayersChanged || cameraSettingsChanged || previousFigmaLayersRef.current === null
    const layersGroup = layersGroupRef.current
    const three = cameraAuthority.getThree()
    if (!three || !layersGroup) {
      return
    }

    // Abort any in-progress mesh creation
    if (meshCreationAbortRef.current) {
      meshCreationAbortRef.current.cancelled = true
    }

    const disposeMeshPair = (pair: LayerMeshPair) => {
      layersGroup.remove(pair.box)
      layersGroup.remove(pair.plane)
      pair.box.geometry.dispose()
      disposeMaterial(pair.box.material)
      pair.border.geometry.dispose()
      disposeMaterial(pair.border.material)
      pair.plane.geometry.dispose()
      disposeMaterial(pair.plane.material)
    }

    if (figmaLayers.length === 0) {
      figmaLayerIdToSlabMeshMap.current.forEach(disposeMeshPair)
      figmaLayerIdToSlabMeshMap.current.clear()
      removeFocusOverlay()
      clearSpatialReference()
      return
    }

    figmaLayerIdToSlabMeshMap.current.forEach(disposeMeshPair)
    figmaLayerIdToSlabMeshMap.current.clear()
    removeFocusOverlay()
    clearSpatialReference()

    // Use provided skinRootBounds (from Figma export) for accurate UV mapping,
    // fall back to computing from children if not available
    const figmaBounds = skinRootBounds
      ? { minX: skinRootBounds.x, minY: skinRootBounds.y, width: skinRootBounds.width, height: skinRootBounds.height }
      : calculateFigmaCanvasBounds(figmaLayers)

    const bounds = calculateSceneBounds(figmaLayers, { depthScale: latestSlabSpacingScaleRef.current })

    // Time-budgeted scene build - yields based on time budget to avoid long spikes
    const BUILD_BUDGET_MS = 8
    const abortSignal = { cancelled: false }
    meshCreationAbortRef.current = abortSignal

    let currentIndex = 0

    const processNextChunk = () => {
      if (abortSignal.cancelled) return

      const chunkStart = performance.now()
      while (currentIndex < figmaLayers.length && performance.now() - chunkStart < BUILD_BUDGET_MS) {
        const figmaLayer = figmaLayers[currentIndex]
        const visibleRects = computeVisibleRectsForFigmaLayer(figmaLayer, figmaLayers)
        const pair = createMeshFromFigmaLayer(figmaLayer, bounds, figmaBounds, visibleRects)
        if (pair) {
          layersGroup.add(pair.box)
          layersGroup.add(pair.plane)
          figmaLayerIdToSlabMeshMap.current.set(figmaLayer.id, pair)
        }
        currentIndex++
      }

      if (figmaLayers.length > 0) {
        onSceneBuildProgressBarPercent?.(Math.min(100, (currentIndex / figmaLayers.length) * 100))
      }

      if (currentIndex < figmaLayers.length) {
        requestAnimationFrame(processNextChunk)
      } else {
        finalizeSceneSetup(bounds, shouldResetCamera, cameraSettingsKey)
        onSceneBuildProgressBarPercent?.(100)
        onSceneReady?.()
      }
    }

    requestAnimationFrame(processNextChunk)

    return () => {
      if (meshCreationAbortRef.current) {
        meshCreationAbortRef.current.cancelled = true
      }
    }
  }, [
    figmaLayers,
    layersGroupRef,
    skinTextureRef,
    skinRootBounds, // Ensures mesh rebuilds with correct UV bounds when they arrive
    figmaLayerIdToSlabMeshMap,
    removeFocusOverlay,
    clearSpatialReference,
    cameraAuthority,
    cameraAttachVersion,
    createMeshFromFigmaLayer,
    finalizeSceneSetup,
    computeVisibleRectsForFigmaLayer,
    onSceneReady,
    onSceneBuildProgressBarPercent,
    settings.cameraFOV,
    settings.cameraInitialDistance,
    settings.minZoomDistance,
    settings.maxZoomDistance,
    settings.surfaceThickness,
    settings.noFillFigmaLayerColor,
    settings.showGrid,
    settings.gridSize,
    settings.showAxes,
    updateSpatialReference,
    setGridBottomYPosition,
  ])

  // Camera-based icon visibility - icons fade in/out based on which face is visible
  useEffect(() => {
    const three = cameraAuthority.getThree()
    const controls = three?.controls ?? null
    const camera = three?.camera ?? null
    if (!controls || !camera) return

    // Hide icons when topography is collapsed
    const isCollapsed = slabSpacingScale < 0.1

    const faceNormals = {
      top: new Vector3(0, 1, 0),
      bottom: new Vector3(0, -1, 0),
      left: new Vector3(-1, 0, 0),
      right: new Vector3(1, 0, 0),
    }

    // Thresholds: sides show earlier (lower threshold), top requires steeper angle
    const faceThresholds = {
      top: { start: 0.5, end: 0.8 },      // Top needs steep angle (looking down)
      bottom: { start: 0.5, end: 0.8 },   // Bottom also needs steep angle (looking up)
      left: { start: 0.15, end: 0.4 },    // Sides show earlier
      right: { start: 0.15, end: 0.4 },
    }

    const updateIconVisibility = () => {
      // Use the actual viewing direction relative to OrbitControls target.
      // Using absolute camera position causes icons to "disappear" when focusing/zooming away from origin.
      const cameraDir = camera.position.clone().sub(controls.target).normalize()

      figmaLayerIdToSlabMeshMap.current.forEach((pair) => {
        pair.box.children.forEach((child) => {
          const face = child.userData.iconFace as keyof typeof faceNormals | undefined
          if (!face || !(child instanceof Mesh)) return

          const mat = child.material as MeshBasicMaterial

          if (isCollapsed) {
            mat.opacity = 0
            mat.visible = false
            return
          }

          const dot = cameraDir.dot(faceNormals[face])
          const threshold = faceThresholds[face]
          const t = Math.max(0, Math.min(1, (dot - threshold.start) / (threshold.end - threshold.start)))
          mat.opacity = t * t * (3 - 2 * t)  // smoothstep
          mat.visible = mat.opacity > 0.01
        })
      })
    }

    // Initial update
    updateIconVisibility()

    // Update on camera change
    controls.addEventListener("change", updateIconVisibility)
    return () => controls.removeEventListener("change", updateIconVisibility)
  }, [cameraAuthority, cameraAttachVersion, figmaLayerIdToSlabMeshMap, slabSpacingScale])

  // Glass material toggle - swap materials at runtime without rebuilding the scene
  useEffect(() => {
    const slabThickness = Math.max(0.1, settings.surfaceThickness)

    figmaLayerIdToSlabMeshMap.current.forEach((pair) => {
      const userData = pair.box.userData as LayerMeshUserData
      if (userData.hasFill) return // Only affects no-fill slabs

      // Dispose old material
      if (pair.box.material) {
        (pair.box.material as MeshBasicMaterial | MeshPhysicalMaterial).dispose()
      }

      // Create new material based on glassEnabled
      pair.box.material = glassEnabled
        ? new MeshPhysicalMaterial({
          color: 0xffffff,
          transmission: 0.85,
          roughness: 0.35,
          metalness: 0,
          ior: 1.45,
          thickness: slabThickness,
          transparent: true,
        })
        : new MeshBasicMaterial({
          color: new Color(settings.noFillFigmaLayerColor),
          transparent: settings.noFillFigmaLayerOpacity < 1,
          opacity: settings.noFillFigmaLayerOpacity,
        })
    })
  }, [glassEnabled, figmaLayerIdToSlabMeshMap, settings.surfaceThickness, settings.noFillFigmaLayerColor, settings.noFillFigmaLayerOpacity])
}

// Geometry generation for fragmented plane
function createFragmentedPlaneGeometry(
  rects: Rect[],
  layerBounds: Rect,
  figmaBounds: FigmaCanvasBounds
): BufferGeometry {
  const geometry = new BufferGeometry()

  const vertices: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let vertexOffset = 0

  const { minX, minY, width, height } = figmaBounds
  const safeWidth = width === 0 ? 1 : width
  const safeHeight = height === 0 ? 1 : height

  const layerCenterX = layerBounds.x + layerBounds.width / 2
  const layerCenterY = layerBounds.y + layerBounds.height / 2

  for (const rect of rects) {
    const rLeft = rect.x
    const rRight = rect.x + rect.width
    const rTop = rect.y
    const rBottom = rect.y + rect.height

    const dxLeft = rLeft - layerCenterX
    const dxRight = rRight - layerCenterX
    const dyTop = rTop - layerCenterY
    const dyBottom = rBottom - layerCenterY

    const x0 = dxLeft
    const x1 = dxRight
    const y0 = -dyTop
    const y1 = -dyBottom

    vertices.push(x0, y0, 0)
    vertices.push(x1, y0, 0)
    vertices.push(x0, y1, 0)
    vertices.push(x1, y1, 0)

    const u0 = (rLeft - minX) / safeWidth
    const u1 = (rRight - minX) / safeWidth
    const v0 = 1 - (rTop - minY) / safeHeight
    const v1 = 1 - (rBottom - minY) / safeHeight

    uvs.push(u0, v0)
    uvs.push(u1, v0)
    uvs.push(u0, v1)
    uvs.push(u1, v1)

    indices.push(
      vertexOffset + 0, vertexOffset + 2, vertexOffset + 3,
      vertexOffset + 0, vertexOffset + 3, vertexOffset + 1
    )

    vertexOffset += 4
  }

  geometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3))
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

function subtractRect(r1: Rect, r2: Rect): Rect[] {
  if (r1.x >= r2.x + r2.width || r1.x + r1.width <= r2.x ||
    r1.y >= r2.y + r2.height || r1.y + r1.height <= r2.y) {
    return [r1]
  }

  const res: Rect[] = []

  if (r1.y < r2.y) {
    res.push({
      x: r1.x,
      y: r1.y,
      width: r1.width,
      height: r2.y - r1.y
    })
  }

  if (r1.y + r1.height > r2.y + r2.height) {
    res.push({
      x: r1.x,
      y: r2.y + r2.height,
      width: r1.width,
      height: (r1.y + r1.height) - (r2.y + r2.height)
    })
  }

  const y1 = Math.max(r1.y, r2.y)
  const y2 = Math.min(r1.y + r1.height, r2.y + r2.height)

  if (r1.x < r2.x) {
    res.push({
      x: r1.x,
      y: y1,
      width: r2.x - r1.x,
      height: y2 - y1
    })
  }

  if (r1.x + r1.width > r2.x + r2.width) {
    res.push({
      x: r2.x + r2.width,
      y: y1,
      width: (r1.x + r1.width) - (r2.x + r2.width),
      height: y2 - y1
    })
  }

  return res
}

type FigmaCanvasBounds = {
  minX: number
  minY: number
  width: number
  height: number
}

function calculateFigmaCanvasBounds(figmaLayers: FigmaLayer[]): FigmaCanvasBounds {
  if (figmaLayers.length === 0) {
    return { minX: 0, minY: 0, width: 1, height: 1 }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const figmaLayer of figmaLayers) {
    const bounds = figmaLayer.visibleBounds
    minX = Math.min(minX, bounds.x)
    minY = Math.min(minY, bounds.y)
    maxX = Math.max(maxX, bounds.x + bounds.width)
    maxY = Math.max(maxY, bounds.y + bounds.height)
  }

  return {
    minX,
    minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

function disposeMaterial(material: Mesh["material"] | LineSegments["material"]): void {
  if (Array.isArray(material)) {
    material.forEach((mat) => mat.dispose())
    return
  }
  material.dispose()
}
