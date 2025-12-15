import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"
import { cn } from "@/ui/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/shadcn/tooltip"

export type SliderProps = React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>

export function Slider({ className, value, defaultValue, ...props }: SliderProps) {
  const displayValue = Array.isArray(value)
    ? value[0]
    : Array.isArray(defaultValue)
      ? defaultValue[0]
      : undefined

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
      <Tooltip>
        <TooltipTrigger asChild>
          <SliderPrimitive.Thumb
            className={cn(
              "block h-4 w-4 rounded-full border border-primary/20 bg-background shadow cursor-grab active:cursor-grabbing",
              "transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              "disabled:pointer-events-none disabled:opacity-50"
            )}
          />
        </TooltipTrigger>
        <TooltipContent>
          <p>Layer Spacing: {typeof displayValue === "number" ? displayValue : "—"}</p>
        </TooltipContent>
      </Tooltip>
    </SliderPrimitive.Root>
  )
}

