import { useCallback, useEffect, useRef } from "react"
import type { RefObject } from "react"
import {
  Box3,
  BoxGeometry,
  Color,
  Group,
  Mesh,
  OrthographicCamera,
  Vector3,
} from "three"
import type { FigmaLayer } from "../../../shared/types/figma-layer"
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import {
  calculateCameraDistance,
  calculateSceneBounds,
  figmaToThreeJSCoordinates,
  getLayerMeshCenter,
  positionCameraAtDefaultAngle,
} from "../../utils/figma-to-3d-coordinates"
import type {
  LayerMeshUserData,
  ProjectorMaterial,
} from "./tilt-viewer.types"
import type { TiltSceneHandles } from "./use-tilt-scene"

interface UseLayerSlabsParams {
  layers: FigmaLayer[]
  settings: SceneSettings
  layerSpacingScale: number
  layerIdToMeshMap: RefObject<Map<string, Mesh>>
  controlsRef: TiltSceneHandles["controlsRef"]
  cameraRef: TiltSceneHandles["cameraRef"]
  layersGroupRef: TiltSceneHandles["layersGroupRef"]
  sharedMaterialRef: TiltSceneHandles["sharedMaterialRef"]
  lightsRef: TiltSceneHandles["lightsRef"]
  projectorCameraRef: TiltSceneHandles["projectorCameraRef"]
  removeFocusOverlay: () => void
  clearSpatialReference: () => void
  updateSpatialReference: (options: {
    showGrid: boolean
    gridSize: number
    showAxes: boolean
    showBoundingBoxes: boolean
    gridBottomYPosition: number
  }) => void
  setGridBottomYPosition: (value: number) => void
}

export function useLayerSlabs({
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
}: UseLayerSlabsParams) {
  const previousLayersRef = useRef<FigmaLayer[] | null>(null)
  const previousSpacingRef = useRef<number | null>(null)
  const previousCameraSettingsKeyRef = useRef<string>("")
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
    const castsShadows = settings.shadowsEnabled && settings.directionalLightEnabled
    mesh.castShadow = castsShadows
    mesh.receiveShadow = castsShadows
    mesh.layers.enable(1)

    const center = getLayerMeshCenter(layer)
    const scaledDepth = center.z * layerSpacingScale
    const position = figmaToThreeJSCoordinates(
      center.x,
      center.y,
      scaledDepth,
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
      material
    ) {
      const standardMaterial = material as ProjectorMaterial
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
  }, [
    settings.surfaceThickness,
    sharedMaterialRef,
    layerSpacingScale,
    settings.shadowsEnabled,
    settings.directionalLightEnabled,
  ])

  useEffect(() => {
    const layersChanged = previousLayersRef.current !== layers
    const cameraSettingsKey = `${settings.cameraFOV}|${settings.cameraInitialDistance}|${settings.minZoomDistance}|${settings.maxZoomDistance}`
    const cameraSettingsChanged = previousCameraSettingsKeyRef.current !== cameraSettingsKey
    const shouldResetCamera = layersChanged || cameraSettingsChanged || previousLayersRef.current === null
    const camera = cameraRef.current
    const controls = controlsRef.current
    const layersGroup = layersGroupRef.current

    if (!camera || !controls || !layersGroup) return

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

    const bounds = calculateSceneBounds(layers, { depthScale: layerSpacingScale })

    for (const layer of layers) {
      const mesh = createMeshFromLayer(layer, bounds.center)
      if (!mesh) {
        continue
      }
      layersGroup.add(mesh)
      layerIdToMeshMap.current.set(layer.id, mesh)
    }

    if (projectorCameraRef.current) {
      fitProjectorToLayersGroup(projectorCameraRef.current, layersGroup)
    }

    if (shouldResetCamera) {
      const distance = calculateCameraDistance(
        bounds.diagonal,
        settings.cameraFOV,
        settings.cameraInitialDistance
      )
      positionCameraAtDefaultAngle(camera, distance, bounds.center)
      controls.target.set(0, 0, 0)
    }

    camera.near = bounds.diagonal * 0.01
    camera.far = bounds.diagonal * 10
    camera.updateProjectionMatrix()

    if (lightsRef.current.directional) {
      const shadowSize = bounds.diagonal * 0.75
      const directional = lightsRef.current.directional
      directional.shadow.camera.left = -shadowSize
      directional.shadow.camera.right = shadowSize
      directional.shadow.camera.top = shadowSize
      directional.shadow.camera.bottom = -shadowSize
      directional.shadow.camera.near = 0.5
      directional.shadow.camera.far = bounds.diagonal * 3
      directional.shadow.camera.updateProjectionMatrix()
    }

    controls.minDistance = bounds.diagonal * settings.minZoomDistance
    controls.maxDistance = bounds.diagonal * settings.maxZoomDistance
    controls.update()

    const newGridBottomYPosition = bounds.min.y
    setGridBottomYPosition(newGridBottomYPosition)
    updateSpatialReference({
      showGrid: settings.showGrid,
      gridSize: settings.gridSize,
      showAxes: settings.showAxes,
      showBoundingBoxes: settings.showBoundingBoxes,
      gridBottomYPosition: newGridBottomYPosition,
    })

    previousLayersRef.current = layers
    previousSpacingRef.current = layerSpacingScale
    previousCameraSettingsKeyRef.current = cameraSettingsKey
  }, [
    layers,
    layerSpacingScale,
    cameraRef,
    controlsRef,
    layersGroupRef,
    sharedMaterialRef,
    lightsRef,
    projectorCameraRef,
    layerIdToMeshMap,
    removeFocusOverlay,
    clearSpatialReference,
    createMeshFromLayer,
    settings.cameraFOV,
    settings.cameraInitialDistance,
    settings.minZoomDistance,
    settings.maxZoomDistance,
    settings.surfaceThickness,
    settings.shadowsEnabled,
    settings.directionalLightEnabled,
    settings.showGrid,
    settings.gridSize,
    settings.showAxes,
    settings.showBoundingBoxes,
    updateSpatialReference,
    setGridBottomYPosition,
  ])
}

function fitProjectorToLayersGroup(
  projector: OrthographicCamera | null,
  group: Group | null
) {
  if (!projector || !group || group.children.length === 0) {
    return
  }

  const box = new Box3().setFromObject(group)
  if (box.isEmpty()) {
    return
  }

  const size = new Vector3()
  const center = new Vector3()
  box.getSize(size)
  box.getCenter(center)

  const marginMultiplier = 1
  const offset = Math.max(2, size.z * 0.3)
  projector.position.set(center.x, center.y, box.max.z + offset)
  projector.up.set(0, 1, 0)
  projector.lookAt(center)

  const halfWidth = (size.x * marginMultiplier) / 2
  const halfHeight = (size.y * marginMultiplier) / 2
  projector.left = -halfWidth
  projector.right = halfWidth
  projector.top = halfHeight
  projector.bottom = -halfHeight

  const near = Math.max(0.01, projector.position.z - box.max.z - 0.1)
  const far = Math.max(near + 1, projector.position.z - box.min.z + 0.1)
  projector.near = near
  projector.far = far
  projector.updateProjectionMatrix()
}

