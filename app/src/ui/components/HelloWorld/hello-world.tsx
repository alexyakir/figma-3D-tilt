import { Button } from "../shadcn/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../shadcn/tooltip"
import { sendToPlugin } from "../../send-to-platform"
import { compKey } from "./comp-key"
import type { HelloWorldProps } from "./hello-world.types"
import "./hello-world.scss"

export function HelloWorld({ figmaSelectionCount, figmaSelectionTypes }: HelloWorldProps) {
  const handleGetInfo = async () => {
    const response = await sendToPlugin({ type: "get-figma-selection-info" })
    if (response.type === "ok") {
      const data = response.data as { count: number; types: string[] } | undefined
      await sendToPlugin({
        type: "show-figma-notification",
        payload: { message: `Found ${data?.count || 0} items selected in Figma` },
      })
    }
  }

  return (
    <div className={compKey}>
      <h1 className={`${compKey}-title`}>Figma 3D Tilt</h1>

      <div className={`${compKey}-selection-info`}>
        <p>
          Figma selection: {figmaSelectionCount} item{figmaSelectionCount !== 1 ? "s" : ""}
        </p>
        {figmaSelectionTypes.length > 0 && (
          <p className="text-sm text-muted-foreground">Types: {figmaSelectionTypes.join(", ")}</p>
        )}
      </div>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button onClick={handleGetInfo}>Get Figma Selection</Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Demonstrates UI → Platform communication</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}

