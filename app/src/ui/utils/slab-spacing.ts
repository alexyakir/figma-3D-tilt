import {
  HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS,
} from "@/shared/constants"
import { defaultSettings } from "@/ui/utils/3d-visualization-styling"

/**
 * Layer spacing slider configuration.
 * 
 * Slider operates on a 0-100 percentage scale for intuitive UX:
 * - 0%: Collapsed view (all slabs at same z)
 * - 50%: Topography view with zero gaps (slabs touching)
 * - 100%: Expanded view with maximum spacing
 */
export const SLAB_SPACING_SLIDER = {
  min: 0,
  max: 100,
  step: 1,
  defaultValue: 0,
  label: "Slab spacing",
} as const

/**
 * Midpoint of the slider range (50%).
 * Below midpoint: collapsed to touching; above midpoint: touching to expanded.
 */
export const SLAB_SPACING_SLIDER_MIDPOINT = (SLAB_SPACING_SLIDER.max + SLAB_SPACING_SLIDER.min) / 2

/**
 * The scale value at which adjacent slabs exactly touch (zero gap).
 * 
 * Adjacent layers differ by HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS (10).
 * Slabs have thickness = surfaceThickness (20).
 * For touching: scale × depthUnit = thickness
 * So: touchingScale = thickness / depthUnit = 20 / 10 = 2
 */
const TOUCHING_SCALE = defaultSettings.surfaceThickness / HIERARCHY_LEVEL_DEPTH_SPACING_IN_3D_UNITS

/**
 * Maximum scale for fully expanded view.
 * Set to 4× the touching scale for dramatic visual spread.
 */
const MAX_SCALE = TOUCHING_SCALE * 4

/**
 * Convert slider percentage (0-100) to actual depth scale factor.
 * 
 * Piecewise linear mapping:
 * - [0%, 50%] → [0, TOUCHING_SCALE]: Collapsed to touching
 * - [50%, 100%] → [TOUCHING_SCALE, MAX_SCALE]: Touching to expanded
 */
export function sliderToScale(sliderValue: number): number {
  if (sliderValue <= SLAB_SPACING_SLIDER_MIDPOINT) {
    // 0-50% maps to 0-TOUCHING_SCALE (linear)
    return (sliderValue / SLAB_SPACING_SLIDER_MIDPOINT) * TOUCHING_SCALE
  }

  // 50-100% maps to TOUCHING_SCALE-MAX_SCALE (linear)
  const t = (sliderValue - SLAB_SPACING_SLIDER_MIDPOINT) / (SLAB_SPACING_SLIDER.max - SLAB_SPACING_SLIDER_MIDPOINT)
  return TOUCHING_SCALE + t * (MAX_SCALE - TOUCHING_SCALE)
}

/**
 * Convert depth scale factor back to slider percentage (0-100).
 * Inverse of sliderToScale.
 */
export function scaleToSlider(scale: number): number {
  if (scale <= TOUCHING_SCALE) {
    // 0-TOUCHING_SCALE maps to 0-50%
    return (scale / TOUCHING_SCALE) * SLAB_SPACING_SLIDER_MIDPOINT
  }

  // TOUCHING_SCALE-MAX_SCALE maps to 50-100%
  const t = (scale - TOUCHING_SCALE) / (MAX_SCALE - TOUCHING_SCALE)
  return SLAB_SPACING_SLIDER_MIDPOINT + t * (SLAB_SPACING_SLIDER.max - SLAB_SPACING_SLIDER_MIDPOINT)
}

export const DEFAULT_SLAB_SPACING_SCALE = sliderToScale(SLAB_SPACING_SLIDER.defaultValue)

