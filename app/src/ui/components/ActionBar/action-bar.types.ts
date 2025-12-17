export type PluginViewState = "idle" | "ready" | "loading" | "visualizing"

export interface ActionBarProps {
  pluginViewState: PluginViewState
  selectionName: string | null
  selectionIconUrl: string | null
  selectionAbsoluteOverlayUrl: string | null
  isNewRootSelected: boolean
  layerSpacingScale: number
  sceneBuildProgressBarPercent: number
  isSceneBuildProgressBarFinishing: boolean
  onVisualize: () => void
  onClear: () => void
  onLayerSpacingChange: (value: number) => void
  className?: string
}

