export type PluginViewState = "idle" | "ready" | "loading" | "visualizing"

/**
 * Represents a Figma layer for display in the ActionBar indicator section.
 */
export interface LayerIndicator {
  name: string | null
  iconUrl: string | null
  absoluteOverlayUrl: string | null
}

export interface ActionBarProps {
  pluginViewState: PluginViewState

  /**
   * The main layer indicator displayed in the bar (icon + name).
   * - Centered mode: current Figma selection
   * - Bottom mode: visualized root (stable during focus changes)
   */
  currentIndicator: LayerIndicator | null

  /**
   * When visualizing with an out-of-structure selection, this is the name
   * shown in the Visualize button. Null when not applicable.
   */
  visualizeTargetName: string | null

  focusedSlabIds?: string[]
  selectedLayerName?: string | null
  slabSpacingScale: number
  sceneBuildProgressBarPercent: number
  isSceneBuildProgressBarFinishing: boolean
  onVisualize: () => void
  onClear: () => void
  onResetView?: () => void
  onShatter?: (figmaLayerIds: string[]) => void
  redundantFigmaLayers?: {
    count: number
    onSelect?: () => void
    onPrev?: () => void
    onNext?: () => void
  }
  onSlabSpacingChange: (value: number) => void
  isShatterPending?: boolean
  glassEnabled: boolean
  onGlassEnabledChange: (enabled: boolean) => void
  hintsEnabled: boolean
  onHintsEnabledChange: (enabled: boolean) => void
  skinEnabled: boolean
  onSkinEnabledChange: (enabled: boolean) => void
  onExport?: (format: "png" | "glb") => void
  preferencesLoaded: boolean
  className?: string
}
