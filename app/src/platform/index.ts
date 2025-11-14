import ui from "../../../dist/ui.html"
import {
  initializeSelectionListener,
  notifyUIOfSelectionChange,
} from "./figma-api/selection-manager"

// Initialize plugin UI
figma.showUI(ui, { width: 1200, height: 800 })

// Initialize Figma selection listener
initializeSelectionListener()

// Send initial selection state to UI
notifyUIOfSelectionChange()

// Note: UI currently only receives notifications from platform
// If UI needs to send requests in the future, add message handlers here
