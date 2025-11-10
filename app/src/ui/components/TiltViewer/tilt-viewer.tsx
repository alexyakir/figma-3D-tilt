import { useRef, useEffect, useState, useCallback, useMemo } from "react"
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  AmbientLight,
  DirectionalLight,
  PlaneGeometry,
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
import type { SerializableFigmaNode } from "../../../shared/types/serializable-figma-node"
import {
  calculateThreeJSSceneBounds,
  convertFigmaCoordsToThreeJS,
  getFigmaNodeMeshCenter,
  calculateThreeJSCameraDistance,
  positionThreeJSCameraAtDefaultAngle,
} from "../../utils/scene-utils"
import {
  defaultSettings,
  createDevGUI,
  type SceneSettings,
  cloneSceneSettings,
} from "../../utils/dev-settings"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import { useHelperManager } from "./use-helper-manager"

export function TiltViewer({ figmaNodes, rootNodeIds, onFocusedFigmaNodeChange }: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const figmaNodeToMeshMapRef = useRef<Map<string, Mesh>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const animationFrameRef = useRef<number>(0)
  const guiRef = useRef<ReturnType<typeof createDevGUI>>(null)

  const [focusedFigmaNodeId, setFocusedFigmaNodeId] = useState<string | null>(null)
  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const lightsRef = useRef({
    ambient: null as AmbientLight | null,
    directional: null as DirectionalLight | null,
  })

  const { updateHelpers, clearHelpers } = useHelperManager(sceneRef, figmaNodeToMeshMapRef)

  const rootSummary = useMemo(() => {
    if (rootNodeIds.length === 0) {
      return "Waiting for selection"
    }

    if (rootNodeIds.length === 1) {
      return "1 root selected"
    }

    return `${rootNodeIds.length} roots selected`
  }, [rootNodeIds])

  const helperOptions = useMemo(
    () => ({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
    }),
    [
      settings.gridSize,
      settings.showAxes,
      settings.showBoundingBoxes,
      settings.showGrid,
    ]
  )

  const summaryClassName = useMemo(() => {
    const base = `${compKey}-summary`
    return rootNodeIds.length > 1 ? `${base} ${base}-multiple` : base
  }, [rootNodeIds.length])

  // Helper function to create Three.js mesh from SerializableFigmaNode
  const createThreeJSMeshFromFigmaNode = useCallback((figmaNode: SerializableFigmaNode, sceneCenter: Vector3): Mesh => {
    const geometry = new PlaneGeometry(figmaNode.bounds.width, figmaNode.bounds.height)
    const material = new MeshStandardMaterial({
      color: settings.surfaceColor,
      opacity: settings.surfaceOpacity,
      transparent: settings.surfaceOpacity < 1,
      metalness: settings.surfaceMetalness,
      roughness: settings.surfaceRoughness,
    })

    const mesh = new Mesh(geometry, material)
    const center = getFigmaNodeMeshCenter(figmaNode)
    const position = convertFigmaCoordsToThreeJS(center.x, center.y, center.z, sceneCenter)
    mesh.position.copy(position)
    mesh.userData.figmaNodeId = figmaNode.id

    return mesh
  }, [settings.surfaceColor, settings.surfaceOpacity, settings.surfaceMetalness, settings.surfaceRoughness])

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
    figmaNodeToMeshMapRef.current.forEach((mesh, figmaNodeId) => {
      const material = mesh.material as MeshStandardMaterial
      const isFocused = figmaNodeId === focusedFigmaNodeId
      
      material.color = new Color(
        isFocused ? settings.focusedLayerColor : settings.surfaceColor
      )
      material.opacity = settings.surfaceOpacity
      material.transparent = settings.surfaceOpacity < 1
      material.metalness = settings.surfaceMetalness
      material.roughness = settings.surfaceRoughness
    })

    // Update helpers
    updateHelpers(helperOptions)
  }, [settings, focusedFigmaNodeId, helperOptions, updateHelpers])

  // Create/update Three.js meshes when Figma nodes change
  useEffect(() => {
    const scene = sceneRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current

    if (!scene || !camera || !controls) return
    if (figmaNodes.length === 0) {
      figmaNodeToMeshMapRef.current.forEach((mesh) => {
        scene.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as MeshStandardMaterial).dispose()
      })
      figmaNodeToMeshMapRef.current.clear()
      clearHelpers()
      return
    }

    // Clear existing meshes
    figmaNodeToMeshMapRef.current.forEach((mesh) => {
      scene.remove(mesh)
      mesh.geometry.dispose()
      ;(mesh.material as MeshStandardMaterial).dispose()
    })
    figmaNodeToMeshMapRef.current.clear()

    // Clear helpers
    clearHelpers()

    // Calculate Three.js scene bounds from Figma nodes
    const bounds = calculateThreeJSSceneBounds(figmaNodes)

    // Create Three.js meshes for all Figma nodes
    for (const figmaNode of figmaNodes) {
      const mesh = createThreeJSMeshFromFigmaNode(figmaNode, bounds.center)
      scene.add(mesh)
      figmaNodeToMeshMapRef.current.set(figmaNode.id, mesh)
    }

    // Position camera to view entire scene
    const distance = calculateThreeJSCameraDistance(
      bounds.diagonal,
      settings.cameraFOV,
      settings.cameraInitialDistance
    )
    positionThreeJSCameraAtDefaultAngle(camera, distance, bounds.center)
    
    // Set controls target to scene center
    controls.target.copy(bounds.center)
    
    // Set zoom limits based on scene size
    controls.minDistance = bounds.diagonal * settings.minZoomDistance
    controls.maxDistance = bounds.diagonal * settings.maxZoomDistance

    controls.update()

    // Update helpers
    updateHelpers(helperOptions)
  }, [figmaNodes, clearHelpers, createThreeJSMeshFromFigmaNode, helperOptions, updateHelpers, settings.cameraFOV, settings.cameraInitialDistance, settings.minZoomDistance, settings.maxZoomDistance])

  // Handle click to focus Figma node in plugin viewer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      const meshes = Array.from(figmaNodeToMeshMapRef.current.values())

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object as Mesh
        const figmaNodeId = intersectedMesh.userData.figmaNodeId as string
        setFocusedFigmaNodeId(figmaNodeId)
        onFocusedFigmaNodeChange?.(figmaNodeId)
      } else {
        setFocusedFigmaNodeId(null)
        onFocusedFigmaNodeChange?.(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [onFocusedFigmaNodeChange])

  if (figmaNodes.length === 0) {
    return (
      <div className={compKey}>
        <div className={`${compKey}-empty`}>
          <p>No Figma nodes to display</p>
          <p>Select a frame or group in Figma to visualize in 3D</p>
        </div>
        <div className={summaryClassName}>
          <span>{rootSummary}</span>
        </div>
      </div>
    )
  }

  return (
    <div className={compKey}>
      <canvas ref={canvasRef} />
      <div className={summaryClassName}>
        <span>{rootSummary}</span>
      </div>
    </div>
  )
}

