import type { SelectionChangedNotification } from "../../shared/messages"

export async function notifyUIOfSelectionChange() {
  const selection = figma.currentPage.selection

  figma.ui.postMessage({
    type: "selection-changed",
    payload: {
      count: selection.length,
      types: selection.map((node) => node.type),
    },
  } as SelectionChangedNotification)
}

export function initializeSelectionChangeListener() {
  figma.on("selectionchange", async () => {
    await notifyUIOfSelectionChange()
  })
}
