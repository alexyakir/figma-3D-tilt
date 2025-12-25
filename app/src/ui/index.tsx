import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './components/App/app'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App className="figma-3d-tilt" />
  </StrictMode>,
)
