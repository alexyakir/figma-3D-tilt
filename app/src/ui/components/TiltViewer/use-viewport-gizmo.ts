import { useEffect, useSyncExternalStore } from "react"
import type { RefObject } from "react"
import type { WebGLRenderer } from "three"
import { ViewportGizmo } from "three-viewport-gizmo"
import { compKey } from "./comp-key"
import { useTiltCameraAttachVersion, type TiltCameraAuthority } from "./use-tilt-camera-authority"

interface UseViewportGizmoOptions {
  viewportGizmoRef: RefObject<ViewportGizmo | null>
  containerRef: RefObject<HTMLDivElement | null>
  rendererRef: RefObject<WebGLRenderer | null>
  cameraAuthority: TiltCameraAuthority
}

export function useViewportGizmo({
  viewportGizmoRef,
  containerRef,
  rendererRef,
  cameraAuthority,
}: UseViewportGizmoOptions) {
  const cameraAttachVersion = useTiltCameraAttachVersion(cameraAuthority)
  const hasDarkClass = useSyncExternalStore(
    (callback) => {
      const observer = new MutationObserver(callback)
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
      return () => observer.disconnect()
    },
    () => document.documentElement.classList.contains("dark")
  )

  useEffect(() => {
    const container = containerRef.current
    const renderer = rendererRef.current
    const three = cameraAuthority.getThree()
    const camera = three?.camera ?? null
    const controls = three?.controls ?? null
    if (!container || !camera || !renderer) return

    const themeRoot =
      document.querySelector<HTMLElement>(".figma-3d-tilt") ?? document.documentElement

    const readCssVar = (name: string, fallback?: string) => {
      const value = getComputedStyle(themeRoot)
        .getPropertyValue(name)
        .trim()
      return value || fallback
    }

    const faceStyle = {
      enabled: true,
      color: readCssVar("--card"),
      opacity: 1,
      scale: .8,
      labelColor: readCssVar("--card-foreground"),
      hover: {
        color: readCssVar("--popover"),
        opacity: 1,
        scale: .8,
        labelColor: readCssVar("--primary"),
      },
    }

    const gizmo = new ViewportGizmo(camera, renderer, {
      container,
      type: "cube",
      size: 96,
      placement: "top-left",
      offset: { top: 10, left: 10 },
      className: `${compKey}-orientation-cube`,
      resolution: 256,
      font: {
        family: readCssVar("--font-sans", "Inter, sans-serif"),
        weight: 600,
      },
      background: { enabled: false },
      corners: { enabled: true, opacity: 0, hover: { color: readCssVar("--primary"), opacity: 1 } },
      edges: { enabled: true, opacity: 0, hover: { color: readCssVar("--primary"), opacity: 1 } },
      x: { ...faceStyle, label: "Right" },
      y: { ...faceStyle, label: "Top" },
      z: { ...faceStyle, label: "Front" },
      nx: { ...faceStyle, label: "Left" },
      ny: { ...faceStyle, label: "  Bottom  " }, // non-breaking spaces before and after "Bottom"
      nz: { ...faceStyle, label: "Back" },
    })

    if (controls) {
      gizmo.attachControls(controls)
    }

    viewportGizmoRef.current = gizmo
    gizmo.update()

    const resizeObserver = new ResizeObserver(() => {
      gizmo.update()
    })
    resizeObserver.observe(container)

    return () => {
      resizeObserver.disconnect()
      gizmo.dispose()
      viewportGizmoRef.current = null
    }
  }, [
    viewportGizmoRef,
    containerRef,
    rendererRef,
    cameraAuthority,
    cameraAttachVersion,
    hasDarkClass,
  ])
}
