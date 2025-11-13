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
  PCFSoftShadowMap,
  SRGBColorSpace,
  ACESFilmicToneMapping,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { TiltViewerProps } from "./tilt-viewer.types"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import {
  calculateSceneBounds,
  figmaToThreeJSCoordinates,
  getLayerMeshCenter,
  calculateCameraDistance,
  positionCameraAtDefaultAngle,
} from "../../utils/figma-to-3d-coordinates"
import {
  defaultSettings,
  type SceneSettings,
  cloneSceneSettings,
  calculateLayerColorFromDepth,
} from "../../utils/3d-visualization-styling"
import { createDevGUI } from "../../utils/3d-visualization-styling-gui"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import { useSpatialReferenceGrid } from "./use-spatial-reference-grid"

export function TiltViewer({
  layers,
  selectedRootIds,
  onFocusedLayerChange,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const layerIdToMeshMap = useRef<Map<string, Mesh>>(new Map())
  const layerIdToLayerDataMap = useRef<Map<string, FigmaLayer>>(new Map())
  const sceneBoundsRef = useRef<{ sceneMinLayerDepth: number; sceneMaxLayerDepth: number }>({ 
    sceneMinLayerDepth: 0, 
    sceneMaxLayerDepth: 0 
  })
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const animationFrameRef = useRef<number>(0)
  const guiRef = useRef<ReturnType<typeof createDevGUI> | null>(null)

  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  const [settings, setSettings] = useState<SceneSettings>(() => cloneSceneSettings(defaultSettings))
  const [gridBottomYPosition, setGridBottomYPosition] = useState<number>(0)
  const lightsRef = useRef({
    ambient: null as AmbientLight | null,
    directional: null as DirectionalLight | null,
  })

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

  // Create Three.js mesh from Figma layer data
  const createMeshFromLayer = useCallback((
    layer: FigmaLayer,
    sceneCenter: Vector3,
    sceneMinLayerDepth: number,
    sceneMaxLayerDepth: number
  ): Mesh => {
    const geometry = new BoxGeometry(
      layer.bounds.width,
      layer.bounds.height,
      settings.surfaceThickness
    )
    
    const layerColor = calculateLayerColorFromDepth(
      layer.depth,
      sceneMinLayerDepth,
      sceneMaxLayerDepth,
      settings
    )
    
    const material = new MeshStandardMaterial({
      color: layerColor,
      opacity: settings.surfaceOpacity,
      transparent: settings.surfaceOpacity < 1,
      metalness: settings.surfaceMetalness,
      roughness: settings.surfaceRoughness,
    })

    const mesh = new Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    
    const center = getLayerMeshCenter(layer)
    const position = figmaToThreeJSCoordinates(
      center.x,
      center.y,
      center.z,
      sceneCenter
    )
    mesh.position.copy(position)
    mesh.userData.layerId = layer.id

    return mesh
  }, [settings])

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)) // Cap at 2 for performance
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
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
    
    // Configure directional light to cast shadows
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.width = 2048
    directionalLight.shadow.mapSize.height = 2048
    directionalLight.shadow.camera.near = 0.5
    directionalLight.shadow.camera.far = 1000
    directionalLight.shadow.camera.left = -500
    directionalLight.shadow.camera.right = 500
    directionalLight.shadow.camera.top = 500
    directionalLight.shadow.camera.bottom = -500
    directionalLight.shadow.bias = -0.0005 // Reduce shadow acne
    directionalLight.shadow.normalBias = 0.02 // Improve shadow quality
    directionalLight.shadow.radius = defaultSettings.shadowSoftness // Soften shadow edges (penumbra size)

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

    // Animation loop
    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // Handle canvas resize with ResizeObserver (more accurate than window resize)
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === canvas) {
          const width = entry.contentRect.width
          const height = entry.contentRect.height
          camera.aspect = width / height
          camera.updateProjectionMatrix()
          renderer.setSize(width, height, false)
        }
      }
    })
    resizeObserver.observe(canvas)

    // Handle WebGL context loss/restore for robustness
    const handleContextLost = (event: Event) => {
      event.preventDefault()
      cancelAnimationFrame(animationFrameRef.current)
    }

    const handleContextRestored = () => {
      // Restart animation loop after context restore
      animate()
    }

    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      resizeObserver.disconnect()
      cancelAnimationFrame(animationFrameRef.current)
      controls.dispose()
      renderer.dispose()
      if (guiRef.current) {
        guiRef.current.destroy()
        guiRef.current = null
      }
    }
  }, [])
  
  // Create GUI separately so it persists through React strict mode remounts
  useEffect(() => {
    if (!guiRef.current) {
      const guiSettings = cloneSceneSettings(defaultSettings)
      guiRef.current = createDevGUI(guiSettings, (newSettings) => {
        setSettings(cloneSceneSettings(newSettings))
      })
    }
    
    return () => {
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

    // Update materials
    layerIdToMeshMap.current.forEach((mesh, layerId) => {
      const material = mesh.material as MeshStandardMaterial
      const isFocused = layerId === focusedLayerId
      const layer = layerIdToLayerDataMap.current.get(layerId)

      if (isFocused) {
        material.color.set(settings.focusedFigmaCanvasLayerColor)
      } else if (layer) {
        const layerColor = calculateLayerColorFromDepth(
          layer.depth,
          sceneBoundsRef.current.sceneMinLayerDepth,
          sceneBoundsRef.current.sceneMaxLayerDepth,
          settings
        )
        material.color.set(layerColor)
      } else {
        material.color.set(settings.surfaceColor)
      }

      material.opacity = settings.surfaceOpacity
      material.transparent = settings.surfaceOpacity < 1
      material.metalness = settings.surfaceMetalness
      material.roughness = settings.surfaceRoughness
    })

    // Update spatial reference (grid, axes, bounding boxes)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
      gridBottomYPosition,
    })
  }, [settings, focusedLayerId, updateSpatialReference, gridBottomYPosition])

  // Create/update Three.js meshes when layers change
  useEffect(() => {
    const scene = sceneRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current

    if (!scene || !camera || !controls) return
    if (layers.length === 0) {
      layerIdToMeshMap.current.forEach((mesh) => {
        scene.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as MeshStandardMaterial).dispose()
      })
      layerIdToMeshMap.current.clear()
      layerIdToLayerDataMap.current.clear()
      sceneBoundsRef.current = { sceneMinLayerDepth: 0, sceneMaxLayerDepth: 0 }
      clearSpatialReference()
      return
    }

    // Clear existing meshes
    layerIdToMeshMap.current.forEach((mesh) => {
      scene.remove(mesh)
      mesh.geometry.dispose()
      ;(mesh.material as MeshStandardMaterial).dispose()
    })
    layerIdToMeshMap.current.clear()
    layerIdToLayerDataMap.current.clear()

    // Clear spatial reference
    clearSpatialReference()

    // Calculate scene bounds from layers
    const bounds = calculateSceneBounds(layers)
    
    // Store bounds for material updates
    sceneBoundsRef.current = {
      sceneMinLayerDepth: bounds.sceneMinLayerDepth,
      sceneMaxLayerDepth: bounds.sceneMaxLayerDepth,
    }

    // Create meshes for all layers
    for (const layer of layers) {
      const mesh = createMeshFromLayer(
        layer,
        bounds.center,
        bounds.sceneMinLayerDepth,
        bounds.sceneMaxLayerDepth
      )
      scene.add(mesh)
      layerIdToMeshMap.current.set(layer.id, mesh)
      layerIdToLayerDataMap.current.set(layer.id, layer)
    }

    // Position camera to view entire scene
    const distance = calculateCameraDistance(
      bounds.diagonal,
      settings.cameraFOV,
      settings.cameraInitialDistance
    )
    positionCameraAtDefaultAngle(camera, distance, bounds.center)
    
    // Update camera near/far planes based on scene size (prevents z-fighting)
    camera.near = bounds.diagonal * 0.01 // 1% of scene size
    camera.far = bounds.diagonal * 10 // 10x scene size
    camera.updateProjectionMatrix()
    
    // Update directional light shadow camera frustum based on scene size
    if (lightsRef.current.directional) {
      const shadowSize = bounds.diagonal * 0.75
      lightsRef.current.directional.shadow.camera.left = -shadowSize
      lightsRef.current.directional.shadow.camera.right = shadowSize
      lightsRef.current.directional.shadow.camera.top = shadowSize
      lightsRef.current.directional.shadow.camera.bottom = -shadowSize
      lightsRef.current.directional.shadow.camera.near = 0.5
      lightsRef.current.directional.shadow.camera.far = bounds.diagonal * 3
      lightsRef.current.directional.shadow.camera.updateProjectionMatrix()
    }
    
    // Set controls target to origin where meshes are centered
    controls.target.set(0, 0, 0)
    
    // Set zoom limits based on scene size
    controls.minDistance = bounds.diagonal * settings.minZoomDistance
    controls.maxDistance = bounds.diagonal * settings.maxZoomDistance

    controls.update()

    // Position grid flush with bottom of Figma layer structure
    const newGridBottomYPosition = bounds.min.y
    setGridBottomYPosition(newGridBottomYPosition)
    
    // Update spatial reference with new grid position
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
      gridBottomYPosition: newGridBottomYPosition,
    })
  }, [
    layers,
    clearSpatialReference,
    createMeshFromLayer,
    updateSpatialReference,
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

  // Handle click to focus a layer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      const camera = cameraRef.current
      const raycaster = raycasterRef.current
      const meshes = Array.from(layerIdToMeshMap.current.values())

      if (!camera) return

      raycaster.setFromCamera(mouseRef.current, camera)
      const intersects = raycaster.intersectObjects(meshes)

      if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object as Mesh
        const layerId = intersectedMesh.userData.layerId as string
        setFocusedLayerId(layerId)
        onFocusedLayerChange?.(layerId)
      } else {
        setFocusedLayerId(null)
        onFocusedLayerChange?.(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [onFocusedLayerChange])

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

