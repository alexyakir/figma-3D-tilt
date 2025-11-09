// Request from UI → Platform
export type GetSelectionInfoRequest = { type: "get-selection-info" }
export type ShowNotificationRequest = {
  type: "show-notification"
  payload: { message: string }
}

export type PluginRequest = GetSelectionInfoRequest | ShowNotificationRequest

// Response from Platform → UI
export type PluginOk = { type: "ok"; requestType: string; data?: unknown }
export type PluginError = { type: "error"; requestType?: string; error: string }
export type PluginResponse = PluginOk | PluginError

// Notifications from Platform → UI
export type SelectionChangedNotification = {
  type: "selection-changed"
  payload: { count: number; types: string[] }
}
export type PluginNotification = SelectionChangedNotification
