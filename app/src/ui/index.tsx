import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './components/App/App'

console.info(
  "🎨 Figma Tilt loaded. Ignore permission warnings above—they come from Figma's iframe sandbox, not this plugin."
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
