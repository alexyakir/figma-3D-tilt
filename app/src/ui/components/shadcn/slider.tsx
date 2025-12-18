import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"
import { cn } from "@/ui/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/shadcn/tooltip"

export type SliderProps = React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
  /** Formats the raw slider value for tooltip display. Defaults to showing the raw number. */
  formatDisplayValue?: (value: number) => string
}

export function Slider({ className, value, defaultValue, formatDisplayValue, ...props }: SliderProps) {
  const [isDragging, setIsDragging] = React.useState(false)

  const rawValue = Array.isArray(value)
    ? value[0]
    : Array.isArray(defaultValue)
      ? defaultValue[0]
      : undefined
  
  const displayValue = typeof rawValue === "number"
    ? (formatDisplayValue ? formatDisplayValue(rawValue) : String(rawValue))
    : "—"

  React.useEffect(() => {
    if (!isDragging) return

    const handlePointerUp = () => setIsDragging(false)
    window.addEventListener("pointerup", handlePointerUp)
    return () => window.removeEventListener("pointerup", handlePointerUp)
  }, [isDragging])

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
      <Tooltip open={isDragging || undefined}>
        <TooltipTrigger asChild>
          <SliderPrimitive.Thumb
            onPointerDown={() => setIsDragging(true)}
            className={cn(
              "block h-4 w-4 rounded-full border border-foreground/30 bg-background shadow cursor-grab active:cursor-grabbing",
              "transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              "disabled:pointer-events-none disabled:opacity-50"
            )}
          />
        </TooltipTrigger>
        <TooltipContent>
          Slab Spacing: {displayValue}
        </TooltipContent>
      </Tooltip>
    </SliderPrimitive.Root>
  )
}

