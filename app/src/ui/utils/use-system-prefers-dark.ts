import { useSyncExternalStore } from "react"

const darkModeQuery = "(prefers-color-scheme: dark)"

const subscribeToDarkMode = (callback: () => void) => {
  const mql = window.matchMedia(darkModeQuery)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}

const getSystemPrefersDark = () => window.matchMedia(darkModeQuery).matches

export function useSystemPrefersDark() {
  return useSyncExternalStore(subscribeToDarkMode, getSystemPrefersDark, () => false)
}
