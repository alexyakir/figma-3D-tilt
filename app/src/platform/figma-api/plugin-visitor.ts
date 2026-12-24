import type { PluginVisitorNotification } from "../../shared/messages"

const STORAGE_KEY_PLUGIN_VISITOR_ID = "analytics.pluginVisitorId"

function createAnonymousVisitorId(): string {
  const randomHex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0")
  return `tilt-${randomHex()}${randomHex()}-${randomHex()}-${randomHex()}-${randomHex()}${randomHex()}${randomHex()}`
}

async function getPluginVisitorId(): Promise<string> {
  const storedVisitorId = await figma.clientStorage.getAsync(STORAGE_KEY_PLUGIN_VISITOR_ID)
  if (typeof storedVisitorId === "string" && storedVisitorId.length > 0) {
    return storedVisitorId
  }
  const freshVisitorId = createAnonymousVisitorId()
  await figma.clientStorage.setAsync(STORAGE_KEY_PLUGIN_VISITOR_ID, freshVisitorId)
  return freshVisitorId
}

// The id lives in this person's own plugin storage, so they count once without
// the plugin ever learning who they are.
export async function sendPluginVisitorToUI() {
  try {
    const visitorId = await getPluginVisitorId()
    figma.ui.postMessage({
      type: "plugin-visitor",
      payload: { visitorId },
    } as PluginVisitorNotification)
  } catch (error) {
    console.warn("Plugin visitor id unavailable:", error)
  }
}
