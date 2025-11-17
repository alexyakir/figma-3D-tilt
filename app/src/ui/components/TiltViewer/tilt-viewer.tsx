import { useRef, useEffect, useState } from "react"
import {
  Scene,
  PerspectiveCamera,
  OrthographicCamera,
  WebGLRenderer,
  AmbientLight,
  DirectionalLight,
  MeshStandardMaterial,
  Mesh,
  Color,
  Raycaster,
  Vector2,
  Vector3,
  Matrix4,
  Group,
  Fog,
  TextureLoader,
  Texture,
} from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type GUI from "lil-gui"
import type {
  TiltViewerProps,
  ProjectorUniforms,
} from "./tilt-viewer.types"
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
import { useFrontProjectionTexture, EMPTY_PROJECTOR_TEXTURE } from "./use-front-projection"
import { useLayerFocus } from "./use-layer-focus"

const PROJECTOR_FACING_MIN_DOT = defaultSettings.projectorFacingMinDot
const PROJECTOR_FACING_SMOOTH = defaultSettings.projectorFacingSmooth
const PROJECTOR_DEPTH_BIAS = 0.002

export function TiltViewer({
  layers,
  selectedRootIds,
  projectorImageUrl,
  layerSpacingScale = 0,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const layerIdToMeshMap = useRef<Map<string, Mesh>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const guiRef = useRef<GUI | null>(null)

  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)
  const lightsRef = useRef({
    ambient: null as AmbientLight | null,
    directional: null as DirectionalLight | null,
  })
  const layersGroupRef = useRef<Group | null>(null)
  const sharedMaterialRef = useRef<MeshStandardMaterial | null>(null)
  const projectorCameraRef = useRef<OrthographicCamera | null>(null)
  const projectorUniformsRef = useRef<ProjectorUniforms>({
    uProjectorTexture: { value: EMPTY_PROJECTOR_TEXTURE },
    uProjectorDepthTexture: { value: EMPTY_PROJECTOR_TEXTURE },
    uProjectorEnabled: { value: false },
    uProjectorIntensity: { value: 1 },
    uProjectorFlipY: { value: false },
    uProjectorViewProjection: { value: new Matrix4() },
    uProjectorForwardView: { value: new Vector3(0, 0, -1) },
    uProjectorFacingMinDot: { value: PROJECTOR_FACING_MIN_DOT },
    uProjectorFacingSmooth: { value: PROJECTOR_FACING_SMOOTH },
    uProjectorDepthBias: { value: PROJECTOR_DEPTH_BIAS },
  })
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

  const { removeFocusOverlay } = useLayerFocus({
    canvasRef,
    sceneRef,
    cameraRef,
    layerIdToMeshMap,
    raycasterRef,
    mouseRef,
    settings,
  })

  useTiltScene({
    canvasRef,
    guiRef,
    projectorUniformsRef,
    projectorTextureRef,
    removeFocusOverlay,
    sceneRef,
    cameraRef,
    rendererRef,
    controlsRef,
    layersGroupRef,
    lightsRef,
    sharedMaterialRef,
    projectorCameraRef,
  })

  useLayerSlabs({
    layers,
    settings,
    layerSpacingScale,
    layerIdToMeshMap,
    controlsRef,
    cameraRef,
    layersGroupRef,
    sharedMaterialRef,
    lightsRef,
    projectorCameraRef,
    removeFocusOverlay,
    clearSpatialReference,
    updateSpatialReference,
    setGridBottomYPosition,
  })

  useFrontProjectionTexture({
    projectorImageUrl,
    settings,
    rendererRef,
    projectorUniformsRef,
    projectorTextureLoaderRef,
    projectorTextureRef,
  })

  // (scene lifecycle moved to useTiltScene)
  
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

    if (!scene || !camera || !controls) return

    // Update background
    if (scene.background instanceof Color) {
      scene.background.set(settings.backgroundColor)
    } else {
      scene.background = new Color(settings.backgroundColor)
    }

    // Update fog
    if (settings.fogEnabled) {
      if (scene.fog instanceof Fog) {
        scene.fog.color.set(settings.fogColor)
        scene.fog.near = settings.fogNear
        scene.fog.far = settings.fogFar
      } else {
        scene.fog = new Fog(
          settings.fogColor,
          settings.fogNear,
          settings.fogFar
        )
      }
    } else {
      scene.fog = null
    }

    // Update lights
    if (lightsRef.current.ambient) {
      lightsRef.current.ambient.color.set(settings.ambientLightColor)
      lightsRef.current.ambient.intensity = settings.ambientLightIntensity
    }
    if (lightsRef.current.directional) {
      lightsRef.current.directional.color.set(settings.directionalLightColor)
      lightsRef.current.directional.intensity = settings.directionalLightIntensity
      lightsRef.current.directional.position.set(
        settings.directionalLightPosition.x,
        settings.directionalLightPosition.y,
        settings.directionalLightPosition.z
      )
      // Update shadow softness
      lightsRef.current.directional.shadow.radius = settings.shadowSoftness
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

    const sharedMaterial = sharedMaterialRef.current
    if (sharedMaterial) {
      sharedMaterial.color.set(settings.surfaceColor)
      sharedMaterial.opacity = settings.surfaceOpacity
      sharedMaterial.transparent = settings.surfaceOpacity < 1
      sharedMaterial.metalness = settings.surfaceMetalness
      sharedMaterial.roughness = settings.surfaceRoughness
    }

    projectorUniformsRef.current.uProjectorIntensity.value = settings.projectorIntensity
    projectorUniformsRef.current.uProjectorFlipY.value = settings.projectorFlipY
    projectorUniformsRef.current.uProjectorFacingMinDot.value = settings.projectorFacingMinDot
    projectorUniformsRef.current.uProjectorFacingSmooth.value = settings.projectorFacingSmooth
    const hasProjectorTexture = projectorTextureRef.current !== null
    projectorUniformsRef.current.uProjectorEnabled.value =
      settings.projectorEnabled && hasProjectorTexture

    // Update spatial reference (grid, axes, bounding boxes)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
      gridBottomYPosition,
    })
  }, [settings, updateSpatialReference, gridBottomYPosition])

  // Layer slab construction handled by useLayerSlabs

  // Front projection texture handled by useFrontProjectionTexture

  // Handle click to focus a layer
  // Layer focus handled by useLayerFocus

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

