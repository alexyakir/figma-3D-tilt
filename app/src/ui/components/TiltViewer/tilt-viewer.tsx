import { useRef, useEffect, useState, useCallback } from "react"
import {
  Scene,
  PerspectiveCamera,
  OrthographicCamera,
  WebGLRenderer,
  AmbientLight,
  DirectionalLight,
  BoxGeometry,
  MeshStandardMaterial,
  MeshBasicMaterial,
  Mesh,
  Color,
  Raycaster,
  Vector2,
  Vector3,
  Matrix4,
  Box3,
  Group,
  Fog,
  PCFSoftShadowMap,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  TextureLoader,
  Texture,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type GUI from "lil-gui"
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
} from "../../utils/3d-visualization-styling"
import { compKey } from "./comp-key"
import "./tilt-viewer.scss"
import { useSpatialReferenceGrid } from "./use-spatial-reference-grid"

const PROJECTOR_MARGIN = 0
const PROJECTOR_DISTANCE_OFFSET = 2
const PROJECTOR_FACING_MIN_DOT = defaultSettings.projectorFacingMinDot
const PROJECTOR_FACING_SMOOTH = defaultSettings.projectorFacingSmooth

const EMPTY_PROJECTOR_TEXTURE = new Texture()

const projectorFitBox = new Box3()
const projectorFitSize = new Vector3()
const projectorFitCenter = new Vector3()
const projectorForwardTempWorld = new Vector3()

type ProjectorPerMeshUniformHandles = {
  baseColor: { value: Color }
  baseOpacity: { value: number }
}

type PatchedMeshStandardMaterial = MeshStandardMaterial & {
  userData: MeshStandardMaterial["userData"] & {
    projectorPerMeshUniforms?: ProjectorPerMeshUniformHandles
  }
}

type LayerMeshUserData = {
  layerId: string
  baseColor: Color | null
  baseOpacity: number
}
type ProjectorUniforms = {
  uProjectorTexture: { value: Texture }
  uProjectorEnabled: { value: boolean }
  uProjectorIntensity: { value: number }
  uProjectorFlipY: { value: boolean }
  uProjectorViewProjection: { value: Matrix4 }
  uProjectorForwardView: { value: Vector3 }
  uProjectorFacingMinDot: { value: number }
  uProjectorFacingSmooth: { value: number }
}

export function TiltViewer({
  layers,
  selectedRootIds,
  projectorImageUrl,
}: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<Scene | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const layerIdToMeshMap = useRef<Map<string, Mesh>>(new Map())
  const raycasterRef = useRef<Raycaster>(new Raycaster())
  const mouseRef = useRef<Vector2>(new Vector2())
  const animationFrameRef = useRef<number>(0)
  const guiRef = useRef<GUI | null>(null)

  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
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
    uProjectorEnabled: { value: false },
    uProjectorIntensity: { value: 1 },
    uProjectorFlipY: { value: false },
    uProjectorViewProjection: { value: new Matrix4() },
    uProjectorForwardView: { value: new Vector3(0, 0, -1) },
    uProjectorFacingMinDot: { value: PROJECTOR_FACING_MIN_DOT },
    uProjectorFacingSmooth: { value: PROJECTOR_FACING_SMOOTH },
  })
  const projectorTextureLoaderRef = useRef(new TextureLoader())
  const projectorTextureRef = useRef<Texture | null>(null)
  const focusOverlayRef = useRef<Mesh | null>(null)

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

  const removeFocusOverlay = useCallback(() => {
    const overlay = focusOverlayRef.current
    const scene = sceneRef.current
    if (overlay && scene) {
      scene.remove(overlay)
      overlay.geometry.dispose()
      ;(overlay.material as MeshBasicMaterial).dispose()
      focusOverlayRef.current = null
    }
  }, [])

  // Create Three.js mesh from Figma layer data
  const createMeshFromLayer = useCallback((
    layer: FigmaLayer,
    sceneCenter: Vector3
  ): Mesh | null => {
    const sharedMaterial = sharedMaterialRef.current
    if (!sharedMaterial) {
      return null
    }

    const slabThickness = Math.max(0.1, settings.surfaceThickness)
    const geometry = new BoxGeometry(
      layer.bounds.width,
      layer.bounds.height,
      slabThickness
    )

    const mesh = new Mesh(geometry, sharedMaterial)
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
    const meshUserData = mesh.userData as LayerMeshUserData
    meshUserData.layerId = layer.id
    if (layer.baseColor) {
      meshUserData.baseColor = new Color(
        layer.baseColor.r,
        layer.baseColor.g,
        layer.baseColor.b
      )
      meshUserData.baseOpacity = layer.baseColor.a
    } else {
      meshUserData.baseColor = null
      meshUserData.baseOpacity = 1
    }

    mesh.onBeforeRender = function (
      _renderer,
      _scene,
      _camera,
      _geometry,
      material,
      _group
    ) {
      const standardMaterial = material as PatchedMeshStandardMaterial
      const perMeshUniforms = standardMaterial.userData.projectorPerMeshUniforms
      if (!perMeshUniforms) {
        return
      }

      const userData = mesh.userData as LayerMeshUserData
      if (userData.baseColor) {
        perMeshUniforms.baseColor.value.copy(userData.baseColor)
      } else {
        perMeshUniforms.baseColor.value.copy(standardMaterial.color)
      }

      perMeshUniforms.baseOpacity.value = userData.baseOpacity
    }

    return mesh
  }, [settings.surfaceThickness])

  // Initialize Three.js scene
  useEffect(() => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const projectorUniforms = projectorUniformsRef.current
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

    const layersGroup = new Group()
    scene.add(layersGroup)
    layersGroupRef.current = layersGroup

    const projectorCamera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
    scene.add(projectorCamera)
    projectorCameraRef.current = projectorCamera

    const sharedMaterial = new MeshStandardMaterial({
      color: defaultSettings.surfaceColor,
      opacity: defaultSettings.surfaceOpacity,
      metalness: defaultSettings.surfaceMetalness,
      roughness: defaultSettings.surfaceRoughness,
    })
    applyProjectorShaderPatch(sharedMaterial, projectorUniforms)
    sharedMaterialRef.current = sharedMaterial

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
      if (projectorCameraRef.current) {
        updateProjectorUniforms(
          projectorCameraRef.current,
          camera,
          projectorUniforms
        )
      }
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
      removeFocusOverlay()
      sharedMaterialRef.current?.dispose()
      sharedMaterialRef.current = null
      projectorTextureRef.current?.dispose()
      projectorTextureRef.current = null
      projectorUniforms.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
      projectorUniforms.uProjectorEnabled.value = false
      layersGroupRef.current = null
      projectorCameraRef.current = null
    }
  }, [removeFocusOverlay])
  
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

  // Create/update Three.js meshes when layers change
  useEffect(() => {
    const scene = sceneRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current
    const layersGroup = layersGroupRef.current

    if (!scene || !camera || !controls || !layersGroup) return

    const disposeMesh = (mesh: Mesh) => {
      layersGroup.remove(mesh)
      mesh.geometry.dispose()
    }

    if (layers.length === 0) {
      layerIdToMeshMap.current.forEach(disposeMesh)
      layerIdToMeshMap.current.clear()
      removeFocusOverlay()
      clearSpatialReference()
      return
    }

    layerIdToMeshMap.current.forEach(disposeMesh)
    layerIdToMeshMap.current.clear()
    removeFocusOverlay()

    clearSpatialReference()

    const bounds = calculateSceneBounds(layers)
    
    for (const layer of layers) {
      const mesh = createMeshFromLayer(
        layer,
        bounds.center
      )
      if (!mesh) {
        continue
      }
      layersGroup.add(mesh)
      layerIdToMeshMap.current.set(layer.id, mesh)
    }

    fitProjectorToLayersGroup(projectorCameraRef.current, layersGroup)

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
    removeFocusOverlay,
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

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    removeFocusOverlay()
    if (!focusedLayerId) {
      return
    }

    const mesh = layerIdToMeshMap.current.get(focusedLayerId)
    if (!mesh) {
      return
    }

    const overlayGeometry = mesh.geometry.clone()
    const overlayMaterial = new MeshBasicMaterial({
      color: settings.focusedFigmaCanvasLayerColor,
      opacity: 0.35,
      transparent: true,
      depthWrite: false,
    })
    const overlayMesh = new Mesh(overlayGeometry, overlayMaterial)
    overlayMesh.position.copy(mesh.position)
    overlayMesh.rotation.copy(mesh.rotation)
    overlayMesh.scale.copy(mesh.scale.clone().multiplyScalar(1.02))
    scene.add(overlayMesh)
    focusOverlayRef.current = overlayMesh
  }, [focusedLayerId, removeFocusOverlay, settings.focusedFigmaCanvasLayerColor])

  useEffect(() => {
    const loader = projectorTextureLoaderRef.current
    const renderer = rendererRef.current
    let cancelled = false

    const disposeCurrent = () => {
      if (projectorTextureRef.current) {
        projectorTextureRef.current.dispose()
        projectorTextureRef.current = null
      }
    }

    if (!projectorImageUrl) {
      disposeCurrent()
      projectorUniformsRef.current.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
      projectorUniformsRef.current.uProjectorEnabled.value = false
      return
    }

    loader.load(
      projectorImageUrl,
      (texture) => {
        if (cancelled) {
          texture.dispose()
          return
        }
        disposeCurrent()
        texture.wrapS = ClampToEdgeWrapping
        texture.wrapT = ClampToEdgeWrapping
        texture.generateMipmaps = true
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.anisotropy = renderer?.capabilities.getMaxAnisotropy?.() ?? 1
        texture.colorSpace = SRGBColorSpace

        projectorTextureRef.current = texture
        projectorUniformsRef.current.uProjectorTexture.value = texture
        projectorUniformsRef.current.uProjectorEnabled.value = settings.projectorEnabled
      },
      undefined,
      (error) => {
        console.error("Failed to load projector texture:", error)
        disposeCurrent()
        projectorUniformsRef.current.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
        projectorUniformsRef.current.uProjectorEnabled.value = false
      }
    )

    return () => {
      cancelled = true
    }
  }, [projectorImageUrl, settings.projectorEnabled])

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
      } else {
        setFocusedLayerId(null)
      }
    }

    canvas.addEventListener("click", handleClick)
    return () => canvas.removeEventListener("click", handleClick)
  }, [])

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

function applyProjectorShaderPatch(
  material: MeshStandardMaterial,
  uniforms: ProjectorUniforms
): void {
  const patchedMaterial = material as PatchedMeshStandardMaterial
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uProjectorTexture = uniforms.uProjectorTexture
    shader.uniforms.uProjectorEnabled = uniforms.uProjectorEnabled
    shader.uniforms.uProjectorIntensity = uniforms.uProjectorIntensity
    shader.uniforms.uProjectorFlipY = uniforms.uProjectorFlipY
    shader.uniforms.uProjectorViewProjection = uniforms.uProjectorViewProjection
    shader.uniforms.uProjectorForwardView = uniforms.uProjectorForwardView
    shader.uniforms.uProjectorFacingMinDot = uniforms.uProjectorFacingMinDot
    shader.uniforms.uProjectorFacingSmooth = uniforms.uProjectorFacingSmooth
    const baseColorUniform = { value: material.color.clone() }
    const baseOpacityUniform = { value: 1 }
    shader.uniforms.uBaseColor = baseColorUniform
    shader.uniforms.uBaseOpacity = baseOpacityUniform
    patchedMaterial.userData.projectorPerMeshUniforms = {
      baseColor: baseColorUniform,
      baseOpacity: baseOpacityUniform,
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `
        #include <common>
        varying vec3 vWorldPosition;
        varying vec3 vViewNormal;
      `
      )
      .replace(
        "#include <normal_vertex>",
        `
        #include <normal_vertex>
        vViewNormal = normalize(transformedNormal);
      `
      )
      .replace(
        "#include <worldpos_vertex>",
        `
        #include <worldpos_vertex>
        vWorldPosition = worldPosition.xyz;
      `
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `
        #include <common>
        uniform sampler2D uProjectorTexture;
        uniform bool uProjectorEnabled;
        uniform float uProjectorIntensity;
        uniform bool uProjectorFlipY;
        uniform float uProjectorFacingMinDot;
        uniform float uProjectorFacingSmooth;
        uniform mat4 uProjectorViewProjection;
        uniform vec3 uProjectorForwardView;
        uniform vec3 uBaseColor;
        uniform float uBaseOpacity;
        varying vec3 vWorldPosition;
        varying vec3 vViewNormal;
      `
      )
      .replace(
        "#include <map_fragment>",
        `
        #include <map_fragment>
        diffuseColor.rgb = uBaseColor;
        diffuseColor.a *= uBaseOpacity;
        if (uProjectorEnabled) {
          vec4 projectorClip = uProjectorViewProjection * vec4(vWorldPosition, 1.0);
          vec3 projectorNdc = projectorClip.xyz / projectorClip.w;
          vec2 projectorUV = projectorNdc.xy * 0.5 + 0.5;
          if (uProjectorFlipY) {
            projectorUV.y = 1.0 - projectorUV.y;
          }

          float inBounds =
            step(0.0, projectorUV.x) * step(projectorUV.x, 1.0) *
            step(0.0, projectorUV.y) * step(projectorUV.y, 1.0);
          float inDepth =
            step(-1.0, projectorNdc.z) * step(projectorNdc.z, 1.0);

          float NdF = dot(normalize(vViewNormal), -normalize(uProjectorForwardView));
          float facing = smoothstep(
            uProjectorFacingMinDot - uProjectorFacingSmooth,
            uProjectorFacingMinDot + uProjectorFacingSmooth,
            NdF
          );

          vec4 projectorSample = texture2D(uProjectorTexture, projectorUV);
          float projectorMask = inBounds * inDepth * facing;

          diffuseColor.rgb = mix(
            diffuseColor.rgb,
            projectorSample.rgb,
            projectorSample.a * uProjectorIntensity * projectorMask
          );
        }
      `
      )
  }

  material.needsUpdate = true
}

function fitProjectorToLayersGroup(
  projector: OrthographicCamera | null,
  group: Group | null
): void {
  if (!projector || !group || group.children.length === 0) {
    return
  }

  const box = projectorFitBox.setFromObject(group)
  if (box.isEmpty()) {
    return
  }

  box.getSize(projectorFitSize)
  box.getCenter(projectorFitCenter)

  const marginMultiplier = 1 + PROJECTOR_MARGIN
  const offset = Math.max(PROJECTOR_DISTANCE_OFFSET, projectorFitSize.z * 0.3)
  projector.position.set(
    projectorFitCenter.x,
    projectorFitCenter.y,
    box.max.z + offset
  )
  projector.up.set(0, 1, 0)
  projector.lookAt(projectorFitCenter)

  const halfWidth = (projectorFitSize.x * marginMultiplier) / 2
  const halfHeight = (projectorFitSize.y * marginMultiplier) / 2
  projector.left = -halfWidth
  projector.right = halfWidth
  projector.top = halfHeight
  projector.bottom = -halfHeight

  const near = Math.max(0.01, projector.position.z - box.max.z - 0.1)
  const far = Math.max(near + 1, projector.position.z - box.min.z + 0.1)
  projector.near = near
  projector.far = far
  projector.updateProjectionMatrix()

  const forward = projectorForwardTempWorld
  projector.getWorldDirection(forward)
  const alignment = Math.abs(forward.z)
  if (alignment < 0.95) {
    console.warn(
      `Projector forward vector misaligned with Z axis (alignment=${alignment.toFixed(2)})`
    )
  }
}

function updateProjectorUniforms(
  projector: OrthographicCamera,
  camera: PerspectiveCamera,
  uniforms: ProjectorUniforms
): void {
  projector.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  uniforms.uProjectorViewProjection.value.multiplyMatrices(
    projector.projectionMatrix,
    projector.matrixWorldInverse
  )

  projector.getWorldDirection(projectorForwardTempWorld)
  projectorForwardTempWorld.applyMatrix4(camera.matrixWorldInverse).normalize()
  uniforms.uProjectorForwardView.value.copy(projectorForwardTempWorld)
}
