import { compKey } from "./comp-key"
import "./author-credit.scss"

const FOLLOW_URL = "https://x.com/intent/follow?screen_name=alexyakir"

export function AuthorCredit() {
  return (
    <a
      className={compKey}
      href={FOLLOW_URL}
      target="_blank"
      rel="noopener noreferrer"
      // Same reason as the site link beside it: in Figma's sandboxed iframe
      // window.open is the way out that is known to work.
      onClick={(event) => {
        event.preventDefault()
        window.open(FOLLOW_URL, "_blank", "noopener")
      }}
    >
      @alexyakir
    </a>
  )
}
