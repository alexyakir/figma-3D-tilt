import { MoonIcon, SunIcon } from "lucide-react"
import { useSyncExternalStore } from "react"
import { Switch } from "../shadcn/switch"
import { compKey } from "./comp-key"
import "./theme-toggle.scss"
import { cn } from "@/ui/utils/cn"

const subscribeToDarkClass = (callback: () => void) => {
  const observer = new MutationObserver(callback)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}

const getHasDarkClass = () => document.documentElement.classList.contains("dark")

export function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribeToDarkClass, getHasDarkClass)

  const handleToggle = (checked: boolean) => {
    document.documentElement.classList.toggle("dark", checked)
  }

  return (
    <div className={compKey}>
      <Switch
        id={`${compKey}-switch`}
        checked={!isDark}
        onCheckedChange={(checked) => handleToggle(!checked)}
        className={cn(
          "data-[state=checked]:bg-[#f2b50d]"
        )}
        icon={
          !isDark
            ? <SunIcon className={cn("size-[12px]", "text-secondary-foreground")} />
            : <MoonIcon className={cn("size-[11px]", "text-secondary")} />
        }
      />
    </div>
  );
}
