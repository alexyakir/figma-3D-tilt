export type PluginViewState = "idle" | "ready" | "loading" | "visualizing"

export interface ActionBarProps {
  pluginViewState: PluginViewState
  selectionName: string | null
  selectionIconUrl: string | null
  selectionAbsoluteOverlayUrl: string | null
  visualizedRootName: string | null
  isNewRootSelected: boolean
  layerSpacingScale: number
  sceneBuildProgressPercent: number
  isSceneBuildFinishing: boolean
  onVisualize: () => void
  onClear: () => void
  onLayerSpacingChange: (value: number) => void
  className?: string
}

