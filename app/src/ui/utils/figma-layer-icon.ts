import type { FigmaLayer, FigmaLayerIconInfo } from '@/shared/types/figma-layer'

// ─── Icon Imports ────────────────────────────────────────────────────────────
// Vite inlines these as base64 data URIs via vite-plugin-singlefile

// Node type icons
import iconFrame from '@/ui/assets/icons/figma-layer-icon-frame.png'
import iconComponent from '@/ui/assets/icons/figma-layer-icon-component.png'
import iconComponentSet from '@/ui/assets/icons/figma-layer-icon-component.set.png'
import iconVariant from '@/ui/assets/icons/figma-layer-icon-variant.png'
import iconInstance from '@/ui/assets/icons/figma-layer-icon-instance.png'
import iconGroup from '@/ui/assets/icons/figma-layer-icon-group.png'
import iconSection from '@/ui/assets/icons/figma-layer-icon-section.png'
import iconText from '@/ui/assets/icons/figma-layer-icon-text.png'
import iconRectangle from '@/ui/assets/icons/figma-layer-icon-rectangle.png'
import iconEllipse from '@/ui/assets/icons/figma-layer-icon-ellipse.png'
import iconLine from '@/ui/assets/icons/figma-layer-icon-line.png'
import iconArrow from '@/ui/assets/icons/figma-layer-icon-arrow.png'
import iconPolygon from '@/ui/assets/icons/figma-layer-icon-polygon.png'
import iconStar from '@/ui/assets/icons/figma-layer-icon-star.png'
import iconComplexvector from '@/ui/assets/icons/figma-layer-icon-complexvector.png'
import iconImage from '@/ui/assets/icons/figma-layer-icon-image.png'
import iconMask from '@/ui/assets/icons/figma-layer-icon-mask.png'
import iconOther from '@/ui/assets/icons/figma-layer-icon-other.png'

// Boolean operation icons
import iconBooleanUnion from '@/ui/assets/icons/figma-layer-icon-boolean.union.png'
import iconBooleanSubtract from '@/ui/assets/icons/figma-layer-icon-boolean.subtract.png'
import iconBooleanIntersect from '@/ui/assets/icons/figma-layer-icon-boolean.intersect.png'
import iconBooleanExclude from '@/ui/assets/icons/figma-layer-icon-boolean.exclude.png'

// Auto-layout icons
import iconAutolayoutHorizontalTop from '@/ui/assets/icons/figma-layer-icon-autolayout.horizontal.top.png'
import iconAutolayoutHorizontalCenter from '@/ui/assets/icons/figma-layer-icon-autolayout.horizontal.center.png'
import iconAutolayoutHorizontalBottom from '@/ui/assets/icons/figma-layer-icon-autolayout.horizontal.bottom.png'
import iconAutolayoutVerticalLeft from '@/ui/assets/icons/figma-layer-icon-autolayout.vertical.left.png'
import iconAutolayoutVerticalCenter from '@/ui/assets/icons/figma-layer-icon-autolayout.vertical.center.png'
import iconAutolayoutVerticalRight from '@/ui/assets/icons/figma-layer-icon-autolayout.vertical.right.png'
import iconAutolayoutWrapLeft from '@/ui/assets/icons/figma-layer-icon-autolayout.wrap.left.png'
import iconAutolayoutWrapCenter from '@/ui/assets/icons/figma-layer-icon-autolayout.wrap.center.png'
import iconAutolayoutWrapRight from '@/ui/assets/icons/figma-layer-icon-autolayout.wrap.right.png'
import iconAutolayoutAbsolutePosition from '@/ui/assets/icons/figma-layer-icon-autolayout.absolute.position.png'

// ─── Icon Lookup Maps ────────────────────────────────────────────────────────

const BOOLEAN_ICONS: Record<NonNullable<FigmaLayerIconInfo['booleanOperation']>, string> = {
  UNION: iconBooleanUnion,
  SUBTRACT: iconBooleanSubtract,
  INTERSECT: iconBooleanIntersect,
  EXCLUDE: iconBooleanExclude,
}

const SIMPLE_TYPE_ICONS: Record<string, string> = {
  GROUP: iconGroup,
  SECTION: iconSection,
  TEXT: iconText,
  RECTANGLE: iconRectangle,
  ELLIPSE: iconEllipse,
  LINE: iconLine,
  POLYGON: iconPolygon,
  STAR: iconStar,
  VECTOR: iconComplexvector,
}

// ─── Auto-layout Icon Resolution ─────────────────────────────────────────────

function getAutolayoutIcon(
  layoutMode: FigmaLayerIconInfo['layoutMode'],
  layoutWrap: boolean,
  counterAxisAlign: FigmaLayerIconInfo['counterAxisAlign']
): string {
  const align = counterAxisAlign ?? 'MIN'

  // Wrap takes precedence (only applies to HORIZONTAL mode)
  if (layoutWrap && layoutMode === 'HORIZONTAL') {
    if (align === 'MIN') return iconAutolayoutWrapLeft
    if (align === 'CENTER') return iconAutolayoutWrapCenter
    return iconAutolayoutWrapRight
  }

  // Horizontal auto-layout
  if (layoutMode === 'HORIZONTAL') {
    if (align === 'MIN') return iconAutolayoutHorizontalTop
    if (align === 'CENTER') return iconAutolayoutHorizontalCenter
    return iconAutolayoutHorizontalBottom
  }

  // Vertical auto-layout
  if (layoutMode === 'VERTICAL') {
    if (align === 'MIN') return iconAutolayoutVerticalLeft
    if (align === 'CENTER') return iconAutolayoutVerticalCenter
    return iconAutolayoutVerticalRight
  }

  return iconFrame
}

// ─── Base Icon Resolution ────────────────────────────────────────────────────

function getBaseIcon(figmaLayer: FigmaLayerIconInfo): string {
  // Priority 1: Mask (any layer can be a mask)
  if (figmaLayer.isMask) return iconMask

  // Priority 2: Image fill (takes precedence over shape type)
  if (figmaLayer.hasImageFill) return iconImage

  // Priority 3: Boolean operations
  if (figmaLayer.type === 'BOOLEAN_OPERATION' && figmaLayer.booleanOperation) {
    return BOOLEAN_ICONS[figmaLayer.booleanOperation]
  }

  // Priority 4: Frames with auto-layout
  if (figmaLayer.type === 'FRAME' && figmaLayer.layoutMode) {
    return getAutolayoutIcon(
      figmaLayer.layoutMode,
      figmaLayer.layoutWrap,
      figmaLayer.counterAxisAlign
    )
  }

  // Priority 5: Regular frame (no auto-layout)
  if (figmaLayer.type === 'FRAME') return iconFrame

  // Priority 6: Component set
  if (figmaLayer.type === 'COMPONENT_SET') return iconComponentSet

  // Priority 7: Variant (component inside component set)
  if (figmaLayer.type === 'COMPONENT' && figmaLayer.parentType === 'COMPONENT_SET') {
    return iconVariant
  }

  // Priority 8: Regular component
  if (figmaLayer.type === 'COMPONENT') return iconComponent

  // Priority 9: Instance
  if (figmaLayer.type === 'INSTANCE') return iconInstance

  // Priority 10: Simple type lookup
  const simpleIcon = SIMPLE_TYPE_ICONS[figmaLayer.type]
  if (simpleIcon) return simpleIcon

  // Fallback
  return iconOther
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface FigmaLayerIcons {
  /** Base icon for the figmaLayer type */
  base: string
  /** Absolute position overlay icon (renders on top of base when applicable) */
  absoluteOverlay: string | null
}

/**
 * Resolves icons for a FigmaLayer based on its type and properties.
 * Returns a base icon and optional overlay for absolutely positioned layers.
 */
export function getFigmaLayerIcons(figmaLayer: FigmaLayerIconInfo): FigmaLayerIcons {
  return {
    base: getBaseIcon(figmaLayer),
    absoluteOverlay: figmaLayer.layoutPositioning === 'ABSOLUTE' 
      ? iconAutolayoutAbsolutePosition 
      : null,
  }
}

// Export individual icons for potential direct use
export {
  iconArrow,
  iconAutolayoutAbsolutePosition,
}
