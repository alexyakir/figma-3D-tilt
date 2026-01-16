import { useCallback, useMemo, useRef, useState } from "react"

import type { PluginRequest } from "@/shared/messages"
import type { FigmaLayer } from "@/shared/types/figma-layer"
import { identifyRedundantFigmaLayers } from "@/ui/utils/figma-layer-redundancy"
import { SLAB_SPACING_SLIDER, sliderToScale } from "@/ui/utils/slab-spacing"
import { toast } from "sonner"

interface UseFigmaSelectionSyncProps {
  isRendering3D: boolean
  figmaLayers: FigmaLayer[]
  onAnimateSlabSpacingTo: (to: number, durationMs: number) => void
  onStopAutoRotate: () => void
  postToPlugin: (message: PluginRequest) => void
  hintsEnabled: boolean
  onDisableHints: () => void
}

interface PendingShatterLayer {
  figmaLayerId: string
  intent: "ungroup" | "remove"
}

interface PendingShatterBatch {
  layers: PendingShatterLayer[]
  completedAnimationCount: number
  completedResultCount: number
  successCount: number
}

export function useFigmaSelectionSync({
  isRendering3D,
  figmaLayers,
  onAnimateSlabSpacingTo,
  onStopAutoRotate,
  postToPlugin,
  hintsEnabled,
  onDisableHints,
}: UseFigmaSelectionSyncProps) {
  const [focusedSlabIds, setFocusedSlabIds] = useState<string[]>([])
  const focusedSlabIdsRef = useRef<string[]>([])
  const pendingFigmaMultiSelectRef = useRef<{ figmaLayerIds: Set<string>; count: number } | null>(null)

  // Shatter state - now supports batch shattering
  const [shatterTrigger, setShatterTrigger] = useState<{ figmaLayerIds: string[]; nonce: number } | null>(null)
  const [isShatterPending, setIsShatterPending] = useState(false)
  const shatterNonceRef = useRef(0)
  const pendingShatterBatchRef = useRef<PendingShatterBatch | null>(null)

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

      // Show multi-select hint on single slab focus
      if (hintsEnabled) {
        toast.info("Shift + click to select multiple slabs", {
          id: "multi-select-hint",
          action: {
            label: "Don't show again",
            onClick: () => {
              onDisableHints()
              toast.dismiss("multi-select-hint")
            },
          },
        })
      }

      // Animate slider to max when focusing a layer
      const maxScale = sliderToScale(SLAB_SPACING_SLIDER.max)
      onAnimateSlabSpacingTo(maxScale, 600)
    },
    [hintsEnabled, onAnimateSlabSpacingTo, onDisableHints, onStopAutoRotate]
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

  /**
   * Shatter one or more slabs. For multi-shatter:
   * - Animations run with staggered timing (visual "machine gun" effect)
   * - Figma mutations happen after ALL animations complete
   * - Single scene recompute at the end
   */
  const handleShatter = useCallback((figmaLayerIds: string[]) => {
    if (isShatterPending || figmaLayerIds.length === 0) return

    // Validate: Check if any layers are instances or inside instances (cannot be modified)
    const instanceLockedLayers = figmaLayerIds.filter(id => {
      const layer = figmaLayers.find(l => l.id === id)
      if (!layer) return false
      // Reject if the layer IS an instance or is INSIDE an instance
      return layer.type === "INSTANCE" || layer.isInsideInstance === true
    })

    if (instanceLockedLayers.length > 0) {
      // Show toast explaining why shatter is rejected
      const layerCount = instanceLockedLayers.length
      const layerText = layerCount === 1 ? "layer is" : "layers are"
      toast.error(
        `Cannot shatter: ${layerCount} ${layerText} locked by Figma instance. Instances and their contents cannot be modified.`,
        { duration: 4000 }
      )
      // TODO: Trigger camera shake animation for rejection feedback
      return
    }

    // Compute intent for each layer: "ungroup" if redundant, "remove" otherwise
    const redundantIds = new Set(
      identifyRedundantFigmaLayers(figmaLayers).map((f) => f.redundantFigmaLayerId)
    )

    // Sort by depth descending (deepest first) to avoid parent-child ordering issues
    // when shattering nested structures
    const layersWithDepth = figmaLayerIds
      .map(id => {
        const layer = figmaLayers.find(l => l.id === id)
        return layer ? { id, depth: layer.depth } : null
      })
      .filter((l): l is { id: string; depth: number } => l !== null)
      .sort((a, b) => b.depth - a.depth)

    const pendingLayers: PendingShatterLayer[] = layersWithDepth.map(({ id }) => ({
      figmaLayerId: id,
      intent: redundantIds.has(id) ? "ungroup" : "remove",
    }))

    if (pendingLayers.length === 0) return

    // Store batch tracking state
    pendingShatterBatchRef.current = {
      layers: pendingLayers,
      completedAnimationCount: 0,
      completedResultCount: 0,
      successCount: 0,
    }

    setIsShatterPending(true)
    setFocusedSlabIds([])

    // Fire trigger with ordered layer IDs for animations
    shatterNonceRef.current += 1
    setShatterTrigger({
      figmaLayerIds: pendingLayers.map(l => l.figmaLayerId),
      nonce: shatterNonceRef.current,
    })
  }, [figmaLayers, isShatterPending])

  /**
   * Called when each slab animation completes.
   * When ALL animations complete, sends shatter messages to plugin.
   */
  const handleShatterComplete = useCallback((figmaLayerId: string) => {
    const batch = pendingShatterBatchRef.current
    if (!batch) return

    // Verify this layer is in our pending batch
    const isInBatch = batch.layers.some(l => l.figmaLayerId === figmaLayerId)
    if (!isInBatch) return

    batch.completedAnimationCount += 1

    // When all animations complete, send messages to plugin
    if (batch.completedAnimationCount >= batch.layers.length) {
      // Send all shatter-layer messages sequentially
      for (const layer of batch.layers) {
        postToPlugin({
          type: "shatter-layer",
          payload: {
            figmaLayerId: layer.figmaLayerId,
            intent: layer.intent,
          },
        })
      }

      setShatterTrigger(null)
    }
  }, [postToPlugin])

  /**
   * Called when plugin sends shatter-result notification for each layer.
   * Tracks results and triggers single recompute when all results received.
   */
  const handleShatterResult = useCallback((
    status: "success" | "rejected",
    _figmaLayerId: string,
    _reason?: string
  ): boolean => {
    const batch = pendingShatterBatchRef.current
    if (!batch) {
      // No batch - reset state
      setIsShatterPending(false)
      return false
    }

    batch.completedResultCount += 1
    if (status === "success") {
      batch.successCount += 1
    }

    // Check if all results received
    if (batch.completedResultCount >= batch.layers.length) {
      const hadSuccesses = batch.successCount > 0

      // Reset state
      pendingShatterBatchRef.current = null
      setIsShatterPending(false)

      // Return true if we had any successes (caller should trigger recompute)
      return hadSuccesses
    }

    return false
  }, [])


  /**
   * Reset selection state. Called when layer tree is replaced.
   */
  const resetSelection = useCallback(() => {
    setFocusedSlabIds([])
    setShatterTrigger(null)
    setIsShatterPending(false)
    setRedundantTraversalIndex(null)
    pendingFigmaMultiSelectRef.current = null
    pendingShatterBatchRef.current = null
  }, [])

  return {
    focusedSlabIds,
    setFocusedSlabIds,
    handleFigmaLayerSelect,
    handleSelectRedundantLayers,
    applyFocusBehavior,
    pendingFigmaMultiSelectRef, // Exposed for App to check against message events
    // Shatter state
    shatterTrigger,
    isShatterPending,
    handleShatter,
    handleShatterComplete,
    handleShatterResult,
    resetSelection,
    redundantLayerCount,
    handlePrevRedundantLayer,
    handleNextRedundantLayer
  }
}
