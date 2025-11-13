import { useRef, useEffect, useState, useCallback } from "react"
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  AmbientLight,
  DirectionalLight,
  BoxGeometry,
  MeshStandardMaterial,
  Mesh,
  Color,
  Raycaster,
  Vector2,
  Vector3,
  Fog,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { TiltViewerProps } from "./tilt-viewer.types"
import type { FigmaCanvasLayerSnapshot } from "../../../shared/types/figma-canvas-layer-snapshot"
import {
  calculateThreeJSSceneBoundsFromFigmaCanvasLayerSnapshots,
  convertFigmaCanvasCoordinatesToThreeJSSpace,
  getFigmaCanvasLayerSnapshotMeshCenter,
  calculateThreeJSCameraDistance,
  positionThreeJSCameraAtDefaultAngle,
} from "../../utils/figma-to-3d-coordinates"
import {
  defaultSettings,
  type SceneSettings,
  cloneSceneSettings,
} from "../../utils/3d-visualization-styling"
import { createDevGUI } from "../../utils/3d-visualization-styling-gui"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import { useHelperManager } from "./use-helper-manager"

export function TiltViewer({
  figmaCanvasLayerSnapshots,
  selectedRootFigmaCanvasNodeIds,
  onFocusedFigmaCanvasLayerChange,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const figmaCanvasLayerIdToMeshMapRef = useRef<Map<string, Mesh>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const animationFrameRef = useRef<number>(0)
  const guiRef = useRef<ReturnType<typeof createDevGUI>>(null)

  const [focusedFigmaCanvasLayerId, setFocusedFigmaCanvasLayerId] = useState<string | null>(null)
  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const lightsRef = useRef({
    ambient: null as AmbientLight | null,
    directional: null as DirectionalLight | null,
  })

  const { updateHelpers, clearHelpers } = useHelperManager(
    sceneRef,
    figmaCanvasLayerIdToMeshMapRef
  )

  const getRootSummary = () => {
    const count = selectedRootFigmaCanvasNodeIds.length
    if (count === 0) return "Awaiting Figma canvas selection"
    if (count === 1) return "1 Figma canvas root selected"
    return `${count} Figma canvas roots selected`
  }

  // Helper function to create a Three.js mesh from a serialized Figma canvas layer snapshot
  const createThreeJSMeshFromFigmaCanvasLayerSnapshot = useCallback((
    figmaCanvasLayerSnapshot: FigmaCanvasLayerSnapshot,
    sceneCenter: Vector3
  ): Mesh => {
    const geometry = new BoxGeometry(
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.width,
      figmaCanvasLayerSnapshot.absoluteFigmaCanvasBounds.height,
      settings.surfaceThickness
    )
    const material = new MeshStandardMaterial({
      color: settings.surfaceColor,
      opacity: settings.surfaceOpacity,
      transparent: settings.surfaceOpacity < 1,
      metalness: settings.surfaceMetalness,
      roughness: settings.surfaceRoughness,
    })

    const mesh = new Mesh(geometry, material)
    const center = getFigmaCanvasLayerSnapshotMeshCenter(figmaCanvasLayerSnapshot)
    const position = convertFigmaCanvasCoordinatesToThreeJSSpace(
      center.x,
      center.y,
      center.z,
      sceneCenter
    )
    mesh.position.copy(position)
    mesh.userData.figmaCanvasLayerId = figmaCanvasLayerSnapshot.figmaCanvasNodeId

    return mesh
  }, [settings.surfaceColor, settings.surfaceOpacity, settings.surfaceMetalness, settings.surfaceRoughness, settings.surfaceThickness])

  // Initialize Three.js scene
  useEffect(() => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const scene = new Scene()
    const camera = new PerspectiveCamera(
      defaultSettings.cameraFOV,
      canvas.clientWidth / canvas.clientHeight,
      0.1,
      10000
    )
    const renderer = new WebGLRenderer({ 
      canvas, 
      antialias: true,
      alpha: true,
    })

    renderer.setSize(canvas.clientWidth, canvas.clientHeight)
    renderer.setPixelRatio(window.devicePixelRatio)
    scene.background = new Color(defaultSettings.backgroundColor)

    // Add lights
    const ambientLight = new AmbientLight(
      defaultSettings.ambientLightColor,
      defaultSettings.ambientLightIntensity
    )
    const directionalLight = new DirectionalLight(
      defaultSettings.directionalLightColor,
      defaultSettings.directionalLightIntensity
    )
    directionalLight.position.set(
      defaultSettings.directionalLightPosition.x,
      defaultSettings.directionalLightPosition.y,
      defaultSettings.directionalLightPosition.z
    )

    scene.add(ambientLight)
    scene.add(directionalLight)
    lightsRef.current.ambient = ambientLight
    lightsRef.current.directional = directionalLight

    // Setup orbit controls
    const controls = new OrbitControls(camera, canvas)
    controls.enableDamping = true
    controls.dampingFactor = defaultSettings.orbitDamping
    controls.rotateSpeed = defaultSettings.orbitSpeed
    controls.enablePan = defaultSettings.panEnabled
    controls.autoRotate = defaultSettings.autoRotate
    controls.autoRotateSpeed = defaultSettings.autoRotateSpeed
    controls.zoomSpeed = defaultSettings.zoomSpeed

    sceneRef.current = scene
    cameraRef.current = camera
    rendererRef.current = renderer
    controlsRef.current = controls

    // Create dev GUI
    if (!import.meta.env.PROD) {
      const guiSettings = cloneSceneSettings(defaultSettings)
      guiRef.current = createDevGUI(guiSettings, (newSettings) => {
        setSettings(cloneSceneSettings(newSettings))
      })
    }

    // Animation loop
    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // Handle window resize
    const handleResize = () => {
      if (!canvas || !camera || !renderer) return
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    }

    window.addEventListener("resize", handleResize)

    return () => {
      window.removeEventListener("resize", handleResize)
      cancelAnimationFrame(animationFrameRef.current)
      controls.dispose()
      renderer.dispose()
      if (guiRef.current) {
        guiRef.current.destroy()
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
    scene.background = new Color(settings.backgroundColor)

    // Update fog
    if (settings.fogEnabled) {
      scene.fog = new Fog(
        settings.fogColor,
        settings.fogNear,
        settings.fogFar
      )
    } else {
      scene.fog = null
    }

    // Update lights
    if (lightsRef.current.ambient) {
      lightsRef.current.ambient.color = new Color(settings.ambientLightColor)
      lightsRef.current.ambient.intensity = settings.ambientLightIntensity
    }
    if (lightsRef.current.directional) {
      lightsRef.current.directional.color = new Color(settings.directionalLightColor)
      lightsRef.current.directional.intensity = settings.directionalLightIntensity
      lightsRef.current.directional.position.set(
        settings.directionalLightPosition.x,
        settings.directionalLightPosition.y,
        settings.directionalLightPosition.z
      )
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

    // Update materials
    figmaCanvasLayerIdToMeshMapRef.current.forEach((mesh, figmaCanvasLayerId) => {
      const material = mesh.material as MeshStandardMaterial
      const isFocused = figmaCanvasLayerId === focusedFigmaCanvasLayerId

      material.color = new Color(
        isFocused ? settings.focusedFigmaCanvasLayerColor : settings.surfaceColor
      )
      material.opacity = settings.surfaceOpacity
      material.transparent = settings.surfaceOpacity < 1
      material.metalness = settings.surfaceMetalness
      material.roughness = settings.surfaceRoughness
    })

    // Update helpers
    updateHelpers({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
    })
  }, [settings, focusedFigmaCanvasLayerId, updateHelpers])

  // Create/update Three.js meshes when serialized Figma canvas layers change
  useEffect(() => {
    const scene = sceneRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current

    if (!scene || !camera || !controls) return
    if (figmaCanvasLayerSnapshots.length === 0) {
      figmaCanvasLayerIdToMeshMapRef.current.forEach((mesh) => {
        scene.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as MeshStandardMaterial).dispose()
      })
      figmaCanvasLayerIdToMeshMapRef.current.clear()
      clearHelpers()
      return
    }

    // Clear existing meshes
    figmaCanvasLayerIdToMeshMapRef.current.forEach((mesh) => {
      scene.remove(mesh)
      mesh.geometry.dispose()
      ;(mesh.material as MeshStandardMaterial).dispose()
    })
    figmaCanvasLayerIdToMeshMapRef.current.clear()

    // Clear helpers
    clearHelpers()

    // Calculate Three.js scene bounds from serialized Figma canvas layers
    const bounds = calculateThreeJSSceneBoundsFromFigmaCanvasLayerSnapshots(
      figmaCanvasLayerSnapshots
    )

    // Create Three.js meshes for all serialized Figma canvas layers
    for (const figmaCanvasLayerSnapshot of figmaCanvasLayerSnapshots) {
      const mesh = createThreeJSMeshFromFigmaCanvasLayerSnapshot(
        figmaCanvasLayerSnapshot,
        bounds.center
      )
      scene.add(mesh)
      figmaCanvasLayerIdToMeshMapRef.current.set(
        figmaCanvasLayerSnapshot.figmaCanvasNodeId,
        mesh
      )
    }

    // Position camera to view entire scene
    const distance = calculateThreeJSCameraDistance(
      bounds.diagonal,
      settings.cameraFOV,
      settings.cameraInitialDistance
    )
    positionThreeJSCameraAtDefaultAngle(camera, distance, bounds.center)
    
    // Set controls target to origin where meshes are centered
    controls.target.set(0, 0, 0)
    
    // Set zoom limits based on scene size
    controls.minDistance = bounds.diagonal * settings.minZoomDistance
    controls.maxDistance = bounds.diagonal * settings.maxZoomDistance

    controls.update()

    // Update helpers
    updateHelpers({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
    })
  }, [
    figmaCanvasLayerSnapshots,
    clearHelpers,
    createThreeJSMeshFromFigmaCanvasLayerSnapshot,
    updateHelpers,
    settings.cameraFOV,
    settings.cameraInitialDistance,
    settings.minZoomDistance,
    settings.maxZoomDistance,
    settings.surfaceThickness,
    settings.showGrid,
    settings.gridSize,
    settings.showAxes,
    settings.showBoundingBoxes,
  ])

  // Handle click to focus a specific Figma canvas layer inside the plugin viewer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      const meshes = Array.from(figmaCanvasLayerIdToMeshMapRef.current.values())

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object as Mesh
        const figmaCanvasLayerId = intersectedMesh.userData
          .figmaCanvasLayerId as string
        setFocusedFigmaCanvasLayerId(figmaCanvasLayerId)
        onFocusedFigmaCanvasLayerChange?.(figmaCanvasLayerId)
      } else {
        setFocusedFigmaCanvasLayerId(null)
        onFocusedFigmaCanvasLayerChange?.(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [onFocusedFigmaCanvasLayerChange])

  return (
    <div className={compKey}>
      <canvas className={`${compKey}-3d-viewport`} ref={canvasRef} />
      <div className={
        selectedRootFigmaCanvasNodeIds.length > 1
          ? `${compKey}-selection-info ${compKey}-selection-info-multiple`
          : `${compKey}-selection-info`
      }>
        <span className={`${compKey}-selection-info-label`}>{getRootSummary()}</span>
      </div>
    </div>
  )
}

