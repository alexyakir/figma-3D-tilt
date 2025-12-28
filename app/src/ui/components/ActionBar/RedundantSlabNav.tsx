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
import { ArrowLeftIcon, ArrowRightIcon, Check } from "lucide-react";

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
            <TooltipContent>Previous Layer</TooltipContent>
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
            className={cn(`${compKey}-select-btn disabled:hover:text-success disabled:hover:opacity-100`)}
            size="icon"
          >
            {count > 0 ? count : <Check />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {disabled
            ? `All Good 👍, no unnecessary Layers`
            : `Select all unnecessary Layers`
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
            <TooltipContent>Next Layer</TooltipContent>
          </Tooltip>
        </>
      )}
    </ButtonGroup>
  );
}

