import { useCallback, useRef, useState, useMemo } from "react"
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
  const [focusedSlabIds, setFocusedSlabIds] = useState<string[]>([])
  const focusedSlabIdsRef = useRef<string[]>([])
  const pendingFigmaMultiSelectRef = useRef<{ figmaLayerIds: Set<string>; count: number } | null>(null)

  // Shatter state
  const [shatteredFigmaLayerIds, setShatteredFigmaLayerIds] = useState<Set<string>>(() => new Set())
  const [shatterTrigger, setShatterTrigger] = useState<{ figmaLayerId: string; nonce: number } | null>(null)
  const shatterNonceRef = useRef(0)

  // Keep ref in sync
  focusedSlabIdsRef.current = focusedSlabIds

  /**
   * Shared focus behavior for both slab clicks and in-structure Figma selection.
   * Ensures consistent UX regardless of input source.
   */
  const applyFocusBehavior = useCallback(
    (figmaLayerId: string) => {
      onStopAutoRotate()
      setFocusedSlabIds([figmaLayerId])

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
        setFocusedSlabIds([])
        return
      }

      const currentFigmaLayerIds = focusedSlabIdsRef.current
      const alreadySelected = currentFigmaLayerIds.includes(figmaLayerId)

      const nextFigmaLayerIds =
        mode === "toggle"
          ? alreadySelected
            ? currentFigmaLayerIds.filter((id) => id !== figmaLayerId)
            : [...currentFigmaLayerIds, figmaLayerId]
          : [figmaLayerId]

      if (nextFigmaLayerIds.length === 0) {
        setFocusedSlabIds([])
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
      setFocusedSlabIds(nextFigmaLayerIds)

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

  // Optimize: Memoize redundant IDs to avoid recalculation on render and on click
  const redundantFigmaLayerIds = useMemo(() => {
    if (!isRendering3D || figmaLayers.length === 0) return new Set<string>()
    const findings = identifyRedundantFigmaLayers(figmaLayers)
    return new Set(findings.map((finding) => finding.redundantFigmaLayerId))
  }, [figmaLayers, isRendering3D])

  // Stable array for traversal indexing
  const redundantLayerIdsArray = useMemo(
    () => Array.from(redundantFigmaLayerIds),
    [redundantFigmaLayerIds]
  )

  const redundantLayerCount = redundantFigmaLayerIds.size

  // Traversal index: null = not traversing, number = current position in redundantLayerIdsArray
  const [redundantTraversalIndex, setRedundantTraversalIndex] = useState<number | null>(null)

  const handleSelectRedundantLayers = useCallback(() => {
    if (!isRendering3D || figmaLayers.length === 0) {
      return
    }

    onStopAutoRotate()
    setRedundantTraversalIndex(null) // Reset traversal when selecting all

    const idsToSelect = redundantLayerIdsArray

    if (idsToSelect.length === 0) {
      setFocusedSlabIds([])
      pendingFigmaMultiSelectRef.current = null
      return
    }

    setFocusedSlabIds(idsToSelect)

    const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
    onAnimateSlabSpacingTo(maxScale, 600)

    pendingFigmaMultiSelectRef.current = {
      figmaLayerIds: new Set(idsToSelect),
      count: idsToSelect.length,
    }

    postToPlugin({
      type: "select-layers",
      payload: { figmaLayerIds: idsToSelect },
    })
  }, [figmaLayers.length, isRendering3D, onAnimateSlabSpacingTo, onStopAutoRotate, postToPlugin, redundantLayerIdsArray])

  const handlePrevRedundantLayer = useCallback(() => {
    if (!isRendering3D || redundantLayerIdsArray.length === 0) return

    const nextIndex = redundantTraversalIndex === null || redundantTraversalIndex === 0
      ? redundantLayerIdsArray.length - 1  // Wrap to last
      : redundantTraversalIndex - 1

    setRedundantTraversalIndex(nextIndex)
    const figmaLayerId = redundantLayerIdsArray[nextIndex]
    applyFocusBehavior(figmaLayerId)

    postToPlugin({
      type: "select-layer",
      payload: { figmaLayerId },
    })
  }, [applyFocusBehavior, isRendering3D, postToPlugin, redundantLayerIdsArray, redundantTraversalIndex])

  const handleNextRedundantLayer = useCallback(() => {
    if (!isRendering3D || redundantLayerIdsArray.length === 0) return

    const nextIndex = redundantTraversalIndex === null
      ? 0  // Start at first
      : (redundantTraversalIndex + 1) % redundantLayerIdsArray.length  // Wrap to first

    setRedundantTraversalIndex(nextIndex)
    const figmaLayerId = redundantLayerIdsArray[nextIndex]
    applyFocusBehavior(figmaLayerId)

    postToPlugin({
      type: "select-layer",
      payload: { figmaLayerId },
    })
  }, [applyFocusBehavior, isRendering3D, postToPlugin, redundantLayerIdsArray, redundantTraversalIndex])

  const handleShatter = useCallback((figmaLayerId: string) => {
    shatterNonceRef.current += 1
    setShatterTrigger({ figmaLayerId, nonce: shatterNonceRef.current })
    setFocusedSlabIds([])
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
    setFocusedSlabIds([])
    setShatteredFigmaLayerIds(new Set())
    setShatterTrigger(null)
    setRedundantTraversalIndex(null)
    pendingFigmaMultiSelectRef.current = null
  }, [])

  return {
    focusedSlabIds,
    setFocusedSlabIds,
    handleFigmaLayerSelect,
    handleSelectRedundantLayers,
    applyFocusBehavior,
    pendingFigmaMultiSelectRef, // Exposed for App to check against message events
    // Shatter state
    shatteredFigmaLayerIds,
    shatterTrigger,
    handleShatter,
    handleShatterComplete,
    resetSelection,
    redundantLayerCount,
    handlePrevRedundantLayer,
    handleNextRedundantLayer
  }
}
