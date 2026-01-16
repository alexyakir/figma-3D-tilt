import type { FigmaLayer, SerializedColor } from "../../shared/types/figma-layer"

const figmaBoundsEqualityToleranceInPixels = 0.01
const figmaColorChannelEqualityTolerance = 0.0001

type RedundancyScenario =
  | "frame_wraps_frame"
  | "auto_layout_wraps_frame"
  | "auto_layout_wraps_auto_layout"
  | "group_wraps_group"

type RedundancyRuleId =
  | "frame_parent_redundant_same_appearance_signature"
  | "frame_parent_redundant_parent_has_no_fill"
  | "frame_child_redundant_child_has_no_fill"
  | "frame_parent_redundant_both_no_fill"
  | "auto_layout_parent_redundant_no_layout_behavior"
  | "auto_layout_child_redundant_absolute_flush_empty"
  | "group_parent_redundant_wraps_group"

export type RedundantFigmaLayerFinding = {
  redundancyScenario: RedundancyScenario
  redundancyRuleId: RedundancyRuleId
  redundantFigmaLayerId: string
  parentFigmaLayerId: string
  childFigmaLayerId: string
}

export function identifyRedundantFigmaLayers(figmaLayers: FigmaLayer[]): RedundantFigmaLayerFinding[] {
  const figmaLayerById = new Map<string, FigmaLayer>()
  for (const figmaLayer of figmaLayers) {
    figmaLayerById.set(figmaLayer.id, figmaLayer)
  }

  const redundantFigmaLayerFindings: RedundantFigmaLayerFinding[] = []

  for (const parentFigmaLayer of figmaLayers) {
    if (parentFigmaLayer.childIds.length !== 1) {
      continue
    }

    const childFigmaLayerId = parentFigmaLayer.childIds[0]
    const childFigmaLayer = figmaLayerById.get(childFigmaLayerId)
    if (!childFigmaLayer) {
      continue
    }

    if (childFigmaLayer.parentId !== parentFigmaLayer.id) {
      continue
    }

    if (!isFigmaLayerPairEligibleForRedundancyBaseline(parentFigmaLayer, childFigmaLayer)) {
      continue
    }

    const redundancyScenario = getRedundancyScenarioForFigmaLayerPair(parentFigmaLayer, childFigmaLayer)
    if (!redundancyScenario) {
      continue
    }

    switch (redundancyScenario) {
      case "frame_wraps_frame": {
        const parentFillKind = parentFigmaLayer.figmaFillKind
        const childFillKind = childFigmaLayer.figmaFillKind
        const parentHasUnambiguousFill = parentFillKind === "solid" || parentFillKind === "image"
        const childHasUnambiguousFill = childFillKind === "solid" || childFillKind === "image"
        const parentHasNoFill = parentFillKind === "none"
        const childHasNoFill = childFillKind === "none"
        const parentSolidFillColor = parentFigmaLayer.figmaSolidFillColor
        const childSolidFillColor = childFigmaLayer.figmaSolidFillColor

        const hasSameSingleSolidFill =
          parentFillKind === "solid" &&
          childFillKind === "solid" &&
          parentSolidFillColor !== null &&
          childSolidFillColor !== null &&
          areFigmaSolidFillColorsEqual(parentSolidFillColor, childSolidFillColor)

        if (hasSameSingleSolidFill) {
          // SAMENESS POLICY:
          // When parent has exactly one child and both are visually identical,
          // the safest layer to remove is typically the wrapper (parent).

          // Appearance safety: parent removal is safe if parent and child are equivalent for non-fill appearance.
          // (Fill equivalence is already established by hasSameSingleSolidFill.)
          if (!areFigmaLayersEquivalentForNonFillAppearance(parentFigmaLayer, childFigmaLayer)) {
            break
          }

          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_parent_redundant_same_appearance_signature",
            redundantFigmaLayerId: parentFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
          break
        }

        if (parentHasNoFill && childHasUnambiguousFill) {
          // Parent is only redundant if removing it doesn't change *non-fill* appearance.
          if (!isFigmaLayerRemovalVisuallySafeForNonFillAppearance(parentFigmaLayer, childFigmaLayer)) {
            break
          }

          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_parent_redundant_parent_has_no_fill",
            redundantFigmaLayerId: parentFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
          break
        }

        if (parentHasUnambiguousFill && childHasNoFill) {
          // Child is only redundant if removing it doesn't change *non-fill* appearance.
          if (!isFigmaLayerRemovalVisuallySafeForNonFillAppearance(childFigmaLayer, parentFigmaLayer)) {
            break
          }

          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_child_redundant_child_has_no_fill",
            redundantFigmaLayerId: childFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
          break
        }

        // Special-case: wrapper-only frame that clips content but wraps an empty frame.
        // In this case, clip-content cannot have any effect because there is nothing to clip.
        // When both have no fill, the parent wrapper is redundant.
        if (parentHasNoFill && childHasNoFill) {
          // Parent is only redundant if removing it doesn't change *non-fill* appearance.
          if (!isFigmaLayerRemovalVisuallySafeForNonFillAppearance(parentFigmaLayer, childFigmaLayer)) {
            break
          }

          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_parent_redundant_both_no_fill",
            redundantFigmaLayerId: parentFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
        }

        break
      }
      case "group_wraps_group": {
        // Parent group is only redundant if removing it doesn't change *non-fill* appearance.
        if (!isFigmaLayerRemovalVisuallySafeForNonFillAppearance(parentFigmaLayer, childFigmaLayer)) {
          break
        }

        redundantFigmaLayerFindings.push({
          redundancyScenario,
          redundancyRuleId: "group_parent_redundant_wraps_group",
          redundantFigmaLayerId: parentFigmaLayer.id,
          parentFigmaLayerId: parentFigmaLayer.id,
          childFigmaLayerId: childFigmaLayer.id,
        })
        break
      }
      case "auto_layout_wraps_frame":
      case "auto_layout_wraps_auto_layout": {
        const childIsAbsolute = childFigmaLayer.layoutPositioning === "ABSOLUTE"
        const childHasNoChildren = childFigmaLayer.childIds.length === 0

        // Special case: Absolute flush child with no children is redundant.
        // When an absolute-positioned child is flush with its auto-layout parent,
        // is the only child, has no children of its own, and has the same fill,
        // it's just a "ghost wrapper" that adds no visual or structural value.
        // The auto-layout parent is kept because it has richer layout semantics.
        if (childIsAbsolute && childHasNoChildren) {
          const parentFillKind = parentFigmaLayer.figmaFillKind
          const childFillKind = childFigmaLayer.figmaFillKind
          const parentHasNoFill = parentFillKind === "none"
          const childHasNoFill = childFillKind === "none"

          // Same fill = both no fill, or both same solid color
          const bothHaveNoFill = parentHasNoFill && childHasNoFill
          const hasSameSolidFill =
            parentFillKind === "solid" &&
            childFillKind === "solid" &&
            parentFigmaLayer.figmaSolidFillColor !== null &&
            childFigmaLayer.figmaSolidFillColor !== null &&
            areFigmaSolidFillColorsEqual(
              parentFigmaLayer.figmaSolidFillColor,
              childFigmaLayer.figmaSolidFillColor
            )

          if (bothHaveNoFill || hasSameSolidFill) {
            // Child is only redundant if non-fill appearance is also equivalent
            if (isFigmaLayerRemovalVisuallySafeForNonFillAppearance(childFigmaLayer, parentFigmaLayer)) {
              redundantFigmaLayerFindings.push({
                redundancyScenario,
                redundancyRuleId: "auto_layout_child_redundant_absolute_flush_empty",
                redundantFigmaLayerId: childFigmaLayer.id,
                parentFigmaLayerId: parentFigmaLayer.id,
                childFigmaLayerId: childFigmaLayer.id,
              })
              break
            }
          }
        }

        const parentAddsMeaningfulLayoutBehavior =
          doesAutoLayoutParentFigmaLayerAddMeaningfulLayoutBehavior(parentFigmaLayer, childFigmaLayer)

        if (!parentAddsMeaningfulLayoutBehavior) {
          // Auto-layout parent is only redundant if it adds no visual appearance.
          if (parentFigmaLayer.figmaFillKind !== "none") {
            break
          }
          if (!isFigmaLayerRemovalVisuallySafeForNonFillAppearance(parentFigmaLayer, childFigmaLayer)) {
            break
          }

          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "auto_layout_parent_redundant_no_layout_behavior",
            redundantFigmaLayerId: parentFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
        }

        break
      }
      default:
        break
    }
  }

  return redundantFigmaLayerFindings
}

/**
 * Answers: Is it safe to remove 'candidate' without changing *non-fill* appearance?
 *
 * Key nuance:
 * - Most effects are only visually meaningful when the layer paints (fill or stroke)
 * - Except "glass" (background blur), which is meaningful even without paint.
 * - Opacity / blend mode are only meaningful when the layer paints OR has glass.
 *
 * We also treat stroke as paint (even if fill is none).
 */
function isFigmaLayerRemovalVisuallySafeForNonFillAppearance(candidate: FigmaLayer, contextLayer: FigmaLayer): boolean {
  const candidateHasNonFill = doesFigmaLayerHaveAnyNonFillVisualAppearance(candidate)
  if (!candidateHasNonFill) {
    return true
  }

  // If candidate has non-fill appearance, we only consider it safe to remove when
  // that non-fill appearance is identical on the context layer (sameness).
  const equivalent = areFigmaLayersEquivalentForNonFillAppearance(candidate, contextLayer)

  return equivalent
}

function doesFigmaLayerHaveAnyNonFillVisualAppearance(candidate: FigmaLayer): boolean {
  const strokeWeight = candidate.figmaStrokeWeight ?? 0
  const hasVisibleStroke = candidate.figmaStrokeKind !== "none" && strokeWeight > 0

  const hasVisibleFill = candidate.figmaFillKind !== "none"
  const hasPaint = hasVisibleFill || hasVisibleStroke

  // Effects:
  // - Glass always matters
  // - Other effects only matter when there is paint
  const hasMeaningfulEffects = candidate.figmaHasGlassEffect || (hasPaint && candidate.figmaHasOtherEffects)

  // Opacity & blend mode only matter when paint exists (or glass exists).
  const figmaOpacity = typeof candidate.figmaOpacity === "number" ? candidate.figmaOpacity : 1
  const figmaBlendMode = candidate.figmaBlendMode
  const hasMeaningfulBlend =
    (hasPaint || candidate.figmaHasGlassEffect) &&
    (figmaOpacity !== 1 || (figmaBlendMode !== null && figmaBlendMode !== "NORMAL"))

  // Stroke itself is a non-fill appearance property.
  if (hasVisibleStroke) {
    return true
  }

  return hasMeaningfulEffects || hasMeaningfulBlend
}

function areFigmaLayersEquivalentForNonFillAppearance(a: FigmaLayer, b: FigmaLayer): boolean {
  // Stroke equivalence (only the subset we serialize):
  if (a.figmaStrokeKind !== b.figmaStrokeKind) return false
  if ((a.figmaStrokeWeight ?? 0) !== (b.figmaStrokeWeight ?? 0)) return false
  if (a.figmaStrokeKind === "solid") {
    if (!a.figmaSolidStrokeColor || !b.figmaSolidStrokeColor) return false
    if (!areFigmaSolidFillColorsEqual(a.figmaSolidStrokeColor, b.figmaSolidStrokeColor)) return false
  }

  // Glass/background blur equivalence:
  if (a.figmaHasGlassEffect !== b.figmaHasGlassEffect) return false
  if (a.figmaHasGlassEffect) {
    // If either is unknown/null, be conservative.
    if (a.figmaGlassEffectBackgroundBlurRadius === null || b.figmaGlassEffectBackgroundBlurRadius === null) {
      return false
    }
    if (a.figmaGlassEffectBackgroundBlurRadius !== b.figmaGlassEffectBackgroundBlurRadius) return false
  }

  const aHasPaint = a.figmaFillKind !== "none" || (a.figmaStrokeKind !== "none" && (a.figmaStrokeWeight ?? 0) > 0)
  const bHasPaint = b.figmaFillKind !== "none" || (b.figmaStrokeKind !== "none" && (b.figmaStrokeWeight ?? 0) > 0)

  // Effects equivalence:
  // - If either side has any effects that could be visually meaningful, require strict signature equality.
  // - We treat background blur (glass) as meaningful even without paint.
  // - We treat other effects as meaningful only when paint exists (matches our earlier nuance).
  const aHasMeaningfulEffects = a.figmaHasGlassEffect || (aHasPaint && a.figmaHasOtherEffects)
  const bHasMeaningfulEffects = b.figmaHasGlassEffect || (bHasPaint && b.figmaHasOtherEffects)
  if (aHasMeaningfulEffects || bHasMeaningfulEffects) {
    if (a.figmaEffectsSignature === null || b.figmaEffectsSignature === null) {
      return false
    }
    if (a.figmaEffectsSignature !== b.figmaEffectsSignature) {
      return false
    }
  }

  // Opacity/blend equivalence: only matters if paint exists OR glass exists on either.
  const meaningfulBlendContext = aHasPaint || bHasPaint || a.figmaHasGlassEffect || b.figmaHasGlassEffect
  if (meaningfulBlendContext) {
    const aOpacity = typeof a.figmaOpacity === "number" ? a.figmaOpacity : 1
    const bOpacity = typeof b.figmaOpacity === "number" ? b.figmaOpacity : 1
    if (aOpacity !== bOpacity) return false
    if ((a.figmaBlendMode ?? "NORMAL") !== (b.figmaBlendMode ?? "NORMAL")) return false
  }

  return true
}

function getRedundancyScenarioForFigmaLayerPair(
  parentFigmaLayer: FigmaLayer,
  childFigmaLayer: FigmaLayer
): RedundancyScenario | null {
  // Treat INSTANCE and COMPONENT as FRAME for redundancy detection purposes
  // (they have the same visual/layout properties as frames)
  const parentIsFigmaFrame =
    parentFigmaLayer.type === "FRAME" ||
    parentFigmaLayer.type === "INSTANCE" ||
    parentFigmaLayer.type === "COMPONENT"
  const childIsFigmaFrame =
    childFigmaLayer.type === "FRAME" ||
    childFigmaLayer.type === "INSTANCE" ||
    childFigmaLayer.type === "COMPONENT"
  const parentIsFigmaGroup = parentFigmaLayer.type === "GROUP"
  const childIsFigmaGroup = childFigmaLayer.type === "GROUP"

  if (parentIsFigmaGroup && childIsFigmaGroup) {
    return "group_wraps_group"
  }

  if (!parentIsFigmaFrame || !childIsFigmaFrame) {
    return null
  }

  const parentIsFigmaAutoLayoutFrame = parentFigmaLayer.layoutMode !== null
  const childIsFigmaAutoLayoutFrame = childFigmaLayer.layoutMode !== null

  if (parentIsFigmaAutoLayoutFrame && childIsFigmaAutoLayoutFrame) {
    return "auto_layout_wraps_auto_layout"
  }

  if (parentIsFigmaAutoLayoutFrame && !childIsFigmaAutoLayoutFrame) {
    return "auto_layout_wraps_frame"
  }

  if (!parentIsFigmaAutoLayoutFrame && !childIsFigmaAutoLayoutFrame) {
    return "frame_wraps_frame"
  }

  return null
}

function isFigmaLayerPairEligibleForRedundancyBaseline(
  parentFigmaLayer: FigmaLayer,
  childFigmaLayer: FigmaLayer
): boolean {
  // Bounds equivalence is fundamental—check FIRST so we can use it for other decisions.
  // This is the defining property of "matryoshka nesting" (flush ancestor chains).
  const areBoundsFlush = areFigmaBoundsEqualWithinTolerance(
    parentFigmaLayer.bounds,
    childFigmaLayer.bounds
  )

  if (!areBoundsFlush) {
    return false
  }

  // Clip-content is only meaningful when content CAN protrude beyond parent bounds.
  // When child is flush with parent:
  //   - If child also clips → both clip at same boundary → parent clip is redundant
  //   - If child doesn't clip → grandchildren could overflow child's bounds,
  //     but since parent.bounds == child.bounds, parent's clip is at the same edge
  //
  // The ONLY case where removing a clipping parent changes visibility:
  //   - Parent clips, child doesn't clip, AND grandchildren overflow BEYOND child bounds
  //   - But we've established areBoundsFlush=true, so parent.bounds == child.bounds
  //   - Parent's clip edge == child's edge → grandchildren overflow equally against both
  //
  // Conclusion: if bounds are flush, parent's clipsContent is provably a no-op.
  // No additional bailout needed for clipsContent when bounds are flush.

  if (parentFigmaLayer.isMask || childFigmaLayer.isMask) {
    return false
  }

  return true // areBoundsFlush already confirmed above
}

function doesAutoLayoutParentFigmaLayerAddMeaningfulLayoutBehavior(
  parentFigmaLayer: FigmaLayer,
  childFigmaLayer: FigmaLayer
): boolean {
  const autoLayoutPaddingTop = parentFigmaLayer.autoLayoutPaddingTop ?? 0
  const autoLayoutPaddingRight = parentFigmaLayer.autoLayoutPaddingRight ?? 0
  const autoLayoutPaddingBottom = parentFigmaLayer.autoLayoutPaddingBottom ?? 0
  const autoLayoutPaddingLeft = parentFigmaLayer.autoLayoutPaddingLeft ?? 0
  const autoLayoutItemSpacing = parentFigmaLayer.autoLayoutItemSpacing ?? 0

  const autoLayoutHasPadding =
    autoLayoutPaddingTop !== 0 ||
    autoLayoutPaddingRight !== 0 ||
    autoLayoutPaddingBottom !== 0 ||
    autoLayoutPaddingLeft !== 0
  const autoLayoutHasSpacing = autoLayoutItemSpacing !== 0
  const autoLayoutHasWrap = parentFigmaLayer.layoutWrap === true

  const autoLayoutPrimaryAxisSizingMode = parentFigmaLayer.autoLayoutPrimaryAxisSizingMode ?? "AUTO"
  const autoLayoutCounterAxisSizingMode = parentFigmaLayer.autoLayoutCounterAxisSizingMode ?? "AUTO"
  const autoLayoutHasSizingBehavior =
    autoLayoutPrimaryAxisSizingMode !== "AUTO" || autoLayoutCounterAxisSizingMode !== "AUTO"

  const autoLayoutPrimaryAxisAlignItems = parentFigmaLayer.autoLayoutPrimaryAxisAlignItems ?? "MIN"
  const autoLayoutCounterAxisAlignItems = parentFigmaLayer.autoLayoutCounterAxisAlignItems ?? "MIN"
  const autoLayoutHasAlignmentBehavior =
    autoLayoutPrimaryAxisAlignItems !== "MIN" || autoLayoutCounterAxisAlignItems !== "MIN"

  const autoLayoutChildGrow = childFigmaLayer.autoLayoutChildGrow ?? 0
  const autoLayoutChildAlign = childFigmaLayer.autoLayoutChildAlign ?? "INHERIT"
  const autoLayoutChildUsesSizingBehavior = autoLayoutChildGrow > 0 || autoLayoutChildAlign !== "INHERIT"
  const autoLayoutChildIsAbsolute = childFigmaLayer.layoutPositioning === "ABSOLUTE"

  return (
    autoLayoutHasPadding ||
    autoLayoutHasSpacing ||
    autoLayoutHasWrap ||
    autoLayoutHasSizingBehavior ||
    autoLayoutHasAlignmentBehavior ||
    autoLayoutChildUsesSizingBehavior ||
    autoLayoutChildIsAbsolute
  )
}

function areFigmaBoundsEqualWithinTolerance(
  firstFigmaBounds: FigmaLayer["bounds"],
  secondFigmaBounds: FigmaLayer["bounds"]
): boolean {
  return (
    Math.abs(firstFigmaBounds.x - secondFigmaBounds.x) < figmaBoundsEqualityToleranceInPixels &&
    Math.abs(firstFigmaBounds.y - secondFigmaBounds.y) < figmaBoundsEqualityToleranceInPixels &&
    Math.abs(firstFigmaBounds.width - secondFigmaBounds.width) < figmaBoundsEqualityToleranceInPixels &&
    Math.abs(firstFigmaBounds.height - secondFigmaBounds.height) < figmaBoundsEqualityToleranceInPixels
  )
}

function areFigmaSolidFillColorsEqual(
  firstFigmaSolidFillColor: SerializedColor,
  secondFigmaSolidFillColor: SerializedColor
): boolean {
  return (
    Math.abs(firstFigmaSolidFillColor.r - secondFigmaSolidFillColor.r) < figmaColorChannelEqualityTolerance &&
    Math.abs(firstFigmaSolidFillColor.g - secondFigmaSolidFillColor.g) < figmaColorChannelEqualityTolerance &&
    Math.abs(firstFigmaSolidFillColor.b - secondFigmaSolidFillColor.b) < figmaColorChannelEqualityTolerance &&
    Math.abs(firstFigmaSolidFillColor.a - secondFigmaSolidFillColor.a) < figmaColorChannelEqualityTolerance
  )
}
