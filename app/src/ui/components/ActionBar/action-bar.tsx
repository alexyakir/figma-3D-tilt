import iconClickUrl from "@/ui/assets/icons/icon-click.svg";
import iconVisualize3DUrl from "@/ui/assets/icons/icon-visualize-3d.svg";
import { Button } from "@/ui/components/shadcn/button";
import { ProgressBar } from "@/ui/components/shadcn/progress";
import { Slider } from "@/ui/components/shadcn/slider";
import { Spinner } from "@/ui/components/shadcn/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/shadcn/tooltip";
import { cn } from "@/ui/utils/cn";
import {
  SLAB_SPACING_SLIDER,
  scaleToSlider,
  sliderToScale,
} from "@/ui/utils/slab-spacing";
import { Focus, Hammer, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import "./action-bar.scss";
import type { ActionBarProps } from "./action-bar.types";
import { compKey } from "./comp-key";
import { RedundantSlabNav } from "./RedundantSlabNav";
import { SettingsMenu } from "./SettingsMenu";

/**
 * Tracks display:none timing for items that need to collapse from layout after fading.
 * Items are removed from layout immediately when hidden to prevent width measurement issues.
 * The CSS transition delay handles the visual fade timing.
 */
function useLayoutPresence(visible: boolean) {
  const [inLayout, setInLayout] = useState(visible);

  useLayoutEffect(() => {
    setInLayout(visible);
  }, [visible]);

  return { inLayout };
}

export function ActionBar({
  pluginViewState,
  currentIndicator,
  visualizeTargetName,
  focusedSlabIds = [],
  selectedLayerName,
  slabSpacingScale,
  sceneBuildProgressBarPercent,
  isSceneBuildProgressBarFinishing,
  onVisualize,
  onClear,
  onResetView,
  onShatter,
  redundantFigmaLayers,
  onSlabSpacingChange,
  isShatterPending = false,
  glassEnabled,
  onGlassEnabledChange,
  hintsEnabled,
  onHintsEnabledChange,
  skinEnabled,
  onSkinEnabledChange,
  onExport,
  preferencesLoaded,
  className,
}: ActionBarProps) {
  const isVisualizing = pluginViewState === "visualizing";
  const isLoading = pluginViewState === "loading";
  const isReady = pluginViewState === "ready";
  const isIdle = pluginViewState === "idle";

  const sliderVisible = isVisualizing;
  const redundantVisible = isVisualizing && !!redundantFigmaLayers;
  const shatterVisible =
    isVisualizing &&
    focusedSlabIds.length > 0;
  const clearVisible = isVisualizing;
  const visualizeVisible =
    isReady || (isVisualizing && visualizeTargetName !== null);

  // Destructure for easier access
  const redundantCount = redundantFigmaLayers?.count ?? 0;

  const displayName = useMemo(
    () =>
      isIdle ? (
        <div className={cn(`flex items-center gap-1 mr-[10px]`)}>
          <img src={iconClickUrl} alt="Click" className={cn(`h-[32px] w-[32px] translate-y-[-1px] dark:filter dark:invert`)} />
          Select Figma layer
        </div>
      ) : (
        currentIndicator?.name ?? "Selection"
      ),
    [isIdle, currentIndicator?.name]
  );

  // Track bar transition state for CSS-driven item timing
  const [inTransition, setInTransition] = useState(false);
  const prevVisualizingRef = useRef(isVisualizing);

  const contentRef = useRef<HTMLDivElement | null>(null);
  const [barWidth, setBarWidth] = useState<number | null>(null);
  const prevBarWidthRef = useRef<number | null>(null);

  // Track loading state changes to reset barWidth
  const prevLoadingRef = useRef(isLoading);

  useLayoutEffect(() => {
    const wasVisualizing = prevVisualizingRef.current;
    const wasLoading = prevLoadingRef.current;

    // Reset barWidth when entering loading state (ready → loading)
    if (isLoading && !wasLoading) {
      setBarWidth(null);
      prevBarWidthRef.current = null;
    }
    prevLoadingRef.current = isLoading;

    if (isVisualizing !== wasVisualizing) {
      prevVisualizingRef.current = isVisualizing;
      setInTransition(true);

      // When transitioning FROM bottom TO centered, reset barWidth
      // This prevents measuring stale items (slider/clear) that are leaving layout
      if (wasVisualizing && !isVisualizing) {
        setBarWidth(null);
        prevBarWidthRef.current = null;
      }
    }
  }, [isVisualizing, isLoading]);

  // Set inTransition when barWidth changes in centered mode (not during initial render)
  useLayoutEffect(() => {
    if (isVisualizing) return; // Only track in centered mode
    if (barWidth === null) return; // Skip initial render
    if (
      prevBarWidthRef.current !== null &&
      barWidth !== prevBarWidthRef.current
    ) {
      setInTransition(true);
    }
    prevBarWidthRef.current = barWidth;
  }, [barWidth, isVisualizing]);

  const onBarTransitionEnd = (e: React.TransitionEvent) => {
    if (e.target !== e.currentTarget) return;
    // Any bar property finishing means the bar transition is done
    if (["width", "top", "left", "transform"].includes(e.propertyName)) {
      setInTransition(false);
    }
  };

  // Layout presence for collapsing items from flex flow
  // Items leave layout immediately when hidden to prevent stale width measurements
  const slider = useLayoutPresence(sliderVisible);
  const redundant = useLayoutPresence(redundantVisible);
  const shatter = useLayoutPresence(shatterVisible);
  const clear = useLayoutPresence(clearVisible);
  const visualize = useLayoutPresence(visualizeVisible);

  // Measure content width for centered state only (not loading or visualizing)
  useLayoutEffect(() => {
    if (isVisualizing) return;
    if (isLoading) return; // Skip measurement during loading - CSS handles fixed progress width
    if (!contentRef.current) return;

    const el = contentRef.current;
    const measure = () => {
      const children = Array.from(el.children).filter(
        (c): c is HTMLElement =>
          c instanceof HTMLElement && getComputedStyle(c).display !== "none"
      );
      const gap = Number.parseFloat(getComputedStyle(el).columnGap || "0");
      const contentWidth = children.reduce((sum, c) => sum + c.scrollWidth, 0);
      const gapsWidth = children.length > 1 ? gap * (children.length - 1) : 0;
      setBarWidth(Math.ceil(contentWidth + gapsWidth + 22)); // 12 + 8 padding + 2 border
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    isVisualizing,
    isLoading,
    displayName,
    currentIndicator?.iconUrl,
    currentIndicator?.absoluteOverlayUrl,
    visualizeVisible,
    visualizeTargetName,
    shatterVisible,
  ]);

  // Don't apply measured width during loading - let CSS handle it naturally
  // Also don't apply when transitioning to bottom (isVisualizing)
  const style =
    !isVisualizing && !isLoading && barWidth
      ? { width: `${barWidth}px` }
      : undefined;

  if (isLoading) {
    return (
      <div
        className={cn(
          compKey,
          `${compKey}-centered`,
          `${compKey}-loading`,
          className
        )}
        style={style}
      >
        <div className={`${compKey}-content`} ref={contentRef}>
          <ProgressBar
            value={sceneBuildProgressBarPercent}
            className={cn(
              `${compKey}-progress-bar`,
              isSceneBuildProgressBarFinishing &&
              `${compKey}-progress-bar-finishing`
            )}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        compKey,
        isVisualizing ? `${compKey}-bottom` : `${compKey}-centered`,
        inTransition && `${compKey}-in-transition`,
        className
      )}
      style={style}
      onTransitionEnd={onBarTransitionEnd}
    >
      <div className={`${compKey}-content`} ref={contentRef}>
        {/* Figma root info */}
        <div className={`${compKey}-figma-root-info`}>
          {currentIndicator?.iconUrl && (
            <div className={`${compKey}-figma-root-info-icon-container`}>
              <img
                src={currentIndicator.iconUrl}
                alt=""
                aria-hidden
                className={`${compKey}-figma-root-icon`}
              />
              {currentIndicator.absoluteOverlayUrl && (
                <img
                  src={currentIndicator.absoluteOverlayUrl}
                  alt=""
                  aria-hidden
                  className={`${compKey}-figma-root-info-icon-overlay`}
                />
              )}
            </div>
          )}
          <div className={`${compKey}-figma-root-info-layer-name-container`}>
            <div className={`${compKey}-figma-root-info-layer-name ${selectedLayerName && displayName !== selectedLayerName && 'has-selection'}`}>
              {displayName}
            </div>
            {selectedLayerName !== displayName && (
              <div className={`${compKey}-figma-root-info-selected-layer-name ${selectedLayerName && 'has-selection'}`}>
                {selectedLayerName}
              </div>
            )}
          </div>
        </div>

        {/* Clear button */}
        <div
          className={cn(
            `${compKey}-item`,
            clearVisible && `${compKey}-item-visible`
          )}
          style={{ display: clear.inLayout ? undefined : "none" }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" onClick={onClear}>
                <X className={`${compKey}-icon`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Clear Selection</TooltipContent>
          </Tooltip>
        </div>

        {/* Slider group */}
        <div
          className={cn(
            `${compKey}-item`,
            `${compKey}-item-slider`,
            sliderVisible && `${compKey}-item-visible`
          )}
          style={{ display: slider.inLayout ? undefined : "none" }}
        >
          <Slider
            className={`${compKey}-slider-container`}
            min={SLAB_SPACING_SLIDER.min}
            max={SLAB_SPACING_SLIDER.max}
            step={SLAB_SPACING_SLIDER.step}
            value={[scaleToSlider(slabSpacingScale)]}
            disabled={isShatterPending}
            onValueChange={(v) =>
              typeof v?.[0] === "number" &&
              onSlabSpacingChange(sliderToScale(v[0]))
            }
            tooltipContent={(v) => {
              const offset = Math.round(v - 50);
              const value =
                offset === 0 ? "0" : offset > 0 ? `+${offset}` : String(offset);
              return `Slab Spacing: ${value}`;
            }}
          />
          {/* Reset view button (only visible when visualizing and reset view is relevant) */}
          {isVisualizing && !!onResetView && !isShatterPending && (
            <Tooltip>
              <TooltipTrigger asChild className={cn('mr-[6px]')}>
                <Button variant="ghost" onClick={onResetView}>
                  <Focus className={cn(`${compKey}-icon`)} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Center View</TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Shatter button */}
        <div
          className={cn(
            `${compKey}-item`,
            shatterVisible && `${compKey}-item-visible`
          )}
          style={{ display: shatter.inLayout ? undefined : "none" }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                disabled={isShatterPending}
                onClick={() => {
                  if (focusedSlabIds.length === 0 || isShatterPending) return;
                  onShatter?.(focusedSlabIds);
                }}
              >
                {isShatterPending ? (
                  <Spinner className={`${compKey}-icon`} />
                ) : (
                  <Hammer className={`${compKey}-icon`} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isShatterPending
                ? "Shattering..."
                : focusedSlabIds.length > 1
                  ? `Shatter ${focusedSlabIds.length} Layers`
                  : "Shatter Layer"}
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Redundant layers nav */}
        <div
          className={cn(
            `${compKey}-item`,
            redundantVisible && `${compKey}-item-visible`
          )}
          style={{ display: redundant.inLayout ? undefined : "none" }}
        >
          <RedundantSlabNav
            count={redundantCount}
            onSelect={redundantFigmaLayers?.onSelect}
            onPrev={redundantFigmaLayers?.onPrev}
            onNext={redundantFigmaLayers?.onNext}
            className={`${compKey}-redundant-nav`}
          />
        </div>

        {/* Settings menu - visible when visualizing */}
        {isVisualizing && (
          <div className={cn(`${compKey}-item`, `${compKey}-item-visible`)}>
            <SettingsMenu
              glassEnabled={glassEnabled}
              onGlassEnabledChange={onGlassEnabledChange}
              hintsEnabled={hintsEnabled}
              onHintsEnabledChange={onHintsEnabledChange}
              skinEnabled={skinEnabled}
              onSkinEnabledChange={onSkinEnabledChange}
              onExport={onExport}
            />
          </div>
        )}

        {/* Visualize button */}
        <div
          className={cn(
            `${compKey}-item`,
            visualizeVisible && `${compKey}-item-visible`
          )}
          style={{ display: visualize.inLayout ? undefined : "none" }}
        >
          <Button
            onClick={onVisualize}
            className={cn(`pl-[4px] gap-[4px]`)}
            disabled={!preferencesLoaded}
          >
            <img src={iconVisualize3DUrl} alt="Visualize 3D" className={`${compKey}-icon`} />
            <span className={cn(`max-w-[90px] truncate`)}>
              {visualizeTargetName
                ? `Visualize ${visualizeTargetName}`
                : "Visualize"}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
