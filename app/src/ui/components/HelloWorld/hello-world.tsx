import { Button } from "../shadcn/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../shadcn/tooltip"
import { sendToPlugin } from "../../send-to-platform"
import { compKey } from "./comp-key"
import type { HelloWorldProps } from "./hello-world.types"
import "./hello-world.scss"

export function HelloWorld({ selectionCount, selectionTypes }: HelloWorldProps) {
  const handleGetInfo = async () => {
    const response = await sendToPlugin({ type: "get-selection-info" })
    if (response.type === "ok") {
      const data = response.data as { count: number; types: string[] } | undefined
      await sendToPlugin({
        type: "show-notification",
        payload: { message: `Found ${data?.count || 0} items selected` },
      })
    }
  }

  return (
    <div className={compKey}>
      <h1 className={`${compKey}-title`}>Figma Plugin Starter</h1>

      <div className={`${compKey}-selection-info`}>
        <p>
          Selection: {selectionCount} item{selectionCount !== 1 ? "s" : ""}
        </p>
        {selectionTypes.length > 0 && (
          <p className="text-sm text-muted-foreground">Types: {selectionTypes.join(", ")}</p>
        )}
      </div>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button onClick={handleGetInfo}>Get Selection Info</Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Demonstrates UI → Platform communication</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}

