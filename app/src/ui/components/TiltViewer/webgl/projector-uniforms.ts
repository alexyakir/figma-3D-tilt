import { Matrix4, OrthographicCamera, PerspectiveCamera, Vector3 } from "three"
import type { ProjectorUniforms } from "../tilt-viewer.types"

const projectorForwardTempWorld = new Vector3()
const projectorViewMatrix = new Matrix4()

export function updateProjectorUniforms(
  projector: OrthographicCamera,
  camera: PerspectiveCamera,
  uniforms: ProjectorUniforms
): void {
  projector.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)

  projectorViewMatrix.multiplyMatrices(
    projector.projectionMatrix,
    projector.matrixWorldInverse
  )
  uniforms.uProjectorViewProjection.value.copy(projectorViewMatrix)

  projector.getWorldDirection(projectorForwardTempWorld)
  projectorForwardTempWorld.applyMatrix4(camera.matrixWorldInverse).normalize()
  uniforms.uProjectorForwardView.value.copy(projectorForwardTempWorld)
}

