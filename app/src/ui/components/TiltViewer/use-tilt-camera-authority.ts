import { useCallback, useEffect, useRef, useSyncExternalStore } from "react"
import { Spherical, Vector3 } from "three"
import type { PerspectiveCamera } from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { calculateCameraDistanceToFitBounds } from "../../utils/figma-to-3d-coordinates"

export type CameraResetBounds = {
  min: Vector3
  max: Vector3
  diagonal: number
}

export type TiltCameraViewState = {
  target: { x: number; y: number; z: number }
  position: { x: number; y: number; z: number }
  offset: { x: number; y: number; z: number }
  spherical: { radius: number; theta: number; phi: number }
  fov: number
  near: number
  far: number
  minDistance: number
  maxDistance: number
}

type Listener = (state: TiltCameraViewState) => void

function vec3ToObj(v: Vector3) {
  return { x: v.x, y: v.y, z: v.z }
}

function buildViewState(camera: PerspectiveCamera, controls: OrbitControls): TiltCameraViewState {
  const target = controls.target.clone()
  const position = camera.position.clone()
  const offset = position.clone().sub(target)
  const spherical = new Spherical().setFromVector3(offset)

  return {
    target: vec3ToObj(target),
    position: vec3ToObj(position),
    offset: vec3ToObj(offset),
    spherical: { radius: spherical.radius, theta: spherical.theta, phi: spherical.phi },
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    minDistance: controls.minDistance,
    maxDistance: controls.maxDistance,
  }
}

/**
 * Calculates camera pose to frame given bounds.
 * If direction is provided, uses it; otherwise adapts based on content aspect ratio.
 */
export function calculateCameraPoseForBounds(options: {
  bounds: CameraResetBounds
  fov: number
  aspect: number
  viewportCoverage?: number
  direction?: Vector3
}): { target: Vector3; position: Vector3 } {
  const { bounds, fov, aspect, viewportCoverage = 0.9, direction: fixedDirection } = options

  const target = bounds.min.clone().add(bounds.max).multiplyScalar(0.5)

  let direction: Vector3
  if (fixedDirection) {
    direction = fixedDirection.clone().normalize()
  } else {
    // Adaptive viewing angle based on content aspect ratio
    const width = bounds.max.x - bounds.min.x
    const height = bounds.max.y - bounds.min.y
    const boundsAspect = height > 0 ? width / height : 1
    const wideT = Math.max(0, Math.min(1, (boundsAspect - 1) / 1.2))
    // For square/tall: (0.75, 0.22, 1); for wide: shifts toward (0.47, 0.22, 1)
    direction = new Vector3(0.75 - 0.28 * wideT, 0.22, 1).normalize()
  }

  const fitDistance = calculateCameraDistanceToFitBounds({
    bounds,
    fov,
    aspect,
    cameraDirection: direction,
    target,
    viewportCoverage,
  })

  const position = target.clone().add(direction.multiplyScalar(fitDistance))

  return { target, position }
}

export class TiltCameraAuthority {
  private camera: PerspectiveCamera | null = null
  private controls: OrbitControls | null = null
  private viewState: TiltCameraViewState | null = null
  private listeners = new Set<Listener>()
  private onControlsChange: (() => void) | null = null
  private attachVersion = 0
  private attachVersionListeners = new Set<() => void>()
  private resetAnimationRafId: number | null = null

  // Centralized animation state
  private animationRafId: number | null = null
  private animationTarget: { position: Vector3; target: Vector3 } | null = null

  /**
   * Smoothly animates camera to a new pose. Features:
   * - Skips animation if already at destination (prevents re-selection jumps)
   * - Captures current mid-animation pose as start (smooth transitions)
   * - Single animation at a time (cancels previous)
   * @param pose Target position and look-at target
   * @param durationMs Animation duration (default 600ms)
   * @param onBeforeStart Optional callback before animation starts (e.g., to adjust controls)
   * @param onComplete Optional callback when animation finishes
   */
  animateTo(
    pose: { target: Vector3; position: Vector3 },
    durationMs = 600,
    options?: {
      onBeforeStart?: () => void
      onComplete?: () => void
    }
  ): void {
    const ctx = this.getThree()
    if (!ctx) return

    // Skip if already at same destination (threshold for floating point)
    const EPSILON = 0.01
    if (this.animationTarget) {
      const targetDist = this.animationTarget.target.distanceTo(pose.target)
      const posDist = this.animationTarget.position.distanceTo(pose.position)
      if (targetDist < EPSILON && posDist < EPSILON) {
        return
      }
    }

    // Cancel any existing animation
    if (this.animationRafId !== null) {
      cancelAnimationFrame(this.animationRafId)
      this.animationRafId = null
    }

    // Store new target for future comparison
    this.animationTarget = {
      position: pose.position.clone(),
      target: pose.target.clone(),
    }

    // Capture current pose (works mid-animation - uses live camera/controls values)
    const startTarget = ctx.controls.target.clone()
    const startPosition = ctx.camera.position.clone()

    options?.onBeforeStart?.()

    const startedAt = performance.now()

    // Cubic ease-in-out
    const easeInOut = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

    const tick = () => {
      const elapsed = performance.now() - startedAt
      const t = Math.min(1, elapsed / durationMs)
      const e = easeInOut(t)

      const currentTarget = startTarget.clone().lerp(pose.target, e)
      const currentPosition = startPosition.clone().lerp(pose.position, e)

      this.setPose({ target: currentTarget, position: currentPosition })

      if (t < 1) {
        this.animationRafId = requestAnimationFrame(tick)
      } else {
        this.animationRafId = null
        options?.onComplete?.()
      }
    }

    this.animationRafId = requestAnimationFrame(tick)
  }

  /**
   * Cancels any in-progress animateTo animation.
   */
  cancelAnimation(): void {
    if (this.animationRafId !== null) {
      cancelAnimationFrame(this.animationRafId)
      this.animationRafId = null
    }
    this.animationTarget = null
  }

  attach(camera: PerspectiveCamera, controls: OrbitControls) {
    if (this.camera === camera && this.controls === controls) return
    this.detach()

    this.camera = camera
    this.controls = controls
    this.viewState = buildViewState(camera, controls)
    this.attachVersion++
    this.emitAttachVersion()

    this.onControlsChange = () => {
      if (!this.camera || !this.controls) return
      this.viewState = buildViewState(this.camera, this.controls)
      this.emit()
    }
    controls.addEventListener("change", this.onControlsChange)
    this.emit()
  }

  detach() {
    if (this.resetAnimationRafId !== null) {
      cancelAnimationFrame(this.resetAnimationRafId)
      this.resetAnimationRafId = null
    }
    // Cancel centralized animation
    this.cancelAnimation()
    if (this.controls && this.onControlsChange) {
      this.controls.removeEventListener("change", this.onControlsChange)
    }
    this.onControlsChange = null
    this.camera = null
    this.controls = null
    this.viewState = null
  }

  dispose() {
    this.detach()
    this.listeners.clear()
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener)
    if (this.viewState) listener(this.viewState)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getViewState() {
    return this.viewState
  }

  getThree() {
    if (!this.camera || !this.controls) return null
    return { camera: this.camera, controls: this.controls }
  }

  setPose(pose: { target?: Vector3; position?: Vector3 }) {
    const ctx = this.getThree()
    if (!ctx) return
    const { camera, controls } = ctx

    if (pose.target) controls.target.copy(pose.target)
    if (pose.position) camera.position.copy(pose.position)

    controls.update()
    this.viewState = buildViewState(camera, controls)
    this.emit()
  }

  setFov(fov: number) {
    const ctx = this.getThree()
    if (!ctx) return
    ctx.camera.fov = fov
    ctx.camera.updateProjectionMatrix()
    this.viewState = buildViewState(ctx.camera, ctx.controls)
    this.emit()
  }

  setClippingPlanes(near: number, far: number) {
    const ctx = this.getThree()
    if (!ctx) return
    ctx.camera.near = near
    ctx.camera.far = far
    ctx.camera.updateProjectionMatrix()
    this.viewState = buildViewState(ctx.camera, ctx.controls)
    this.emit()
  }

  setDistanceLimits(minDistance: number, maxDistance: number) {
    const ctx = this.getThree()
    if (!ctx) return
    ctx.controls.minDistance = minDistance
    ctx.controls.maxDistance = maxDistance
    ctx.controls.update()
    this.viewState = buildViewState(ctx.camera, ctx.controls)
    this.emit()
  }

  mutateControls(mutator: (controls: OrbitControls) => void) {
    const ctx = this.getThree()
    if (!ctx) return
    mutator(ctx.controls)
    ctx.controls.update()
    this.viewState = buildViewState(ctx.camera, ctx.controls)
    this.emit()
  }

  /**
   * Resets camera to the default viewing angle for the given scene bounds.
   * Can be called both during initial setup and from a reset button.
   * @param animated - When true (default), smoothly animates to the new pose over 400ms.
   */
  resetToDefaultView(bounds: CameraResetBounds, fov: number, animated = true) {
    // Cancel any in-progress reset animation
    if (this.resetAnimationRafId !== null) {
      cancelAnimationFrame(this.resetAnimationRafId)
      this.resetAnimationRafId = null
    }

    const ctx = this.getThree()
    if (!ctx) return

    const { camera, controls } = ctx

    const pose = calculateCameraPoseForBounds({
      bounds,
      fov,
      aspect: camera.aspect,
      viewportCoverage: 0.9,
    })

    this.setFov(fov)

    if (!animated) {
      this.setPose({ target: pose.target, position: pose.position })
      return
    }

    // Animate from current pose to target pose
    const startTarget = controls.target.clone()
    const startPosition = camera.position.clone()
    const endTarget = pose.target
    const endPosition = pose.position
    const startedAt = performance.now()
    const DURATION_MS = 400

    // Cubic ease-in-out
    const easeInOut = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

    const tick = () => {
      const elapsed = performance.now() - startedAt
      const t = Math.min(1, elapsed / DURATION_MS)
      const e = easeInOut(t)

      const currentTarget = startTarget.clone().lerp(endTarget, e)
      const currentPosition = startPosition.clone().lerp(endPosition, e)

      this.setPose({ target: currentTarget, position: currentPosition })

      if (t < 1) {
        this.resetAnimationRafId = requestAnimationFrame(tick)
      } else {
        this.resetAnimationRafId = null
      }
    }

    this.resetAnimationRafId = requestAnimationFrame(tick)
  }

  private emit() {
    if (!this.viewState) return
    for (const listener of this.listeners) listener(this.viewState)
  }

  private emitAttachVersion() {
    for (const listener of this.attachVersionListeners) listener()
  }

  getAttachVersion() {
    return this.attachVersion
  }

  subscribeAttachVersion(listener: () => void) {
    this.attachVersionListeners.add(listener)
    return () => {
      this.attachVersionListeners.delete(listener)
    }
  }
}

export function useTiltCameraAuthority() {
  const cameraAuthorityRef = useRef<TiltCameraAuthority | null>(null)
  if (!cameraAuthorityRef.current) cameraAuthorityRef.current = new TiltCameraAuthority()

  useEffect(() => {
    const authority = cameraAuthorityRef.current!
    return () => authority.dispose()
  }, [])

  const onTiltSceneInit = useCallback((camera: PerspectiveCamera, controls: OrbitControls) => {
    cameraAuthorityRef.current!.attach(camera, controls)
  }, [])

  return { cameraAuthority: cameraAuthorityRef.current, onTiltSceneInit }
}

export function useTiltCameraAttachVersion(authority: TiltCameraAuthority) {
  const subscribe = useCallback(
    (onStoreChange: () => void) => authority.subscribeAttachVersion(onStoreChange),
    [authority]
  )
  const getSnapshot = useCallback(() => authority.getAttachVersion(), [authority])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
