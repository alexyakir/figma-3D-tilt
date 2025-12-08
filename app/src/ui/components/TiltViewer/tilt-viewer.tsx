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
} from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type GUI from "lil-gui"
import type { TiltViewerProps, LayerMeshPair } from "./tilt-viewer.types"
import {
  defaultSettings,
  type SceneSettings,
  cloneSceneSettings,
} from "../../utils/3d-visualization-styling"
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

  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)
  const [primaryColor, setPrimaryColor] = useState("#0d99ff") // Default primary

  const layersGroupRef = useRef<Group | null>(null)
  const projectorTextureLoaderRef = useRef(new TextureLoader())
  const projectorTextureRef = useRef<Texture | null>(null)

  const { updateSpatialReference, clearSpatialReference } = useSpatialReferenceGrid(
    sceneRef,
    layerIdToMeshMap
  )

  const getRootSummary = () => {
    const count = selectedRootIds.length
    if (count === 0) return "Awaiting selection"
    if (count === 1) return "1 root layer selected"
    return `${count} root layers selected`
  }

  const { focusedLayerId: viewerFocusedLayerId, removeFocusOverlay } = useLayerFocus({
    canvasRef,
    sceneRef,
    cameraRef,
    layerIdToMeshMap,
    raycasterRef,
    mouseRef,
    highlightColor: settings.focusedFigmaCanvasLayerColor,
    externalFocusedLayerId: focusedLayerId ?? null,
    onFocusChange: onLayerSelect,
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
    primaryColor,
    focusedLayerId: viewerFocusedLayerId,
  })

  useFrontProjectionTexture({
    projectorImageUrl,
    settings,
    rendererRef,
    layerIdToMeshMap,
    projectorTextureLoaderRef,
    projectorTextureRef,
  })

  // Read primary color from CSS variable on mount
  useEffect(() => {
    const computedStyle = getComputedStyle(document.documentElement)
    const color = computedStyle.getPropertyValue("--primary").trim()
    if (color) {
      setPrimaryColor(color)
    }
  }, [])
  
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
