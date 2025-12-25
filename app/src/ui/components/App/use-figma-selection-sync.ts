import { useCallback, useRef, useState } from "react"
import { SLAB_SPACING_SLIDER, sliderToScale } from "@/ui/utils/slab-spacing"
import { identifyRedundantFigmaLayers } from "@/ui/utils/figma-layer-redundancy"
import type { FigmaLayer } from "@/shared/types/figma-layer"
import type { PluginRequest } from "@/shared/messages"

interface UseFigmaSelectionSyncProps {
  isRendering3D: boolean
  figmaLayers: FigmaLayer[]
  onAnimateSlabSpacingTo: (to: number, durationMs: number) => void
  onStopAutoRotate: () => void
  postToPlugin: (message: PluginRequest) => void
}

export function useFigmaSelectionSync({
  isRendering3D,
  figmaLayers,
  onAnimateSlabSpacingTo,
  onStopAutoRotate,
  postToPlugin
}: UseFigmaSelectionSyncProps) {
  const [focusedFigmaLayerIds, setFocusedFigmaLayerIds] = useState<string[]>([])
  const focusedFigmaLayerIdsRef = useRef<string[]>([])
  const pendingFigmaMultiSelectRef = useRef<{ figmaLayerIds: Set<string>; count: number } | null>(null)

  // Shatter state
  const [shatteredFigmaLayerIds, setShatteredFigmaLayerIds] = useState<Set<string>>(() => new Set())
  const [shatterTrigger, setShatterTrigger] = useState<{ figmaLayerId: string; nonce: number } | null>(null)
  const shatterNonceRef = useRef(0)

  // Keep ref in sync
  focusedFigmaLayerIdsRef.current = focusedFigmaLayerIds

  /**
   * Shared focus behavior for both slab clicks and in-structure Figma selection.
   * Ensures consistent UX regardless of input source.
   */
  const applyFocusBehavior = useCallback(
    (figmaLayerId: string) => {
      onStopAutoRotate()
      setFocusedFigmaLayerIds([figmaLayerId])

      // Animate slider to max when focusing a layer
      const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
      onAnimateSlabSpacingTo(maxScale, 600)
    },
    [onAnimateSlabSpacingTo, onStopAutoRotate]
  )

  const handleFigmaLayerSelect = useCallback(
    (selection: { figmaLayerId: string | null; mode: "replace" | "toggle" }) => {
      if (!isRendering3D) return

      const { figmaLayerId, mode } = selection

      if (!figmaLayerId) {
        setFocusedFigmaLayerIds([])
        return
      }

      const currentFigmaLayerIds = focusedFigmaLayerIdsRef.current
      const alreadySelected = currentFigmaLayerIds.includes(figmaLayerId)

      const nextFigmaLayerIds =
        mode === "toggle"
          ? alreadySelected
            ? currentFigmaLayerIds.filter((id) => id !== figmaLayerId)
            : [...currentFigmaLayerIds, figmaLayerId]
          : [figmaLayerId]

      if (nextFigmaLayerIds.length === 0) {
        setFocusedFigmaLayerIds([])
        return
      }

      if (mode === "replace") {
        const focusedSingleFigmaLayerId =
          currentFigmaLayerIds.length === 1 ? currentFigmaLayerIds[0] : null
        if (figmaLayerId === focusedSingleFigmaLayerId) return
        applyFocusBehavior(figmaLayerId)

        // Sync selection to Figma canvas (slab clicks are user intent from plugin)
        postToPlugin({
          type: "select-layer",
          payload: { figmaLayerId },
        })
        return
      }

      onStopAutoRotate()
      setFocusedFigmaLayerIds(nextFigmaLayerIds)

      if (nextFigmaLayerIds.length > 1) {
        const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
        onAnimateSlabSpacingTo(maxScale, 600)
      }

      pendingFigmaMultiSelectRef.current = {
        figmaLayerIds: new Set(nextFigmaLayerIds),
        count: nextFigmaLayerIds.length,
      }

      postToPlugin({
        type: "select-layers",
        payload: { figmaLayerIds: nextFigmaLayerIds },
      })
    },
    [applyFocusBehavior, isRendering3D, onAnimateSlabSpacingTo, onStopAutoRotate, postToPlugin]
  )

  const handleSelectRedundantLayers = useCallback(() => {
    if (!isRendering3D || figmaLayers.length === 0) {
      return
    }

    onStopAutoRotate()

    const findings = identifyRedundantFigmaLayers(figmaLayers)
    const redundantFigmaLayerIds = Array.from(
      new Set(findings.map((finding) => finding.redundantFigmaLayerId))
    )

    if (redundantFigmaLayerIds.length === 0) {
      setFocusedFigmaLayerIds([])
      pendingFigmaMultiSelectRef.current = null
      return
    }

    setFocusedFigmaLayerIds(redundantFigmaLayerIds)

    const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
    onAnimateSlabSpacingTo(maxScale, 600)

    pendingFigmaMultiSelectRef.current = {
      figmaLayerIds: new Set(redundantFigmaLayerIds),
      count: redundantFigmaLayerIds.length,
    }

    postToPlugin({
      type: "select-layers",
      payload: { figmaLayerIds: redundantFigmaLayerIds },
    })
  }, [figmaLayers, isRendering3D, onAnimateSlabSpacingTo, onStopAutoRotate, postToPlugin])

  const handleShatter = useCallback((figmaLayerId: string) => {
    shatterNonceRef.current += 1
    setShatterTrigger({ figmaLayerId, nonce: shatterNonceRef.current })
    setFocusedFigmaLayerIds([])
  }, [])

  const handleShatterComplete = useCallback((figmaLayerId: string) => {
    setShatteredFigmaLayerIds((prev) => {
      const next = new Set(prev)
      next.add(figmaLayerId)
      return next
    })
    setShatterTrigger(null)
  }, [])

  const resetSelection = useCallback(() => {
    setFocusedFigmaLayerIds([])
    setShatteredFigmaLayerIds(new Set())
    setShatterTrigger(null)
    pendingFigmaMultiSelectRef.current = null
  }, [])

  return {
    focusedFigmaLayerIds,
    setFocusedFigmaLayerIds,
    handleFigmaLayerSelect,
    handleSelectRedundantLayers,
    applyFocusBehavior,
    pendingFigmaMultiSelectRef, // Exposed for App to check against message events
    // Shatter state
    shatteredFigmaLayerIds,
    shatterTrigger,
    handleShatter,
    handleShatterComplete,
    resetSelection
  }
}
