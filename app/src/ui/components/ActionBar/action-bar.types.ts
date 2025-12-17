export type PluginViewState = "idle" | "ready" | "loading" | "visualizing"

export interface ActionBarProps {
  pluginViewState: PluginViewState
  selectionName: string | null
  selectionIconUrl: string | null
  selectionAbsoluteOverlayUrl: string | null
  isNewRootSelected: boolean
  focusedFigmaLayerId?: string | null
  layerSpacingScale: number
  sceneBuildProgressBarPercent: number
  isSceneBuildProgressBarFinishing: boolean
  onVisualize: () => void
  onClear: () => void
  onShatter?: (figmaLayerId: string) => void
  onLayerSpacingChange: (value: number) => void
  className?: string
}

