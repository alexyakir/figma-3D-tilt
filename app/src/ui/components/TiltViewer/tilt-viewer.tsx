import type GUI from "lil-gui"
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react"
import {
  ACESFilmicToneMapping,
  Group,
  LinearSRGBColorSpace,
  NoToneMapping,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three"
import type { ViewportGizmo } from "three-viewport-gizmo"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import {
  cloneSceneSettings,
  defaultSettings,
  type SceneSettings,
} from "../../utils/3d-visualization-styling"
import { calculateCameraDistanceToFitBounds, calculateSceneBounds } from "../../utils/figma-to-3d-coordinates"
import { INTRO_HOLD_MS, INTRO_EXPAND_MS } from "../../../shared/constants"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import type { LayerMeshPair, TiltViewerHandle, TiltViewerProps } from "./tilt-viewer.types"
import { useCameraShake } from "./use-camera-shake"
import { useFigmaLayerSlabs } from "./use-figma-layer-slabs"
import { useSkinTexture } from "./use-skin-texture"
import { useSlabFocus } from "./use-slab-focus"
import { useSlabShatter } from "./use-slab-shatter"
import { useSpatialReferenceGrid } from "./use-spatial-reference-grid"
import { useTiltCameraAttachVersion, useTiltCameraAuthority } from "./use-tilt-camera-authority"
import { useTiltScene } from "./use-tilt-scene"
import { useViewportGizmo } from "./use-viewport-gizmo"
import { exportTopographyAsGLB, exportTopographyAsPNG } from "../../utils/topography-export"

/**
 * Toggle to show/hide the lil-gui Three.js debug interface.
 * Set to `true` to enable the debug GUI, `false` to hide it.
 */
const DEV_GUI_ENABLED = false

export const TiltViewer = forwardRef<TiltViewerHandle, TiltViewerProps>(function TiltViewer({
  className,
  figmaLayers,
  skinImageUrl,
  skinRootBounds,
  slabSpacingScale = 0,
  focusedSlabIds = [],
  onFigmaLayerSelect,
  onSceneReady,
  onSceneBuildProgressBarPercent,
  introNonce,
  shatterTrigger = null,
  onShatterComplete,
  onShatterRejected,
  autoRotateEnabled = false,
  resetViewNonce,
  glassEnabled = true,
  skinEnabled = true,
}: TiltViewerProps, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewerContainerRef = useRef<HTMLDivElement | null>(null)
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

  const [settings, _setSettings] = useState<SceneSettings>(() => {
    const baseSettings = cloneSceneSettings(defaultSettings)
    baseSettings.skinEnabled = skinEnabled
    return baseSettings
  })
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)

  const autoRotateRafIdRef = useRef<number | null>(null)
  const autoRotateDirRef = useRef<1 | -1>(1)
  const autoRotateCenterAzimuthRef = useRef<number>(0)
  const autoRotateBoundsRef = useRef<{ min: number; max: number } | null>(null)
  const autoRotatePrevAzimuthLimitsRef = useRef<{ min: number; max: number } | null>(null)

  const layersGroupRef = useRef<Group | null>(null)
  const skinTextureLoaderRef = useRef(new TextureLoader())
  const skinTextureRef = useRef<Texture | null>(null)
  const viewportGizmoRef = useRef<ViewportGizmo | null>(null)

  const { updateSpatialReference, clearSpatialReference } = useSpatialReferenceGrid(
    sceneRef
  )
  const renderViewportGizmo = useCallback(() => {
    viewportGizmoRef.current?.render()
  }, [viewportGizmoRef])

  const { cameraAuthority, onTiltSceneInit } = useTiltCameraAuthority()
  const cameraAttachVersion = useTiltCameraAttachVersion(cameraAuthority)
  const handleTiltSceneInit = useCallback(
    (options: { camera: PerspectiveCamera; controls: OrbitControls }) => {
      onTiltSceneInit(options.camera, options.controls)
    },
    [onTiltSceneInit]
  )

  const { removeFocusOverlay } = useSlabFocus({
    canvasRef,
    sceneRef,
    cameraAuthority,
    figmaLayerIdToSlabMeshMap,
    raycasterRef,
    mouseRef,
    externalFocusedSlabIds: focusedSlabIds,
    onFocusChange: onFigmaLayerSelect,
    figmaLayers,
  })

  const { triggerShake } = useCameraShake({
    cameraAuthority,
  })

  // When shatter is rejected, trigger camera shake
  useEffect(() => {
    if (onShatterRejected) {
      // Expose shake trigger to parent
      const shakeHandler = () => triggerShake(0.8)
      onShatterRejected(shakeHandler)
    }
  }, [onShatterRejected, triggerShake])

  const onShatterCompleteStable = useCallback(
    (figmaLayerId: string) => {
      onShatterComplete?.(figmaLayerId)
    },
    [onShatterComplete]
  )

  const { shatterSlabs } = useSlabShatter({
    figmaLayerIdToSlabMeshMap,
    layersGroupRef,
    cameraAuthority,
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
    onAfterRender: renderViewportGizmo,
    onTiltSceneInit: handleTiltSceneInit,
  })

  useViewportGizmo({
    viewportGizmoRef,
    containerRef: viewerContainerRef,
    rendererRef,
    cameraAuthority,
  })

  useFigmaLayerSlabs({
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
  })

  useSkinTexture({
    skinImageUrl,
    settings,
    rendererRef,
    figmaLayerIdToSlabMeshMap,
    skinTextureLoaderRef,
    skinTextureRef,
  })

  // Reset view when nonce changes
  const resetViewNonceRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (resetViewNonce === undefined) return
    if (resetViewNonce === resetViewNonceRef.current) return
    resetViewNonceRef.current = resetViewNonce

    const bounds = calculateSceneBounds(latestFigmaLayersRef.current, {
      depthScale: latestSlabSpacingScaleRef.current,
    })
    cameraAuthority.resetToDefaultView(bounds, settings.cameraFOV)
  }, [resetViewNonce, cameraAuthority, settings.cameraFOV])

  useEffect(() => {
    latestFigmaLayersRef.current = figmaLayers
  }, [figmaLayers])

  useEffect(() => {
    latestSlabSpacingScaleRef.current = slabSpacingScale
  }, [slabSpacingScale])

  // Update settings when skinEnabled changes
  useEffect(() => {
    _setSettings((prev) => {
      if (prev.skinEnabled === skinEnabled) return prev
      const updated = cloneSceneSettings(prev)
      updated.skinEnabled = skinEnabled
      return updated
    })
  }, [skinEnabled])

  const shatterTriggerNonceRef = useRef<number | null>(null)
  useEffect(() => {
    if (!shatterTrigger) return
    if (shatterTrigger.nonce === shatterTriggerNonceRef.current) return
    shatterTriggerNonceRef.current = shatterTrigger.nonce
    shatterSlabs(shatterTrigger.figmaLayerIds)
  }, [shatterSlabs, shatterTrigger])

  useEffect(() => {
    return () => {
      if (introRafIdRef.current === null) return
      cancelAnimationFrame(introRafIdRef.current)
      introRafIdRef.current = null
    }
  }, [])

  // Bounded back-and-forth auto-rotate. Keeps the view within a 180° azimuth window so we never swing "behind" the stack.
  useEffect(() => {
    const three = cameraAuthority.getThree()
    if (!three) return
    const { camera, controls } = three

    if (autoRotateRafIdRef.current !== null) {
      cancelAnimationFrame(autoRotateRafIdRef.current)
      autoRotateRafIdRef.current = null
    }

    // Restore limits when disabling.
    if (!autoRotateEnabled) {
      cameraAuthority.mutateControls((controlsNow) => {
        controlsNow.autoRotate = false
      })
      const prev = autoRotatePrevAzimuthLimitsRef.current
      if (prev) {
        cameraAuthority.mutateControls((controlsNow) => {
          controlsNow.minAzimuthAngle = prev.min
          controlsNow.maxAzimuthAngle = prev.max
        })
        autoRotatePrevAzimuthLimitsRef.current = null
      }
      autoRotateBoundsRef.current = null
      return
    }

    // Enable OrbitControls autoRotate; we only flip direction at the bounds.
    cameraAuthority.mutateControls((controlsNow) => {
      controlsNow.autoRotate = true
    })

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
    cameraAuthority.mutateControls((controlsNow) => {
      controlsNow.minAzimuthAngle = bounds.min
      controlsNow.maxAzimuthAngle = bounds.max
    })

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
      cameraAuthority.setPose({
        position: target.clone().add(currentDir.multiplyScalar(requiredRadius)),
      })
    }

    const EPS = 0.0005

    const tick = () => {
      autoRotateRafIdRef.current = requestAnimationFrame(tick)

      const c = cameraAuthority.getThree()?.controls ?? null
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
      cameraAuthority.mutateControls((controlsNow) => {
        controlsNow.autoRotate = true
        controlsNow.autoRotateSpeed = Math.abs(settings.autoRotateSpeed) * autoRotateDirRef.current
      })
    }

    autoRotateRafIdRef.current = requestAnimationFrame(tick)

    return () => {
      if (autoRotateRafIdRef.current !== null) {
        cancelAnimationFrame(autoRotateRafIdRef.current)
        autoRotateRafIdRef.current = null
      }
    }
  }, [autoRotateEnabled, settings.autoRotateSpeed, cameraAuthority, cameraAttachVersion])

  useEffect(() => {
    if (typeof introNonce !== "number") return

    const canvas = canvasRef.current
    const three = cameraAuthority.getThree()
    if (!three || !canvas) return
    const { camera, controls } = three

    if (introRafIdRef.current !== null) {
      cancelAnimationFrame(introRafIdRef.current)
      introRafIdRef.current = null
    }

    const target = controls.target.clone()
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
    cameraAuthority.setPose({
      position: target.clone().add(collapsedDir.clone().multiplyScalar(startRadius)),
    })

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
      cameraAuthority.mutateControls((controlsNow) => {
        controlsNow.enabled = true
      })
    }

    const onPointerDown = () => stop()
    canvas.addEventListener("pointerdown", onPointerDown)

    cameraAuthority.mutateControls((controlsNow) => {
      controlsNow.enabled = false
    })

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
      cameraAuthority.setPose({
        position: target.clone().add(tmpOffset),
      })

      if (t < 1) {
        introRafIdRef.current = requestAnimationFrame(tick)
      } else {
        introRafIdRef.current = null
        cameraAuthority.mutateControls((controlsNow) => {
          controlsNow.enabled = true
        })
      }
    }

    introRafIdRef.current = requestAnimationFrame(tick)

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown)
      stop()
    }
  }, [introNonce, cameraAuthority, cameraAttachVersion])

  // Create GUI separately so it persists through React strict mode remounts
  useEffect(() => {
    if (!DEV_GUI_ENABLED) {
      return
    }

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
        _setSettings(cloneSceneSettings(newSettings))
      }, layersGroupRef)
    }

    loadDevGui()

    return () => {
      cancelled = true
      if (guiRef.current) {
        guiRef.current.destroy()
        guiRef.current = null
      }
    }
  }, [layersGroupRef])


  // Update scene when settings change
  useEffect(() => {
    const renderer = rendererRef.current
    const three = cameraAuthority.getThree()
    if (!three) return

    if (renderer) {
      renderer.toneMapping =
        settings.toneMapping === "aces" ? ACESFilmicToneMapping : NoToneMapping
      renderer.toneMappingExposure = settings.toneMappingExposure
      renderer.outputColorSpace =
        settings.outputColorSpace === "linear" ? LinearSRGBColorSpace : SRGBColorSpace
    }

    // Update camera
    cameraAuthority.setFov(settings.cameraFOV)

    // Update controls
    cameraAuthority.mutateControls((controlsNow) => {
      controlsNow.dampingFactor = settings.orbitDamping
      controlsNow.rotateSpeed = settings.orbitSpeed
      controlsNow.enablePan = settings.panEnabled
      controlsNow.autoRotate = settings.autoRotate && !autoRotateEnabled
      controlsNow.autoRotateSpeed = settings.autoRotateSpeed
      controlsNow.zoomSpeed = settings.zoomSpeed
    })

    // Update spatial reference (grid, axes)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      gridBottomYPosition,
    })
  }, [
    settings,
    updateSpatialReference,
    gridBottomYPosition,
    autoRotateEnabled,
    cameraAuthority,
    cameraAttachVersion,
  ])

  // Expose export methods to parent via ref
  useImperativeHandle(ref, () => ({
    exportPNG: async () => {
      const three = cameraAuthority.getThree()
      if (!canvasRef.current || !sceneRef.current || !rendererRef.current || !three || !layersGroupRef.current) {
        console.warn("Export PNG: missing required refs")
        return
      }
      await exportTopographyAsPNG({
        canvas: canvasRef.current,
        renderer: rendererRef.current,
        scene: sceneRef.current,
        camera: three.camera,
        layersGroup: layersGroupRef.current,
      })
    },
    exportGLB: async () => {
      const three = cameraAuthority.getThree()
      if (!canvasRef.current || !sceneRef.current || !rendererRef.current || !three || !layersGroupRef.current) {
        console.warn("Export GLB: missing required refs")
        return
      }
      await exportTopographyAsGLB({
        canvas: canvasRef.current,
        renderer: rendererRef.current,
        scene: sceneRef.current,
        camera: three.camera,
        layersGroup: layersGroupRef.current,
      })
    },
  }), [cameraAuthority])

  return (
    <div className={className ? `${compKey} ${className}` : compKey} ref={viewerContainerRef}>
      <canvas className={`${compKey}-3d-viewport`} ref={canvasRef} />
    </div>
  )
})
