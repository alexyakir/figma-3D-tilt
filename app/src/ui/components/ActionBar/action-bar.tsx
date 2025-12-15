import { Button } from "@/ui/components/shadcn/button";
import { Progress } from "@/ui/components/shadcn/progress";
import { Slider } from "@/ui/components/shadcn/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/shadcn/tooltip";
import { LAYER_SPACING_SLIDER } from "@/ui/constants/layer-spacing";
import { cn } from "@/ui/utils";
import { Box, X } from "lucide-react";
import "./action-bar.scss";
import type { ActionBarProps } from "./action-bar.types";
import { compKey } from "./comp-key";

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
  const isVisualizing = pluginViewState === "visualizing";
  const isLoading = pluginViewState === "loading";
  const isReady = pluginViewState === "ready";
  const isIdle = pluginViewState === "idle";

  const showVisualizeButton = isReady || (isVisualizing && isNewRootSelected);
  const showClearButton = isVisualizing;
  const showSlider = isVisualizing;

  const selectedFigmaLayerName = isIdle
    ? "No Selection"
    : selectionName ?? "Selection";

  const selectedLayerInfo = (
    <div className={`${compKey}-selected-layer-info`}>
      {selectionIconUrl && (
        <div className={`${compKey}-figma-layer-icon-container`}>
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
        </div>
      )}
      {selectedFigmaLayerName}
    </div>
  );

  const separator = <div className={`${compKey}-separator`} />;

  const visualizeButton = (
    <Button size="sm" onClick={onVisualize}>
      <Box className={`${compKey}-icon`} />
      Visualize
    </Button>
  );

  const clearButton = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="sm" variant="ghost" onClick={onClear}>
          <X className={`${compKey}-icon`} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Clear {visualizedRootName}</TooltipContent>
    </Tooltip>
  );

  const layerSpacingSlider = (
    <>
      {separator}
      <Slider
        className={cn(`${compKey}-slider-container`)}
        min={LAYER_SPACING_SLIDER.min}
        max={LAYER_SPACING_SLIDER.max}
        step={LAYER_SPACING_SLIDER.step}
        value={[layerSpacingScale]}
        onValueChange={(v) => {
          if (typeof v?.[0] === "number") onLayerSpacingChange(v[0]);
        }}
      />
      {separator}
    </>
  );

  if (isLoading) {
    return (
      <div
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
      </div>
    );
  }

  return (
    <div
      className={cn(
        compKey,
        isVisualizing ? `${compKey}-bottom` : `${compKey}-centered`,
        className
      )}
    >
      {selectedLayerInfo}
      {showSlider && layerSpacingSlider}
      {showClearButton && clearButton}
      {showVisualizeButton && visualizeButton}
    </div>
  );
}
