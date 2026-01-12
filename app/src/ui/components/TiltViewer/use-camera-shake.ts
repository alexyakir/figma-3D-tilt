import { useCallback, useEffect, useRef } from "react"
import { Vector3 } from "three"
import type { TiltCameraAuthority } from "./use-tilt-camera-authority"

interface UseCameraShakeParams {
  cameraAuthority: TiltCameraAuthority
}

const SHAKE_DURATION_MS = 520
const MICRO_FREQ_HZ = 34
const MICRO_AMP_UNITS = 1.2
const MACRO_FREQ_HZ = 9
const MACRO_AMP_UNITS = 3.8
const DECAY_RATE = 10

function getShakeOffset(tSec: number, intensity: number): Vector3 {
  const decay = Math.exp(-DECAY_RATE * tSec)

  const microX = Math.sin(tSec * MICRO_FREQ_HZ * Math.PI * 2) * MICRO_AMP_UNITS
  const microY = Math.cos(tSec * MICRO_FREQ_HZ * Math.PI * 2) * MICRO_AMP_UNITS * 0.7

  const macroX = Math.sin(tSec * MACRO_FREQ_HZ * Math.PI * 2) * MACRO_AMP_UNITS
  const macroY = Math.cos(tSec * MACRO_FREQ_HZ * Math.PI * 2 + 0.3) * MACRO_AMP_UNITS * 0.8

  return new Vector3(
    (microX + macroX) * decay * intensity,
    (microY + macroY) * decay * intensity,
    0
  )
}

export function useCameraShake({ cameraAuthority }: UseCameraShakeParams) {
  const shakeRafIdRef = useRef<number | null>(null)
  const shakeStartedAtMsRef = useRef<number>(0)
  const shakeIntensityRef = useRef<number>(1)
  const baseOffsetRef = useRef<Vector3>(new Vector3())
  const baseOffsetLenRef = useRef<number>(0)

  const cancelShake = useCallback(() => {
    if (shakeRafIdRef.current !== null) {
      cancelAnimationFrame(shakeRafIdRef.current)
      shakeRafIdRef.current = null
    }
  }, [])

  const triggerShake = useCallback(
    (intensity = 1) => {
      const three = cameraAuthority.getThree()
      const camera = three?.camera ?? null
      const controls = three?.controls ?? null
      if (!camera || !controls) return

      cancelShake()

      // Store original camera offset from the controls target.
      baseOffsetRef.current.copy(camera.position).sub(controls.target)
      baseOffsetLenRef.current = baseOffsetRef.current.length()
      shakeIntensityRef.current = intensity
      shakeStartedAtMsRef.current = performance.now()

      const tick = (now: number) => {
        const threeNow = cameraAuthority.getThree()
        const cameraNow = threeNow?.camera ?? null
        const controlsNow = threeNow?.controls ?? null
        if (!cameraNow || !controlsNow) {
          shakeRafIdRef.current = null
          return
        }

        const elapsedMs = Math.max(0, now - shakeStartedAtMsRef.current)
        const t = Math.min(1, elapsedMs / SHAKE_DURATION_MS)
        const offset = getShakeOffset((elapsedMs / 1000), shakeIntensityRef.current)
        const distanceScale = Math.min(6, Math.max(1, baseOffsetLenRef.current / 350))
        offset.multiplyScalar(distanceScale)

        cameraAuthority.setPose({
          position: controlsNow.target.clone().add(baseOffsetRef.current).add(offset),
        })

        if (t < 1) {
          shakeRafIdRef.current = requestAnimationFrame(tick)
        } else {
          // Restore clean base pose so the camera doesn't drift.
          cameraAuthority.setPose({
            position: controlsNow.target.clone().add(baseOffsetRef.current),
          })
          shakeRafIdRef.current = null
        }
      }

      shakeRafIdRef.current = requestAnimationFrame(tick)
    },
    [cameraAuthority, cancelShake]
  )

  useEffect(() => cancelShake, [cancelShake])

  return { triggerShake }
}


