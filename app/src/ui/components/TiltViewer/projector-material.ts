import {
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type ColorRepresentation,
} from "three"
import type { MaterialVariant, SceneSettings } from "../../utils/3d-visualization-styling"
import type { ProjectorUniforms, ProjectorMaterial } from "./tilt-viewer.types"
import { applyProjectorShaderPatch } from "./webgl/projector-shader"

export function getEffectiveMaterialVariant(settings: SceneSettings): MaterialVariant {
  if (settings.materialVariant === "basic") {
    return "basic"
  }

  const hasLighting = settings.ambientLightEnabled || settings.directionalLightEnabled
  if (!hasLighting) {
    return "basic"
  }

  return settings.materialVariant
}

function createBaseMaterialOptions(settings: SceneSettings) {
  return {
    color: settings.surfaceColor as ColorRepresentation,
    opacity: settings.surfaceOpacity,
    transparent: settings.surfaceOpacity < 1,
    depthWrite: true,
  }
}

export function createProjectorMaterial(
  settings: SceneSettings,
  uniforms: ProjectorUniforms
): ProjectorMaterial {
  let material: ProjectorMaterial
  const resolvedVariant = getEffectiveMaterialVariant(settings)
  const options = createBaseMaterialOptions(settings)

  switch (resolvedVariant) {
    case "basic":
      material = new MeshBasicMaterial(options)
      break
    case "lambert":
      material = new MeshLambertMaterial(options)
      break
    case "standard":
    default:
      material = new MeshStandardMaterial({
        ...options,
        metalness: settings.surfaceMetalness,
        roughness: settings.surfaceRoughness,
      })
      break
  }

  applyProjectorShaderPatch(material, uniforms)
  material.userData.materialVariant = resolvedVariant
  return material
}

export function syncProjectorMaterialWithSettings(
  material: ProjectorMaterial,
  settings: SceneSettings
) {
  const resolvedVariant = getEffectiveMaterialVariant(settings)
  material.userData.materialVariant = resolvedVariant
  material.color.set(settings.surfaceColor)
  material.opacity = settings.surfaceOpacity
  material.transparent = settings.surfaceOpacity < 1

  if (material instanceof MeshStandardMaterial) {
    material.metalness = settings.surfaceMetalness
    material.roughness = settings.surfaceRoughness
  }
}

