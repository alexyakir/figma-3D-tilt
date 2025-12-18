import { useRef, useEffect, useState, useCallback } from "react"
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
import { useFigmaLayerSlabs } from "./use-figma-layer-slabs"
import { useSkinTexture } from "./use-skin-texture"
import { useSlabFocus } from "./use-slab-focus"
import { useCameraShake } from "./use-camera-shake"
import { useSlabShatter } from "./use-slab-shatter"

export function TiltViewer({
  figmaLayers,
  selectedRootIds,
  skinImageUrl,
  slabSpacingScale = 0,
  focusedFigmaLayerId = null,
  onFigmaLayerSelect,
  onSceneReady,
  onSceneBuildProgressBarPercent,
  introNonce,
  shatterTrigger = null,
  onShatterComplete,
  autoRotateEnabled = false,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const figmaLayerIdToSlabMeshMap = useRef<Map<string, LayerMeshPair>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const guiRef = useRef<GUI | null>(null)
  const introRafIdRef = useRef<number | null>(null)
  const latestFigmaLayersRef = useRef(figmaLayers)
  const latestSlabSpacingScaleRef = useRef(slabSpacingScale)

  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)

  const autoRotateRafIdRef = useRef<number | null>(null)
  const autoRotateDirRef = useRef<1 | -1>(1)
  const autoRotateCenterAzimuthRef = useRef<number>(0)
  const autoRotateBoundsRef = useRef<{ min: number; max: number } | null>(null)
  const autoRotatePrevAzimuthLimitsRef = useRef<{ min: number; max: number } | null>(null)

  const layersGroupRef = useRef<Group | null>(null)
  const skinTextureLoaderRef = useRef(new TextureLoader())
  const skinTextureRef = useRef<Texture | null>(null)

  const { updateSpatialReference, clearSpatialReference } = useSpatialReferenceGrid(
    sceneRef
  )

  const getRootSummary = () => {
    const count = selectedRootIds.length
    if (count === 0) return "Awaiting selection"
    if (count === 1) return "1 root layer selected"
    return `${count} root layers selected`
  }

  const { removeFocusOverlay } = useSlabFocus({
    canvasRef,
    sceneRef,
    cameraRef,
    controlsRef,
    figmaLayerIdToSlabMeshMap,
    raycasterRef,
    mouseRef,
    externalFocusedFigmaLayerId: focusedFigmaLayerId ?? null,
    onFocusChange: onFigmaLayerSelect,
    figmaLayers,
  })

  const { triggerShake } = useCameraShake({
    cameraRef,
    controlsRef,
  })

  const onShatterCompleteStable = useCallback(
    (figmaLayerId: string) => {
      onShatterComplete?.(figmaLayerId)
    },
    [onShatterComplete]
  )

  const { shatterSlab } = useSlabShatter({
    figmaLayerIdToSlabMeshMap,
    layersGroupRef,
    cameraRef,
    controlsRef,
    triggerShake,
    removeFocusOverlay,
    onShatterComplete: onShatterCompleteStable,
  })

  useTiltScene({
    canvasRef,
    guiRef,
    skinTextureRef,
    removeFocusOverlay,
    sceneRef,
    cameraRef,
    rendererRef,
    controlsRef,
    layersGroupRef,
  })

  useFigmaLayerSlabs({
    figmaLayers,
    settings,
    slabSpacingScale,
    figmaLayerIdToSlabMeshMap,
    skinTextureRef,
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

  useSkinTexture({
    skinImageUrl,
    settings,
    rendererRef,
    figmaLayerIdToSlabMeshMap,
    skinTextureLoaderRef,
    skinTextureRef,
  })

  useEffect(() => {
    latestFigmaLayersRef.current = figmaLayers
  }, [figmaLayers])

  useEffect(() => {
    latestSlabSpacingScaleRef.current = slabSpacingScale
  }, [slabSpacingScale])

  const shatterTriggerNonceRef = useRef<number | null>(null)
  useEffect(() => {
    if (!shatterTrigger) return
    if (shatterTrigger.nonce === shatterTriggerNonceRef.current) return
    shatterTriggerNonceRef.current = shatterTrigger.nonce
    shatterSlab(shatterTrigger.figmaLayerId)
  }, [shatterSlab, shatterTrigger])

  useEffect(() => {
    return () => {
      if (introRafIdRef.current === null) return
      cancelAnimationFrame(introRafIdRef.current)
      introRafIdRef.current = null
    }
  }, [])

  // Bounded back-and-forth auto-rotate. Keeps the view within a 180° azimuth window so we never swing "behind" the stack.
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return

    if (autoRotateRafIdRef.current !== null) {
      cancelAnimationFrame(autoRotateRafIdRef.current)
      autoRotateRafIdRef.current = null
    }

    // Restore limits when disabling.
    if (!autoRotateEnabled) {
      controls.autoRotate = false
      const prev = autoRotatePrevAzimuthLimitsRef.current
      if (prev) {
        controls.minAzimuthAngle = prev.min
        controls.maxAzimuthAngle = prev.max
        autoRotatePrevAzimuthLimitsRef.current = null
      }
      autoRotateBoundsRef.current = null
      return
    }

    const camera = cameraRef.current
    if (!camera) return

    // Enable OrbitControls autoRotate; we only flip direction at the bounds.
    controls.autoRotate = true

    // Center the sweep on the current viewing azimuth.
    const center = controls.getAzimuthalAngle()
    autoRotateCenterAzimuthRef.current = center
    // IMPORTANT: runtime logs show +speed decreases azimuth; to reach the "right" bound (max) first,
    // we must start with negative speed (dir = -1).
    autoRotateDirRef.current = -1

    // Total sweep is 180°: +/- 90° around center.
    const halfSweep = Math.PI / 2
    const bounds = { min: center - halfSweep, max: center + halfSweep }
    autoRotateBoundsRef.current = bounds

    // Save current limits and clamp to our bounds.
    autoRotatePrevAzimuthLimitsRef.current = {
      min: controls.minAzimuthAngle,
      max: controls.maxAzimuthAngle,
    }
    controls.minAzimuthAngle = bounds.min
    controls.maxAzimuthAngle = bounds.max

    // Ensure the scene stays fully in view across the entire sweep (min..max). If needed, zoom out once at start.
    const target = controls.target.clone()
    const currentDir = camera.position.clone().sub(target).normalize()
    const currentRadius = camera.position.distanceTo(target)
    const minDepthScale = 0.01
    const boundsAtCurrentSpacing = calculateSceneBounds(latestFigmaLayersRef.current, {
      depthScale: Math.max(latestSlabSpacingScaleRef.current, minDepthScale),
    })

    const leftDir = currentDir.clone().applyAxisAngle(new Vector3(0, 1, 0), -halfSweep)
    const rightDir = currentDir.clone().applyAxisAngle(new Vector3(0, 1, 0), halfSweep)
    const viewportCoverage = 0.9

    const rCenter = calculateCameraDistanceToFitBounds({
      bounds: boundsAtCurrentSpacing,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: currentDir,
      target,
      viewportCoverage,
    })
    const rLeft = calculateCameraDistanceToFitBounds({
      bounds: boundsAtCurrentSpacing,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: leftDir,
      target,
      viewportCoverage,
    })
    const rRight = calculateCameraDistanceToFitBounds({
      bounds: boundsAtCurrentSpacing,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: rightDir,
      target,
      viewportCoverage,
    })
    const requiredRadius = Math.max(rCenter, rLeft, rRight)
    if (requiredRadius > currentRadius) {
      camera.position.copy(target).add(currentDir.multiplyScalar(requiredRadius))
      controls.update()
    }

    const EPS = 0.0005

    const tick = () => {
      autoRotateRafIdRef.current = requestAnimationFrame(tick)

      const c = controlsRef.current
      const b = autoRotateBoundsRef.current
      if (!c || !b) return

      const az = c.getAzimuthalAngle()
      // dir = -1 => toward max (right), dir = +1 => toward min (left)
      if (az >= b.max - EPS && autoRotateDirRef.current < 0) {
        autoRotateDirRef.current = 1
      } else if (az <= b.min + EPS && autoRotateDirRef.current > 0) {
        autoRotateDirRef.current = -1
      }

      // Match OrbitControls' autoRotate semantics: ~6°/sec at speed=1.
      // IMPORTANT: OrbitControls doesn't expose rotateLeft publicly; drive rotation via built-in autoRotate.
      c.autoRotate = true
      c.autoRotateSpeed = Math.abs(settings.autoRotateSpeed) * autoRotateDirRef.current
    }

    autoRotateRafIdRef.current = requestAnimationFrame(tick)

    return () => {
      if (autoRotateRafIdRef.current !== null) {
        cancelAnimationFrame(autoRotateRafIdRef.current)
        autoRotateRafIdRef.current = null
      }
    }
  }, [autoRotateEnabled, settings.autoRotateSpeed])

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

    const latestFigmaLayers = latestFigmaLayersRef.current
    const currentSpacing = latestSlabSpacingScaleRef.current

    const collapsedBounds = calculateSceneBounds(latestFigmaLayers, {
      depthScale: Math.max(currentSpacing, minDepthScale),
    })
    const expandedBounds = calculateSceneBounds(latestFigmaLayers, { depthScale: HALF_SPACING_SCALE })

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
    let endRadius = calculateCameraDistanceToFitBounds({
      bounds: expandedBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: expandedDir,
      target,
      viewportCoverage: VIEWPORT_COVERAGE,
    })

    // Ensure that when auto-rotate starts (after this intro), the scene won't crop at the sweep extremes.
    // We "bake" the needed zoom-out into the intro animation to avoid a visible jump at rotation start.
    const halfSweep = Math.PI / 2
    const leftDir = expandedDir.clone().applyAxisAngle(new Vector3(0, 1, 0), -halfSweep)
    const rightDir = expandedDir.clone().applyAxisAngle(new Vector3(0, 1, 0), halfSweep)
    const rLeft = calculateCameraDistanceToFitBounds({
      bounds: expandedBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: leftDir,
      target,
      viewportCoverage: VIEWPORT_COVERAGE,
    })
    const rRight = calculateCameraDistanceToFitBounds({
      bounds: expandedBounds,
      fov: camera.fov,
      aspect: camera.aspect,
      cameraDirection: rightDir,
      target,
      viewportCoverage: VIEWPORT_COVERAGE,
    })
    const sweepRequiredEndRadius = Math.max(endRadius, rLeft, rRight)
    endRadius = sweepRequiredEndRadius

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
    controls.autoRotate = settings.autoRotate && !autoRotateEnabled
    controls.autoRotateSpeed = settings.autoRotateSpeed
    controls.zoomSpeed = settings.zoomSpeed

    // Update spatial reference (grid, axes)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      gridBottomYPosition,
    })
  }, [settings, updateSpatialReference, gridBottomYPosition, autoRotateEnabled])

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
