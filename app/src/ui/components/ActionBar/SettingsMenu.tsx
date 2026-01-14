import { Settings } from "lucide-react";
import { Button } from "@/ui/components/shadcn/button";
import { Switch } from "@/ui/components/shadcn/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/shadcn/dropdown-menu";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/ui/components/shadcn/item";
import { compKey } from "./comp-key";

interface SettingsMenuProps {
  glassEnabled: boolean;
  onGlassEnabledChange: (enabled: boolean) => void;
}

export function SettingsMenu({
  glassEnabled,
  onGlassEnabledChange,
}: SettingsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon">
          <Settings className={`${compKey}-icon`} />
          <span className="sr-only">Open settings</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 [--radius:0.65rem]" align="end">
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          className="p-0"
        >
          <Item size="sm" className="w-full p-2">
            <ItemContent>
              <ItemTitle>Glass Effect</ItemTitle>
              <ItemDescription>
                Turning this off can improve performance on complex scenes
              </ItemDescription>
            </ItemContent>
            <Switch
              checked={glassEnabled}
              onCheckedChange={onGlassEnabledChange}
            />
          </Item>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
