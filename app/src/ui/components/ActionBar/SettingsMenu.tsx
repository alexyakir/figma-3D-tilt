import { Settings } from "lucide-react";
import { Button } from "@/ui/components/shadcn/button";
import { Switch } from "@/ui/components/shadcn/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/shadcn/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/components/shadcn/dropdown-menu";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/ui/components/shadcn/item";
import { compKey } from "./comp-key";

// Carries this plugin's slug, so the portfolio can tell who sent the reader.
const PORTFOLIO_URL = "https://alexyakir.com/?utm_source=figma-3d-tilt";

interface SettingsMenuProps {
  glassEnabled: boolean;
  onGlassEnabledChange: (enabled: boolean) => void;
  hintsEnabled: boolean;
  onHintsEnabledChange: (enabled: boolean) => void;
  skinEnabled: boolean;
  onSkinEnabledChange: (enabled: boolean) => void;
  onExport?: (format: "png" | "glb") => void;
}

export function SettingsMenu({
  glassEnabled,
  onGlassEnabledChange,
  hintsEnabled,
  onHintsEnabledChange,
  skinEnabled,
  onSkinEnabledChange,
  onExport,
}: SettingsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon">
          <Settings className={`${compKey}-icon`} />
          <span className="sr-only">Open settings</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72" align="end">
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
            <ItemActions>
              <Switch
                checked={glassEnabled}
                onCheckedChange={onGlassEnabledChange}
              />
            </ItemActions>
          </Item>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          className="p-0"
        >
          <Item size="sm" className="w-full p-2">
            <ItemContent>
              <ItemTitle>Layer Visuals</ItemTitle>
              <ItemDescription>
                Project layer visuals onto geometry face
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Switch
                checked={skinEnabled}
                onCheckedChange={onSkinEnabledChange}
              />
            </ItemActions>
          </Item>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          className="p-0"
        >
          <Item size="sm" className="w-full p-2">
            <ItemContent>
              <ItemTitle>Hints</ItemTitle>
              <ItemDescription>
                Show helpful tips and hints
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Switch
                checked={hintsEnabled}
                onCheckedChange={onHintsEnabledChange}
              />
            </ItemActions>

          </Item>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => e.preventDefault()}
          className="p-0"
        >
          <Item size="sm" className="w-full p-2 cursor-pointer">
            <ItemContent>
              <ItemTitle>Export</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Select onValueChange={(v) => onExport?.(v as "png" | "glb")}>
                <SelectTrigger size="sm">
                  <SelectValue placeholder="Format" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="png">Screenshot (PNG)</SelectItem>
                  <SelectItem value="glb">3D Model (GLB)</SelectItem>
                </SelectContent>
              </Select>
            </ItemActions>
          </Item>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* window.open, because a plain link may not leave Figma's iframe. */}
        <DropdownMenuItem
          onSelect={() => window.open(PORTFOLIO_URL, "_blank", "noopener")}
          className="cursor-pointer justify-center text-xs text-muted-foreground"
        >
          Made by @alexyakir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
