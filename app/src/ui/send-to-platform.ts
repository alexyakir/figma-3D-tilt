import type { PluginRequest, PluginResponse } from "@/shared/messages"

/**
 * Send a message from UI to Platform and wait for response
 * Wraps the postMessage API with a Promise-based interface for easier async/await usage
 * 
 * @example
 * const response = await sendToPlugin({ type: "get-selection-info" })
 * if (response.type === "ok") {
 *   console.log(response.data)
 * }
 */
export function sendToPlugin<T extends PluginRequest>(message: T): Promise<PluginResponse> {
  return new Promise((resolve) => {
    function onMessage(event: MessageEvent) {
      const data = event.data?.pluginMessage as PluginResponse | undefined
      if (!data) return
      window.removeEventListener("message", onMessage)
      resolve(data)
    }

    window.addEventListener("message", onMessage)
    parent.postMessage({ pluginMessage: message }, "*")
  })
}
