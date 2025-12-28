import { Button } from "@/ui/components/shadcn/button";
import {
  ButtonGroup,
  ButtonGroupSeparator,
} from "@/ui/components/shadcn/button-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/shadcn/tooltip";
import { cn } from "@/ui/utils";
import { ArrowLeftIcon, ArrowRightIcon, Layers } from "lucide-react";
import { Badge } from "../shadcn/badge";

const compKey = "redundant-slab-nav";

export interface RedundantSlabNavProps {
  count: number;
  onSelect?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  className?: string;
}

export function RedundantSlabNav({
  count,
  onSelect,
  onPrev,
  onNext,
  className,
}: RedundantSlabNavProps) {
  const disabled = count === 0;

  return (
    <ButtonGroup className={cn(`${compKey}`, className)}>
      {!disabled && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                onClick={onPrev}
                className={`${compKey}-btn`}
                size="icon"
              >
                <ArrowLeftIcon className={`${compKey}-icon`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Previous redundant layer</TooltipContent>
          </Tooltip>
          <ButtonGroupSeparator />
        </>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="secondary"
            onClick={onSelect}
            disabled={disabled}
            className={cn(`${compKey}-select-btn disabled:hover:text-success disabled:hover:opacity-100 relative`)}
            size="icon"
          >
            {count > 0 ? <Layers /> : <Layers />}
            {(count > 0) && <Badge variant="pimple" className={cn(`${compKey}-badge absolute top-[6px] right-[6px]`)} />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {disabled
            ? `No redundant layers detected 👍`
            : `Select ${count} redundant layers`
          }
        </TooltipContent>
      </Tooltip>
      {!disabled && (
        <>
          <ButtonGroupSeparator />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                onClick={onNext}
                className={cn(`${compKey}-btn`)}
                size="icon"
              >
                <ArrowRightIcon className={`${compKey}-icon`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Next redundant layer</TooltipContent>
          </Tooltip>
        </>
      )}
    </ButtonGroup>
  );
}

