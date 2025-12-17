import { useRef, useEffect, useState } from "react"
import {
  ACESFilmicToneMapping,
  LinearSRGBColorSpace,
  NoToneMapping,
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  Color,
  Raycaster,
  Vector2,
  Group,
  TextureLoader,
  Texture,
  SRGBColorSpace,
  Vector3,
} from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type GUI from "lil-gui"
import type { TiltViewerProps, LayerMeshPair } from "./tilt-viewer.types"
import {
  defaultSettings,
  type SceneSettings,
  cloneSceneSettings,
} from "../../utils/3d-visualization-styling"
import { calculateCameraDistanceToFitBounds, calculateSceneBounds } from "../../utils/figma-to-3d-coordinates"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import { useSpatialReferenceGrid } from "./use-spatial-reference-grid"
import { useTiltScene } from "./use-tilt-scene"
import { useLayerSlabs } from "./use-layer-slabs"
import { useFrontProjectionTexture } from "./use-front-projection"
import { useLayerFocus } from "./use-layer-focus"

export function TiltViewer({
  layers,
  selectedRootIds,
  projectorImageUrl,
  layerSpacingScale = 0,
  focusedLayerId = null,
  onLayerSelect,
  onSceneReady,
  onSceneBuildProgressBarPercent,
  introNonce,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const layerIdToMeshMap = useRef<Map<string, LayerMeshPair>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const guiRef = useRef<GUI | null>(null)
  const introRafIdRef = useRef<number | null>(null)
  const latestLayersRef = useRef(layers)
  const latestLayerSpacingScaleRef = useRef(layerSpacingScale)

  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)

  const layersGroupRef = useRef<Group | null>(null)
  const projectorTextureLoaderRef = useRef(new TextureLoader())
  const projectorTextureRef = useRef<Texture | null>(null)

  const { updateSpatialReference, clearSpatialReference } = useSpatialReferenceGrid(
    sceneRef
  )

  const getRootSummary = () => {
    const count = selectedRootIds.length
    if (count === 0) return "Awaiting selection"
    if (count === 1) return "1 root layer selected"
    return `${count} root layers selected`
  }

  const { removeFocusOverlay } = useLayerFocus({
    canvasRef,
    sceneRef,
    cameraRef,
    controlsRef,
    layerIdToMeshMap,
    raycasterRef,
    mouseRef,
    externalFocusedLayerId: focusedLayerId ?? null,
    onFocusChange: onLayerSelect,
    layers,
  })

  useTiltScene({
    canvasRef,
    guiRef,
    projectorTextureRef,
    removeFocusOverlay,
    sceneRef,
    cameraRef,
    rendererRef,
    controlsRef,
    layersGroupRef,
  })

  useLayerSlabs({
    layers,
    settings,
    layerSpacingScale,
    layerIdToMeshMap,
    projectorTextureRef,
    controlsRef,
    cameraRef,
    layersGroupRef,
    removeFocusOverlay,
    clearSpatialReference,
    updateSpatialReference,
    setGridBottomYPosition,
    onSceneReady,
    onSceneBuildProgressBarPercent,
  })

  useFrontProjectionTexture({
    projectorImageUrl,
    settings,
    rendererRef,
    layerIdToMeshMap,
    projectorTextureLoaderRef,
    projectorTextureRef,
  })

  useEffect(() => {
    latestLayersRef.current = layers
  }, [layers])

  useEffect(() => {
    latestLayerSpacingScaleRef.current = layerSpacingScale
  }, [layerSpacingScale])

  useEffect(() => {
    return () => {
      if (introRafIdRef.current === null) return
      cancelAnimationFrame(introRafIdRef.current)
      introRafIdRef.current = null
    }
  }, [])

  useEffect(() => {
    if (typeof introNonce !== "number") return

    const camera = cameraRef.current
    const controls = controlsRef.current
    const canvas = canvasRef.current
    if (!camera || !controls || !canvas) return

    if (introRafIdRef.current !== null) {
      cancelAnimationFrame(introRafIdRef.current)
      introRafIdRef.current = null
    }

    const target = controls.target.clone()
    const INTRO_HOLD_MS = 650
    const INTRO_EXPAND_MS = 1400
    const HALF_SPACING_SCALE = 2
    const minDepthScale = 0.01
    const VIEWPORT_COVERAGE = 0.9

    const latestLayers = latestLayersRef.current
    const currentSpacing = latestLayerSpacingScaleRef.current

    const collapsedBounds = calculateSceneBounds(latestLayers, {
      depthScale: Math.max(currentSpacing, minDepthScale),
    })
    const expandedBounds = calculateSceneBounds(latestLayers, { depthScale: HALF_SPACING_SCALE })

    // Anchor framing: front-ish, slightly right, slightly above (keeps the scene readable).
    const width = collapsedBounds.max.x - collapsedBounds.min.x
    const height = collapsedBounds.max.y - collapsedBounds.min.y
    const aspect = height > 0 ? width / height : 1
    const wideT = Math.max(0, Math.min(1, (aspect - 1) / 1.2))

    // Wide selections get less right-bias to keep composition centered.
    const collapsedDir = new Vector3(0.75 - 0.28 * wideT, 0.22, 1).normalize()

    // When expanded (more depth), perspective amplifies side-bias. Pull slightly toward center.
    const centeredDir = new Vector3(0.45 - 0.25 * wideT, 0.22, 1).normalize()
    const expandedBaseDir = collapsedDir.clone().lerp(centeredDir, 0.45 * wideT).normalize()

    const yawRightRad = (Math.PI / 24) * (1 - 0.65 * wideT)
    const expandedDir = expandedBaseDir.clone().applyAxisAngle(new Vector3(0, 1, 0), yawRightRad)

    const startRadius = calculateCameraDistanceToFitBounds({
      bounds: collapsedBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: collapsedDir,
      target,
      viewportCoverage: VIEWPORT_COVERAGE,
    })
    const endRadius = calculateCameraDistanceToFitBounds({
      bounds: expandedBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: expandedDir,
      target,
      viewportCoverage: VIEWPORT_COVERAGE,
    })

    // Snap to the collapsed anchor pose immediately, then hold.
    camera.position.copy(target).add(collapsedDir.clone().multiplyScalar(startRadius))
    controls.update()

    const startedAt = performance.now()
    const easeInOut = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

    const tmpOffset = new Vector3()
    const tmpDir = new Vector3()

    const stop = () => {
      if (introRafIdRef.current !== null) {
        cancelAnimationFrame(introRafIdRef.current)
        introRafIdRef.current = null
      }
      controls.enabled = true
    }

    const onPointerDown = () => stop()
    canvas.addEventListener("pointerdown", onPointerDown)

    controls.enabled = false

    const tick = (now: number) => {
      const elapsedMs = now - startedAt
      if (elapsedMs < INTRO_HOLD_MS) {
        introRafIdRef.current = requestAnimationFrame(tick)
        return
      }

      const t = Math.min(1, (elapsedMs - INTRO_HOLD_MS) / INTRO_EXPAND_MS)
      const e = easeInOut(t)

      tmpDir.lerpVectors(collapsedDir, expandedDir, e).normalize()
      tmpOffset.copy(tmpDir).multiplyScalar(startRadius + (endRadius - startRadius) * e)
      camera.position.copy(target).add(tmpOffset)
      controls.update()

      if (t < 1) {
        introRafIdRef.current = requestAnimationFrame(tick)
      } else {
        introRafIdRef.current = null
        controls.enabled = true
      }
    }

    introRafIdRef.current = requestAnimationFrame(tick)

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown)
      stop()
    }
  }, [introNonce])

  // Create GUI separately so it persists through React strict mode remounts
  useEffect(() => {
    
    let cancelled = false

    async function loadDevGui() {
      if (guiRef.current || cancelled) {
        return
      }

      const { createDevGUI } = await import("../../utils/3d-visualization-styling-gui")
      if (cancelled) {
        return
      }

      const guiSettings = cloneSceneSettings(defaultSettings)
      guiRef.current = createDevGUI(guiSettings, (newSettings) => {
        setSettings(cloneSceneSettings(newSettings))
      })
    }

    loadDevGui()

    return () => {
      cancelled = true
      if (guiRef.current) {
        guiRef.current.destroy()
        guiRef.current = null
      }
    }
  }, [])

  // Update scene when settings change
  useEffect(() => {
    const scene = sceneRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current
    const renderer = rendererRef.current
    if (!scene || !camera || !controls) return

    // Update background
    if (scene.background instanceof Color) {
      scene.background.set(settings.backgroundColor)
    } else {
      scene.background = new Color(settings.backgroundColor)
    }

    if (renderer) {
      renderer.toneMapping =
        settings.toneMapping === "aces" ? ACESFilmicToneMapping : NoToneMapping
      renderer.toneMappingExposure = settings.toneMappingExposure
      renderer.outputColorSpace =
        settings.outputColorSpace === "linear" ? LinearSRGBColorSpace : SRGBColorSpace
    }

    // Update camera
    camera.fov = settings.cameraFOV
    camera.updateProjectionMatrix()

    // Update controls
    controls.dampingFactor = settings.orbitDamping
    controls.rotateSpeed = settings.orbitSpeed
    controls.enablePan = settings.panEnabled
    controls.autoRotate = settings.autoRotate
    controls.autoRotateSpeed = settings.autoRotateSpeed
    controls.zoomSpeed = settings.zoomSpeed

    // Update spatial reference (grid, axes)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      gridBottomYPosition,
    })
  }, [settings, updateSpatialReference, gridBottomYPosition])

  return (
    <div className={compKey}>
      <canvas className={`${compKey}-3d-viewport`} ref={canvasRef} />
      <div className={
        selectedRootIds.length > 1
          ? `${compKey}-selection-info ${compKey}-selection-info-multiple`
          : `${compKey}-selection-info`
      }>
        <span className={`${compKey}-selection-info-label`}>{getRootSummary()}</span>
      </div>
    </div>
  )
}
