import { useEffect, useSyncExternalStore } from "react"
import type { RefObject } from "react"
import type { PerspectiveCamera, WebGLRenderer } from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { ViewportGizmo } from "three-viewport-gizmo"
import { compKey } from "./comp-key"

interface UseViewportGizmoOptions {
  viewportGizmoRef: RefObject<ViewportGizmo | null>
  containerRef: RefObject<HTMLDivElement | null>
  cameraRef: RefObject<PerspectiveCamera | null>
  rendererRef: RefObject<WebGLRenderer | null>
  controlsRef: RefObject<OrbitControls | null>
}

export function useViewportGizmo({
  viewportGizmoRef,
  containerRef,
  cameraRef,
  rendererRef,
  controlsRef,
}: UseViewportGizmoOptions) {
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
    const camera = cameraRef.current
    const renderer = rendererRef.current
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

    if (controlsRef.current) {
      gizmo.attachControls(controlsRef.current)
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
  }, [viewportGizmoRef, containerRef, cameraRef, rendererRef, controlsRef, hasDarkClass])
}
