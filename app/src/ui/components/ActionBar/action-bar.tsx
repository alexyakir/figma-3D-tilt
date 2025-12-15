import { Menubar, MenubarSeparator } from "@/ui/components/shadcn/menubar"
import { Button } from "@/ui/components/shadcn/button"
import { Slider } from "@/ui/components/shadcn/slider"
import { Progress } from "@/ui/components/shadcn/progress"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/shadcn/tooltip"
import { Box, X } from "lucide-react"
import { cn } from "@/ui/utils"
import { compKey } from "./comp-key"
import { LAYER_SPACING_SLIDER } from "@/ui/constants/layer-spacing"
import type { ActionBarProps } from "./action-bar.types"
import "./action-bar.scss"

export function ActionBar({
  pluginViewState,
  selectionName,
  selectionIconUrl,
  selectionAbsoluteOverlayUrl,
  visualizedRootName,
  isNewRootSelected,
  layerSpacingScale,
  sceneBuildProgressPercent,
  isSceneBuildFinishing,
  onVisualize,
  onClear,
  onLayerSpacingChange,
  className,
}: ActionBarProps) {
  const isVisualizing = pluginViewState === "visualizing"
  const isLoading = pluginViewState === "loading"
  const isReady = pluginViewState === "ready"
  const isIdle = pluginViewState === "idle"

  const showVisualizeButton = isReady || (isVisualizing && isNewRootSelected)
  const showClearButton = isVisualizing
  const showSlider = isVisualizing

  const displayName = isIdle
    ? "No Selection"
    : selectionName ?? "Selection"

  if (isLoading) {
    return (
      <Menubar
        className={cn(
          compKey,
          isVisualizing ? `${compKey}-bottom` : `${compKey}-centered`,
          `${compKey}-loading`,
          className
        )}
      >
        <Progress
          value={sceneBuildProgressPercent}
          className={cn(
            `${compKey}-progress`,
            isSceneBuildFinishing && `${compKey}-progress-finishing`
          )}
        />
      </Menubar>
    )
  }

  return (
    <Menubar
      className={cn(
        compKey,
        isVisualizing ? `${compKey}-bottom` : `${compKey}-centered`,
        className
      )}
    >
      {selectionIconUrl && (
        <span
          className={`${compKey}-figma-layer-icon-container`}
        >
          <img
            src={selectionIconUrl}
            alt=""
            aria-hidden="true"
            className={`${compKey}-figma-layer-icon`}
          />
          {selectionAbsoluteOverlayUrl && (
            <img
              src={selectionAbsoluteOverlayUrl}
              alt=""
              aria-hidden="true"
              className={`${compKey}-figma-layer-icon-overlay`}
            />
          )}
        </span>
      )}
      {displayName}

      {(showVisualizeButton || showClearButton) && (
        <>
          <MenubarSeparator />
          {showVisualizeButton && (
            <Button size="sm" onClick={onVisualize}>
              <Box className={`${compKey}-icon`} />
              Visualize
            </Button>
          )}
          {showClearButton && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="ghost" onClick={onClear}>
                  <X className={`${compKey}-icon`} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Clear {visualizedRootName}</TooltipContent>
            </Tooltip>
          )}
        </>
      )}

      {showSlider && (
        <>
          <MenubarSeparator />
          <Slider
            min={LAYER_SPACING_SLIDER.min}
            max={LAYER_SPACING_SLIDER.max}
            step={LAYER_SPACING_SLIDER.step}
            value={[layerSpacingScale]}
            onValueChange={(v) => {
              if (typeof v?.[0] === "number") onLayerSpacingChange(v[0])
            }}
          />
        </>
      )}
    </Menubar>
  )
}

