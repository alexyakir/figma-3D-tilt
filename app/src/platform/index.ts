import ui from "../../../dist/ui.html"
import {
  initializeFigmaCanvasSelectionListener,
  notifyUIOfFigmaCanvasSelectionChange,
} from "./figma-api/selection-manager"

// Initialize plugin UI
figma.showUI(ui, { width: 800, height: 800 })

// Initialize Figma selection listener
initializeFigmaCanvasSelectionListener()

// Send initial Figma selection state
notifyUIOfFigmaCanvasSelectionChange()

// Note: UI currently only receives notifications from platform
// If UI needs to send requests in the future, add message handlers here
