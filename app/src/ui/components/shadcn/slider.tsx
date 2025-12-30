import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"
import { cn } from "@/ui/utils/cn"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/shadcn/tooltip"

export type SliderProps = React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
  /** Content to show in tooltip while dragging. No tooltip if omitted. */
  tooltipContent?: string | ((value: number) => string)
}

export function Slider({ className, value, defaultValue, tooltipContent, ...props }: SliderProps) {
  const [isDragging, setIsDragging] = React.useState(false)

  const rawValue = Array.isArray(value)
    ? value[0]
    : Array.isArray(defaultValue)
      ? defaultValue[0]
      : undefined

  React.useEffect(() => {
    if (!isDragging) return

    const handlePointerUp = () => setIsDragging(false)
    window.addEventListener("pointerup", handlePointerUp)
    return () => window.removeEventListener("pointerup", handlePointerUp)
  }, [isDragging])

  const resolvedTooltip = tooltipContent && typeof rawValue === "number"
    ? (typeof tooltipContent === "function" ? tooltipContent(rawValue) : tooltipContent)
    : null

  const thumb = (
    <SliderPrimitive.Thumb
      onPointerDown={tooltipContent ? () => setIsDragging(true) : undefined}
      className={cn(
        "block h-4 w-4 rounded-full border border-foreground/20 bg-primary-foreground shadow cursor-grab active:cursor-grabbing",
        "transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50"
      )}
    />
  )

  return (
    <SliderPrimitive.Root
      className={cn(
        "relative flex w-full touch-none select-none items-center",
        "h-10",
        className
      )}
      value={value}
      defaultValue={defaultValue}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {resolvedTooltip ? (
        <Tooltip open={isDragging || undefined}>
          <TooltipTrigger asChild>{thumb}</TooltipTrigger>
          <TooltipContent>{resolvedTooltip}</TooltipContent>
        </Tooltip>
      ) : thumb}
    </SliderPrimitive.Root>
  )
}

