import { useEffect } from "react"
import type { RefObject } from "react"
import type GUI from "lil-gui"
import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  Group,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
  SRGBColorSpace,
  LinearSRGBColorSpace,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { defaultSettings } from "../../utils/3d-visualization-styling"

export type TiltSceneHandles = {
  sceneRef: RefObject<Scene | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  rendererRef: RefObject<WebGLRenderer | null>
  controlsRef: RefObject<OrbitControls | null>
  layersGroupRef: RefObject<Group | null>
}

interface UseTiltSceneOptions extends TiltSceneHandles {
  canvasRef: RefObject<HTMLCanvasElement | null>
  guiRef: RefObject<GUI | null>
  skinTextureRef: RefObject<Texture | null>
  removeFocusOverlay: () => void
  onAfterRender?: () => void
  onTiltSceneInit?: (options: { camera: PerspectiveCamera; controls: OrbitControls }) => void
}

export function useTiltScene(options: UseTiltSceneOptions): TiltSceneHandles {
  const {
    canvasRef,
    guiRef,
    skinTextureRef,
    removeFocusOverlay,
    onAfterRender,
    onTiltSceneInit,
    sceneRef,
    cameraRef,
    rendererRef,
    controlsRef,
    layersGroupRef,
  } = options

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
      preserveDrawingBuffer: true, // Required for screenshot export
    })

    renderer.setSize(canvas.clientWidth, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace =
      defaultSettings.outputColorSpace === "linear" ? LinearSRGBColorSpace : SRGBColorSpace
    renderer.toneMapping =
      defaultSettings.toneMapping === "aces" ? ACESFilmicToneMapping : NoToneMapping
    renderer.toneMappingExposure = defaultSettings.toneMappingExposure

    const layersGroup = new Group()
    scene.add(layersGroup)
    layersGroupRef.current = layersGroup

    // Minimal lighting for glass materials
    const ambientLight = new AmbientLight(0xffffff, 0.6)
    scene.add(ambientLight)
    const directionalLight = new DirectionalLight(0xffffff, 0.8)
    directionalLight.position.set(5, 10, 7)
    scene.add(directionalLight)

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

    onTiltSceneInit?.({ camera, controls })

    let animationFrameId = 0

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
      onAfterRender?.()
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
      skinTextureRef.current?.dispose()
      skinTextureRef.current = null
      layersGroupRef.current = null
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      controlsRef.current = null
    }
  }, [
    canvasRef,
    guiRef,
    skinTextureRef,
    removeFocusOverlay,
    onAfterRender,
    onTiltSceneInit,
    sceneRef,
    cameraRef,
    rendererRef,
    controlsRef,
    layersGroupRef,
  ])

  return options
}
