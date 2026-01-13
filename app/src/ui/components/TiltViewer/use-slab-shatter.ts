import type { RefObject } from "react"
import { useCallback, useEffect, useRef } from "react"
import {
  Box3,
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  Vector2,
  type Material,
  type Group,
} from "three"
import { fracture, FractureOptions } from "three-pinata"
import type { LayerMeshPair } from "./tilt-viewer.types"
import type { TiltCameraAuthority } from "./use-tilt-camera-authority"

interface UseSlabShatterParams {
  figmaLayerIdToSlabMeshMap: RefObject<Map<string, LayerMeshPair>>
  layersGroupRef: RefObject<Group | null>
  cameraAuthority: TiltCameraAuthority
  triggerShake: (intensity?: number) => void
  removeFocusOverlay: () => void
  onShatterComplete: (figmaLayerId: string) => void
}

interface FragmentState {
  mesh: Mesh
  velocity: Vector3
  angularVelocity: Vector3
  initialOpacity: number
  initialScale: number
}

interface AnimatingSlabState {
  rafId: number
  fragments: FragmentState[]
}

const ANIMATION_DURATION_MS = 950
const BASE_SPEED_UNITS_PER_SEC = 850
const SPEED_VARIATION_RATIO = 0.45
const DRAG_PER_FRAME_60FPS = 0.985
const GRAVITY_UNITS_PER_SEC2 = 260
const TUMBLE_SPEED_MAX_RAD_PER_SEC = 14
const SCALE_SHRINK_RATIO = 0.1
const FADE_START_RATIO = 0.78
const MULTI_SHATTER_STAGGER_DELAY_MS = 120

function disposeMaterial(material: Material | Material[]): void {
  if (Array.isArray(material)) {
    material.forEach((m) => m.dispose())
    return
  }
  material.dispose()
}

function getMeshOpacity(material: Material | Material[]): number {
  const first = Array.isArray(material) ? material[0] : material
  return first instanceof MeshBasicMaterial ? first.opacity : 1
}

function setMeshOpacity(material: Material | Material[], opacity: number): void {
  const mats = Array.isArray(material) ? material : [material]
  for (const mat of mats) {
    if (mat instanceof MeshBasicMaterial) {
      mat.transparent = true
      mat.opacity = opacity
      mat.needsUpdate = true
    }
  }
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function darkenColorHex(hex: number, amount01: number): number {
  const r = (hex >> 16) & 0xff
  const g = (hex >> 8) & 0xff
  const b = hex & 0xff
  const f = clamp01(1 - amount01)
  return ((Math.round(r * f) & 0xff) << 16) | ((Math.round(g * f) & 0xff) << 8) | (Math.round(b * f) & 0xff)
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function getDynamicFragmentCount(slabGeometryParams: BoxGeometry["parameters"] | null): number {
  const BASE_COUNT = 32
  const MIN_COUNT = 32
  const MAX_COUNT = 220

  if (!slabGeometryParams) return BASE_COUNT

  // Linear-in-area scaling with a gentle slope keeps small slabs punchy without
  // immediately saturating medium slabs at MAX_COUNT.
  const area = Math.max(1, slabGeometryParams.width * slabGeometryParams.height)
  const scaled = Math.round(BASE_COUNT + area / 4000)
  return clamp(scaled, MIN_COUNT, MAX_COUNT)
}

function getAreaSpeedScale(slabGeometryParams: BoxGeometry["parameters"] | null): number {
  if (!slabGeometryParams) return 1
  const area = Math.max(1, slabGeometryParams.width * slabGeometryParams.height)
  // Slightly boost large slabs so the burst reads similarly at scale.
  return clamp(1 + area / 350000, 1, 2.4)
}

function getCameraDistanceSpeedScale(cameraDistanceToTarget: number | null): number {
  if (typeof cameraDistanceToTarget !== "number" || !Number.isFinite(cameraDistanceToTarget)) return 1
  // Match perceived punch across zoom levels (screen-space). Cap to avoid absurd velocities.
  return clamp(cameraDistanceToTarget / 450, 1, 3.5)
}

function getFractureSubdivisionCount(length: number): number {
  // Fracture quality depends on triangle density. The default BoxGeometry has very few triangles,
  // so large slabs produce huge chunks. Add segments for large dimensions (clamped for perf).
  return clamp(Math.round(length / 140), 1, 18)
}

function shouldUseGridShatter(slabGeometryParams: BoxGeometry["parameters"] | null): boolean {
  if (!slabGeometryParams) return false
  const area = slabGeometryParams.width * slabGeometryParams.height
  return area >= 160 * 160
}

function clampInt(v: number, min: number, max: number) {
  return Math.trunc(clamp(v, min, max))
}

export function useSlabShatter({
  figmaLayerIdToSlabMeshMap,
  layersGroupRef,
  cameraAuthority,
  triggerShake,
  removeFocusOverlay,
  onShatterComplete,
}: UseSlabShatterParams) {
  // Per-slab animation tracking (enables concurrent animations for multi-shatter)
  const animatingSlabsRef = useRef<Map<string, AnimatingSlabState>>(new Map())
  // Staggered shatter timeout IDs (for cleanup on unmount or early cancellation)
  const staggeredShatterTimeoutIdsRef = useRef<Set<number>>(new Set())

  const cleanupSlabFragments = useCallback((figmaLayerId: string) => {
    const layersGroup = layersGroupRef.current
    const slabState = animatingSlabsRef.current.get(figmaLayerId)
    if (!slabState) return

    cancelAnimationFrame(slabState.rafId)

    if (layersGroup) {
      for (const frag of slabState.fragments) {
        layersGroup.remove(frag.mesh)
        frag.mesh.geometry.dispose()
        disposeMaterial(frag.mesh.material as Material | Material[])
      }
    }

    animatingSlabsRef.current.delete(figmaLayerId)
  }, [layersGroupRef])

  const cleanupAllFragments = useCallback(() => {
    // Clear pending staggered shatter timeouts first
    for (const timeoutId of staggeredShatterTimeoutIdsRef.current) {
      window.clearTimeout(timeoutId)
    }
    staggeredShatterTimeoutIdsRef.current.clear()

    for (const figmaLayerId of animatingSlabsRef.current.keys()) {
      cleanupSlabFragments(figmaLayerId)
    }
  }, [cleanupSlabFragments])

  useEffect(() => cleanupAllFragments, [cleanupAllFragments])

  const shatterSlab = useCallback(
    (figmaLayerId: string) => {

      // Guard: skip if THIS specific slab is already animating
      if (animatingSlabsRef.current.has(figmaLayerId)) {
        // Still notify completion so batch tracking doesn't hang
        onShatterComplete(figmaLayerId)
        return
      }

      const layersGroup = layersGroupRef.current
      const pair = figmaLayerIdToSlabMeshMap.current.get(figmaLayerId)
      if (!layersGroup || !pair) {
        // Still notify completion so batch tracking doesn't hang
        onShatterComplete(figmaLayerId)
        return
      }

      const originalBoxMesh = pair.box
      const originalPlaneMesh = pair.plane
      const slabGeometryParams = (originalBoxMesh.geometry as BoxGeometry | undefined)?.parameters ?? null

      // Ensure matrices are current for center calculations.
      originalBoxMesh.updateMatrixWorld(true)

      const three = cameraAuthority.getThree()
      const camera = three?.camera ?? null
      const controls = three?.controls ?? null
      const cameraDir =
        camera && controls ? camera.position.clone().sub(controls.target).normalize() : null
      const cameraDistanceToTarget =
        camera && controls ? camera.position.distanceTo(controls.target) : null

      // Remove selection adornments before fracture so fragments don't inherit them.
      removeFocusOverlay()

      // Hide projection skin.
      originalPlaneMesh.visible = false

      // Remove icon meshes (and their overlay meshes) from the box before fracturing.
      const iconChildren = originalBoxMesh.children.filter(
        (child) => child instanceof Mesh && typeof (child.userData as { iconFace?: unknown }).iconFace !== "undefined"
      ) as Mesh[]
      for (const iconMesh of iconChildren) {
        originalBoxMesh.remove(iconMesh)
        iconMesh.geometry.dispose()
        disposeMaterial(iconMesh.material as Material | Material[])
      }

      // Hide border (keep it alive to avoid useLayerFocus touching disposed materials).
      pair.border.visible = false

      // Hide the source slab immediately.
      originalBoxMesh.visible = false

      const baseMaterial = originalBoxMesh.material
      const baseOpacity = getMeshOpacity(baseMaterial as Material | Material[])

      const outsideMaterial =
        baseMaterial instanceof MeshBasicMaterial ? baseMaterial.clone() : new MeshBasicMaterial({ color: 0xffffff })
      outsideMaterial.transparent = baseOpacity < 1
      outsideMaterial.opacity = baseOpacity

      const insideMaterial = outsideMaterial.clone()
      insideMaterial.color.setHex(darkenColorHex(insideMaterial.color.getHex(), 0.45))

      const fragmentCount = getDynamicFragmentCount(slabGeometryParams)
      const speedAreaScale = getAreaSpeedScale(slabGeometryParams)

      const options = new FractureOptions()
      options.fragmentCount = fragmentCount
      options.fractureMode = "Convex"
      options.fracturePlanes = { x: true, y: true, z: true }
      options.insideMaterial = insideMaterial
      options.textureScale = new Vector2(1, 1)
      options.textureOffset = new Vector2(0, 0)

      const slabW = slabGeometryParams?.width ?? 1
      const slabH = slabGeometryParams?.height ?? 1
      const slabD = slabGeometryParams?.depth ?? 1

      let fragments: Mesh[] = []
      const isGridShatter = shouldUseGridShatter(slabGeometryParams)
      if (isGridShatter) {
        const cols = clampInt(Math.round(slabW / 60), 4, 24)
        const rows = clampInt(Math.round(slabH / 60), 4, 24)
        const cellW = slabW / cols
        const cellH = slabH / rows
        const slabLocalCenterOffset = new Vector3(-slabW / 2 + cellW / 2, slabH / 2 - cellH / 2, 0)

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const localOffset = new Vector3(
              slabLocalCenterOffset.x + c * cellW,
              slabLocalCenterOffset.y - r * cellH,
              0
            )
              .multiply(originalBoxMesh.scale)
              .applyQuaternion(originalBoxMesh.quaternion)

            const mesh = new Mesh(
              new BoxGeometry(cellW, cellH, slabD),
              [outsideMaterial.clone(), insideMaterial.clone()]
            )
            mesh.position.copy(originalBoxMesh.position).add(localOffset)
            mesh.quaternion.copy(originalBoxMesh.quaternion)
            mesh.scale.copy(originalBoxMesh.scale)
            fragments.push(mesh)
          }
        }
      } else {
        const segX = getFractureSubdivisionCount(slabW)
        const segY = getFractureSubdivisionCount(slabH)
        const segZ = clamp(Math.round(slabD / 20), 1, 4)

        const fractureGeometry = new BoxGeometry(slabW, slabH, slabD, segX, segY, segZ)
        const fractureSourceMesh = new Mesh(fractureGeometry, outsideMaterial)
        fractureSourceMesh.position.copy(originalBoxMesh.position)
        fractureSourceMesh.quaternion.copy(originalBoxMesh.quaternion)
        fractureSourceMesh.scale.copy(originalBoxMesh.scale)

        try {
          const frags = fracture(fractureSourceMesh, options)
          fragments = frags.map((frag) => {
            const geometry = frag.toGeometry()
            geometry.computeBoundingBox()
            const mesh = new Mesh(geometry, [outsideMaterial.clone(), insideMaterial.clone()])

            // IMPORTANT: Recenter each fragment geometry around its own local center so rotations look natural.
            // Without this, fragments rotate around the slab's origin, which reads like "revolving" on large slabs.
            const localCenter = geometry.boundingBox
              ? geometry.boundingBox.getCenter(new Vector3())
              : new Vector3()
            geometry.translate(-localCenter.x, -localCenter.y, -localCenter.z)

            const worldOffset = localCenter
              .clone()
              .multiply(originalBoxMesh.scale)
              .applyQuaternion(originalBoxMesh.quaternion)

            mesh.position.copy(originalBoxMesh.position).add(worldOffset)
            mesh.quaternion.copy(originalBoxMesh.quaternion)
            mesh.scale.copy(originalBoxMesh.scale)

            return mesh
          })
        } catch {
          // If fracture fails (peer mismatch with three.js), restore the slab so we don't permanently hide content.
          originalBoxMesh.visible = true
          pair.border.visible = true
          fractureGeometry.dispose()
          // Still notify completion so batch tracking doesn't hang
          onShatterComplete(figmaLayerId)
          return
        }
        fractureGeometry.dispose()
      }

      // Add fragments to scene and seed physics.
      const originalWorldCenter = new Vector3()
      originalBoxMesh.getWorldPosition(originalWorldCenter)

      // Camera basis (view plane). When the camera is side-on, screen-space spread is Y/Z; this prevents the
      // explosion from collapsing into mostly "up/down" motion for thin slabs.
      const viewRight = camera ? new Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize() : null
      const viewUp = camera ? new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize() : null

      const cameraDistanceSpeedScale = getCameraDistanceSpeedScale(cameraDistanceToTarget)
      const gridSpeedDampener = isGridShatter ? 0.78 : 1
      const gravityScale = isGridShatter ? 1.35 : 1

      fragments.forEach((m) => layersGroup.add(m))
      layersGroup.updateMatrixWorld(true)

      let _fragmentIdx = 0
      const fragmentStates: FragmentState[] = fragments.map((mesh) => {
        const bbox = new Box3().setFromObject(mesh)
        const fragWorldCenter = new Vector3()
        bbox.getCenter(fragWorldCenter)
        const fragSize = bbox.getSize(new Vector3())
        const fragDiag = fragSize.length()

        // Raw outward direction from the slab center.
        const rawOut = fragWorldCenter.clone().sub(originalWorldCenter)

        // Size-invariant explosion direction:
        // - Prefer a circular spread in the camera view plane (right/up) so it reads as 360° in-frame even when camera is side-on.
        // - Blend in some true outward direction so it still "belongs" to the slab volume.
        // - Add a bit of 3D volume (forward/back + jitter) so it doesn't feel flat.
        let direction = rawOut.lengthSq() < 1e-6 ? new Vector3(0, 1, 0) : rawOut.clone().normalize()

        if (viewRight && viewUp) {
          const theta = Math.random() * Math.PI * 2
          const planeDir = viewRight
            .clone()
            .multiplyScalar(Math.cos(theta))
            .add(viewUp.clone().multiplyScalar(Math.sin(theta)))
            .normalize()

          const planeWeight = 0.85
          direction = planeDir.multiplyScalar(planeWeight).add(direction.multiplyScalar(1 - planeWeight))
        }

        if (cameraDir) {
          direction.add(cameraDir.clone().multiplyScalar(0.22 * (Math.random() * 2 - 1)))
        }
        direction.add(
          new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
            .normalize()
            .multiplyScalar(0.25)
        )
        direction.normalize()

        const speed =
          BASE_SPEED_UNITS_PER_SEC *
          speedAreaScale *
          cameraDistanceSpeedScale *
          gridSpeedDampener *
          (1 + (Math.random() - 0.5) * 2 * SPEED_VARIATION_RATIO)

        const velocity = direction.multiplyScalar(speed)
        if (isGridShatter) {
          // Avoid perfectly symmetric "upward" motion on large slabs.
          if (velocity.y > 0) {
            velocity.y *= 0.65
          }
          // Mild constant downward impulse (units/sec) so big bursts feel a bit more grounded.
          velocity.y -= 120
        }

        _fragmentIdx += 1
        const tumbleScale = clamp(40 / Math.max(1e-3, fragDiag), 0.25, 1.1)
        const tumbleMax = TUMBLE_SPEED_MAX_RAD_PER_SEC * tumbleScale
        const angularVelocity = new Vector3(
          (Math.random() * 2 - 1) * tumbleMax,
          (Math.random() * 2 - 1) * tumbleMax,
          (Math.random() * 2 - 1) * tumbleMax
        )

        return {
          mesh,
          velocity,
          angularVelocity,
          initialOpacity: getMeshOpacity(mesh.material as Material | Material[]),
          initialScale: mesh.scale.x,
        }
      })

      // Trigger camera shake (compounds naturally for multi-shatter since each call restarts)
      triggerShake(2.6)

      const startedAtMs = performance.now()
      let lastNow = startedAtMs

      const tick = (now: number) => {
        const slabState = animatingSlabsRef.current.get(figmaLayerId)
        if (!slabState) return

        const elapsedMs = now - startedAtMs
        const progress = clamp01(elapsedMs / ANIMATION_DURATION_MS)

        const dtSec = Math.max(0, (now - lastNow) / 1000)
        lastNow = now

        // Make drag frame-rate independent. (DRAG_PER_FRAME_60FPS is tuned at 60fps.)
        const dragFactor = Math.pow(DRAG_PER_FRAME_60FPS, dtSec * 60)

        for (const frag of slabState.fragments) {
          frag.mesh.position.addScaledVector(frag.velocity, dtSec)

          frag.velocity.multiplyScalar(dragFactor)
          frag.velocity.y -= GRAVITY_UNITS_PER_SEC2 * gravityScale * dtSec

          frag.mesh.rotation.x += frag.angularVelocity.x * dtSec
          frag.mesh.rotation.y += frag.angularVelocity.y * dtSec
          frag.mesh.rotation.z += frag.angularVelocity.z * dtSec

          const scale = frag.initialScale * (1 - progress * SCALE_SHRINK_RATIO)
          frag.mesh.scale.setScalar(scale)

          if (progress > FADE_START_RATIO) {
            const fadeProgress = (progress - FADE_START_RATIO) / (1 - FADE_START_RATIO)
            const opacity = frag.initialOpacity * (1 - clamp01(fadeProgress))
            setMeshOpacity(frag.mesh.material as Material | Material[], opacity)
          }
        }

        if (progress >= 1) {
          cleanupSlabFragments(figmaLayerId)
          onShatterComplete(figmaLayerId)
        } else {
          // Schedule next frame and update rafId in state
          const nextRafId = requestAnimationFrame(tick)
          const currentState = animatingSlabsRef.current.get(figmaLayerId)
          if (currentState) {
            currentState.rafId = nextRafId
          }
        }
      }

      // Store initial state and start animation
      const initialRafId = requestAnimationFrame(tick)
      animatingSlabsRef.current.set(figmaLayerId, {
        rafId: initialRafId,
        fragments: fragmentStates,
      })
    },
    [
      cleanupSlabFragments,
      figmaLayerIdToSlabMeshMap,
      layersGroupRef,
      cameraAuthority,
      onShatterComplete,
      removeFocusOverlay,
      triggerShake,
    ]
  )

  /**
   * Shatter multiple slabs with staggered timing for "machine gun" effect.
   * Each slab animation starts with a delay, creating overlapping explosions.
   */
  const shatterSlabs = useCallback(
    (figmaLayerIds: string[], delayMs = MULTI_SHATTER_STAGGER_DELAY_MS) => {
      figmaLayerIds.forEach((figmaLayerId, index) => {
        const timeoutId = window.setTimeout(() => {
          staggeredShatterTimeoutIdsRef.current.delete(timeoutId)
          shatterSlab(figmaLayerId)
        }, index * delayMs)
        staggeredShatterTimeoutIdsRef.current.add(timeoutId)
      })
    },
    [shatterSlab]
  )

  return { shatterSlab, shatterSlabs, cleanupAllFragments }
}
