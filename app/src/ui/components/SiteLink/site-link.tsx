import { compKey } from "./comp-key"
import "./site-link.scss"

// The way out of this plugin and into the rest of the work. Every project
// carries one link home tagged with its own slug, so the site knows who sent a
// reader and keeps that answer on them when they join the list.
const HOME_URL = "https://alexyakir.com/?utm_source=figma-3d-tilt"

export function SiteLink() {
  return (
    <a
      className={compKey}
      href={HOME_URL}
      target="_blank"
      rel="noopener noreferrer"
      // A Figma plugin lives in a sandboxed iframe, where a plain target="_blank"
      // is not guaranteed to reach a browser. window.open is: Shadow Stack's
      // published plugin has opened its way out that way since June. The href
      // stays so the link is still a link — hoverable, readable, copyable.
      onClick={(event) => {
        event.preventDefault()
        window.open(HOME_URL, "_blank", "noopener")
      }}
    >
      alexyakir.com
    </a>
  )
}
