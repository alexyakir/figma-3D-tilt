import { sendPluginEvent } from "../../analytics/plugin-analytics"
import { compKey } from "./comp-key"
import "./next-tool-link.scss"

// The one way out of this plugin, and into the next tool someone who has just
// taken a file apart is likely to want. Shadow Stack is the other half of the
// same question: this plugin shows where a layer stands, that one gives the
// standing layers their shadows.
//
// The rail says it the way one maker tells you about the other thing they
// made, not the way a site sells you something. The link carries this plugin's
// slug, which the far side can read because it lands on our own site.
//
// This is chrome, not a control: it hugs the iframe's edge rather than joining
// the bar, so the bar stays a list of things you do to the scene.
const NEXT_TOOL_URL = "https://shadowstack.alexyakir.com/?utm_source=figma-3d-tilt"

export function NextToolLink() {
  return (
    <a
      className={compKey}
      href={NEXT_TOOL_URL}
      target="_blank"
      rel="noopener noreferrer"
      // A Figma plugin lives in a sandboxed iframe, where a plain target="_blank"
      // is not guaranteed to reach a browser. window.open is: Shadow Stack's
      // published plugin has opened its way out that way since June. The href
      // stays so the link is still a link — hoverable, readable, copyable.
      onClick={(event) => {
        event.preventDefault()
        sendPluginEvent("designer_moving_on:next_tool_opened")
        window.open(NEXT_TOOL_URL, "_blank", "noopener")
      }}
    >
      Try our new plugin, Shadow Stack
    </a>
  )
}
