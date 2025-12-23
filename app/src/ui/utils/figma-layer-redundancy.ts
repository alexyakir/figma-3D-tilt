import type { FigmaLayer, SerializedColor } from "../../shared/types/figma-layer"

const figmaBoundsEqualityToleranceInPixels = 0.01
const figmaColorChannelEqualityTolerance = 0.0001

type RedundancyScenario =
  | "frame_wraps_frame"
  | "auto_layout_wraps_frame"
  | "auto_layout_wraps_auto_layout"
  | "group_wraps_group"

type RedundancyRuleId =
  | "frame_child_redundant_same_solid_fill"
  | "frame_parent_redundant_parent_has_no_fill"
  | "frame_child_redundant_child_has_no_fill"
  | "auto_layout_parent_redundant_no_layout_behavior"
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
          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_child_redundant_same_solid_fill",
            redundantFigmaLayerId: childFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
          break
        }

        if (parentHasNoFill && childHasUnambiguousFill) {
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
          redundantFigmaLayerFindings.push({
            redundancyScenario,
            redundancyRuleId: "frame_child_redundant_child_has_no_fill",
            redundantFigmaLayerId: childFigmaLayer.id,
            parentFigmaLayerId: parentFigmaLayer.id,
            childFigmaLayerId: childFigmaLayer.id,
          })
        }

        break
      }
      case "group_wraps_group": {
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
        const parentAddsMeaningfulLayoutBehavior =
          doesAutoLayoutParentFigmaLayerAddMeaningfulLayoutBehavior(parentFigmaLayer, childFigmaLayer)

        if (!parentAddsMeaningfulLayoutBehavior) {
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

function getRedundancyScenarioForFigmaLayerPair(
  parentFigmaLayer: FigmaLayer,
  childFigmaLayer: FigmaLayer
): RedundancyScenario | null {
  const parentIsFigmaFrame = parentFigmaLayer.type === "FRAME"
  const childIsFigmaFrame = childFigmaLayer.type === "FRAME"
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
  if (parentFigmaLayer.clipsContent) {
    return false
  }

  if (parentFigmaLayer.isMask || childFigmaLayer.isMask) {
    return false
  }

  return areFigmaBoundsEqualWithinTolerance(parentFigmaLayer.bounds, childFigmaLayer.bounds)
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
