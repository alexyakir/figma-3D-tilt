import { useEffect } from "react"
import type { MutableRefObject, RefObject } from "react"
import type GUI from "lil-gui"
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  PCFSoftShadowMap,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  Texture,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { ProjectorUniforms } from "./tilt-viewer.types"
import { defaultSettings } from "../../utils/3d-visualization-styling"
import { applyProjectorShaderPatch } from "./webgl/projector-shader"
import { updateProjectorUniforms } from "./webgl/projector-uniforms"
import { EMPTY_PROJECTOR_TEXTURE } from "./use-front-projection"

type LightHandles = {
  ambient: AmbientLight | null
  directional: DirectionalLight | null
}

export type TiltSceneHandles = {
  sceneRef: MutableRefObject<Scene | null>
  cameraRef: MutableRefObject<PerspectiveCamera | null>
  rendererRef: MutableRefObject<WebGLRenderer | null>
  controlsRef: MutableRefObject<OrbitControls | null>
  layersGroupRef: MutableRefObject<Group | null>
  lightsRef: MutableRefObject<LightHandles>
  sharedMaterialRef: MutableRefObject<MeshStandardMaterial | null>
  projectorCameraRef: MutableRefObject<OrthographicCamera | null>
}

interface UseTiltSceneOptions extends TiltSceneHandles {
  canvasRef: RefObject<HTMLCanvasElement | null>
  guiRef: MutableRefObject<GUI | null>
  projectorUniformsRef: MutableRefObject<ProjectorUniforms>
  projectorTextureRef: MutableRefObject<Texture | null>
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

    renderer.setSize(canvas.clientWidth, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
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
      if (projectorCameraRef.current) {
        updateProjectorUniforms(
          projectorCameraRef.current,
          camera,
          projectorUniformsRef.current
        )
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
      if (guiRef.current) {
        guiRef.current.destroy()
        guiRef.current = null
      }
      removeFocusOverlay()
      sharedMaterialRef.current?.dispose()
      sharedMaterialRef.current = null
      projectorTextureRef.current?.dispose()
      projectorTextureRef.current = null
      projectorUniformsRef.current.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
      projectorUniformsRef.current.uProjectorEnabled.value = false
      layersGroupRef.current = null
      projectorCameraRef.current = null
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      controlsRef.current = null
      lightsRef.current = { ambient: null, directional: null }
    }
  }, [canvasRef, guiRef, projectorUniformsRef, projectorTextureRef, removeFocusOverlay])

  return options
}

