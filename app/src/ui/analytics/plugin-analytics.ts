import type { PluginRequest } from "../../shared/messages"

// Counts what people do in the plugin, and nothing else: no recordings, no
// layer names, no pictures of the person's design. Each count is one small
// request, so the plugin does not carry an analytics library.
const POSTHOG_PROJECT_KEY = "phc_pctxnkGNCigNzBxMZu2jXbUvFoJ2aw3GMeqxxvysE4vV"
const CAPTURE_URL = "https://lumen.alexyakir.com/batch/"

// The plugin window has no web address of its own, so these stand in for it and
// the plugin reads as its own site next to the web ones.
const PLUGIN_HOST = "plugin.figma-3d-tilt"
const PLUGIN_LISTING_URL = "https://www.figma.com/community/plugin/1592501914078287014"

let pluginVisitorId: string | null = null

export function startPluginAnalytics(visitorId: string) {
  if (pluginVisitorId) return
  pluginVisitorId = visitorId
  sendPluginEvent("designer_tilting_layers:plugin_opened")
}

export function sendPluginEvent(event: string, properties?: Record<string, string | number | boolean>) {
  if (!pluginVisitorId) return
  const count = {
    event,
    distinct_id: pluginVisitorId,
    timestamp: new Date().toISOString(),
    properties: {
      ...properties,
      site: "Figma 3D Tilt plugin",
      $host: PLUGIN_HOST,
      $current_url: PLUGIN_LISTING_URL,
      $pathname: "/",
      $raw_user_agent: navigator.userAgent,
      $process_person_profile: false,
      internal_visitor: import.meta.env.MODE === "development",
      automated_browser: navigator.webdriver === true,
    },
  }
  // text/plain keeps this a plain request: Figma's window has no origin, and a
  // JSON one would ask the server for permission first. A lost count is fine.
  void fetch(CAPTURE_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ api_key: POSTHOG_PROJECT_KEY, batch: [count] }),
    keepalive: true,
  }).catch(() => {})
}

export function sendPluginEventForRequest(request: PluginRequest) {
  switch (request.type) {
    case "compute-layers":
      return sendPluginEvent("designer_tilting_layers:layers_tilted")
    case "shatter-layer":
      return sendPluginEvent(
        request.payload.intent === "ungroup"
          ? "designer_tilting_layers:layer_ungrouped"
          : "designer_tilting_layers:layer_removed"
      )
    default:
      return
  }
}
