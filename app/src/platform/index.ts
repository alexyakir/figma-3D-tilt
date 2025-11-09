import ui from "../../../dist/ui.html"
import {
  initializeFigmaSelectionListener,
  notifyUIOfFigmaSelectionChange,
} from "./figma-api/selection-manager"

// Initialize plugin UI
figma.showUI(ui, { width: 400, height: 300 })

// Initialize Figma selection listener
initializeFigmaSelectionListener()

// Send initial Figma selection state
notifyUIOfFigmaSelectionChange()

// Note: UI currently only receives notifications from platform
// If UI needs to send requests in the future, add message handlers here
