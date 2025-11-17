import { useEffect } from "react"
import type { RefObject } from "react"
import type GUI from "lil-gui"
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DepthTexture,
  DirectionalLight,
  Group,
  MeshDepthMaterial,
  NoBlending,
  NoToneMapping,
  OrthographicCamera,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderTarget,
  WebGLRenderer,
  SRGBColorSpace,
  LinearSRGBColorSpace,
  NearestFilter,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { ProjectorMaterial, ProjectorUniforms } from "./tilt-viewer.types"
import { defaultSettings } from "../../utils/3d-visualization-styling"
import { updateProjectorUniforms } from "./webgl/projector-uniforms"
import { EMPTY_PROJECTOR_TEXTURE } from "./use-front-projection"
import { createProjectorMaterial } from "./projector-material"

const PROJECTOR_DEPTH_TEXTURE_SIZE = 2048

type LightHandles = {
  ambient: AmbientLight | null
  directional: DirectionalLight | null
}

export type TiltSceneHandles = {
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  rendererRef: RefObject<WebGLRenderer | null>
  controlsRef: RefObject<OrbitControls | null>
  layersGroupRef: RefObject<Group | null>
  lightsRef: RefObject<LightHandles>
  sharedMaterialRef: RefObject<ProjectorMaterial | null>
  projectorCameraRef: RefObject<OrthographicCamera | null>
}

interface UseTiltSceneOptions extends TiltSceneHandles {
  canvasRef: RefObject<HTMLCanvasElement | null>
  guiRef: RefObject<GUI | null>
  projectorUniformsRef: RefObject<ProjectorUniforms>
  projectorTextureRef: RefObject<Texture | null>
  removeFocusOverlay: () => void
}

export function useTiltScene(options: UseTiltSceneOptions): TiltSceneHandles {
  const {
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
  } = options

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

    const projectorDepthMaterial = new MeshDepthMaterial()
    projectorDepthMaterial.colorWrite = false
    projectorDepthMaterial.blending = NoBlending

    const projectorDepthTarget = new WebGLRenderTarget(
      PROJECTOR_DEPTH_TEXTURE_SIZE,
      PROJECTOR_DEPTH_TEXTURE_SIZE,
      {
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: true,
        stencilBuffer: false,
      }
    )
    projectorDepthTarget.depthTexture = new DepthTexture(
      PROJECTOR_DEPTH_TEXTURE_SIZE,
      PROJECTOR_DEPTH_TEXTURE_SIZE
    )
    projectorUniforms.uProjectorDepthTexture.value =
      projectorDepthTarget.depthTexture

    renderer.setSize(canvas.clientWidth, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled =
      defaultSettings.shadowsEnabled && defaultSettings.directionalLightEnabled
    renderer.shadowMap.type = PCFSoftShadowMap
    renderer.outputColorSpace =
      defaultSettings.outputColorSpace === "linear" ? LinearSRGBColorSpace : SRGBColorSpace
    renderer.toneMapping =
      defaultSettings.toneMapping === "aces" ? ACESFilmicToneMapping : NoToneMapping
    renderer.toneMappingExposure = defaultSettings.toneMappingExposure
    scene.background = new Color(defaultSettings.backgroundColor)

    const layersGroup = new Group()
    scene.add(layersGroup)
    layersGroupRef.current = layersGroup

    const projectorCamera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
    projectorCamera.layers.set(1)
    scene.add(projectorCamera)
    projectorCameraRef.current = projectorCamera

    const sharedMaterial = createProjectorMaterial(defaultSettings, projectorUniforms)
    sharedMaterialRef.current = sharedMaterial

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
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.width = 2048
    directionalLight.shadow.mapSize.height = 2048
    directionalLight.shadow.camera.near = 0.5
    directionalLight.shadow.camera.far = 1000
    directionalLight.shadow.camera.left = -500
    directionalLight.shadow.camera.right = 500
    directionalLight.shadow.camera.top = 500
    directionalLight.shadow.camera.bottom = -500
    directionalLight.shadow.bias = -0.0005
    directionalLight.shadow.normalBias = 0.02
    directionalLight.shadow.radius = defaultSettings.shadowSoftness

    scene.add(ambientLight)
    scene.add(directionalLight)
    lightsRef.current = { ambient: ambientLight, directional: directionalLight }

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

    let animationFrameId = 0

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate)
      const projectorCameraInstance = projectorCameraRef.current
      if (projectorCameraInstance) {
        updateProjectorUniforms(
          projectorCameraInstance,
          camera,
          projectorUniforms
        )

        if (projectorUniforms.uProjectorEnabled.value) {
          const previousOverride = scene.overrideMaterial
          const previousTarget = renderer.getRenderTarget()

          scene.overrideMaterial = projectorDepthMaterial
          renderer.setRenderTarget(projectorDepthTarget)
          renderer.clear()
          renderer.render(scene, projectorCameraInstance)
          renderer.setRenderTarget(previousTarget)
          scene.overrideMaterial = previousOverride
        }
      }
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    const resizeObserver = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.target !== canvas) return
        const { width, height } = entry.contentRect
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        renderer.setSize(width, height, false)
      })
    })
    resizeObserver.observe(canvas)

    const handleContextLost = (event: Event) => {
      event.preventDefault()
      cancelAnimationFrame(animationFrameId)
    }

    const handleContextRestored = () => {
      animate()
    }

    canvas.addEventListener("webglcontextlost", handleContextLost)
    canvas.addEventListener("webglcontextrestored", handleContextRestored)

    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLost)
      canvas.removeEventListener("webglcontextrestored", handleContextRestored)
      resizeObserver.disconnect()
      cancelAnimationFrame(animationFrameId)
      controls.dispose()
      renderer.dispose()
      projectorDepthMaterial.dispose()
      projectorDepthTarget.dispose()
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
      projectorUniforms.uProjectorDepthTexture.value = EMPTY_PROJECTOR_TEXTURE
      projectorUniforms.uProjectorEnabled.value = false
      layersGroupRef.current = null
      projectorCameraRef.current = null
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      controlsRef.current = null
      lightsRef.current = { ambient: null, directional: null }
    }
  }, [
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
  ])

  return options
}

