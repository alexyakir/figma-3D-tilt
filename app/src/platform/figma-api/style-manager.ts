/**
 * Effect style import and caching system
 * Demonstrates pattern for managing styles from team libraries
 * 
 * This is a reference implementation - customize for your plugin's needs
 */

// Cache: styleKey → styleId
const cache = new Map<string, string>()

/**
 * Initialize effect style cache at startup
 * Import styles by their Figma style keys
 */
export async function initializeFigmaEffectStyles(): Promise<void> {
  try {
    // Example: Import specific styles by key
    // Replace with your plugin's style keys
    const styleKeys: string[] = [
      // Add your Figma style keys here
      // Example: "a1b2c3d4e5f6g7h8i9j0"
    ]
    
    let successCount = 0
    
    for (const key of styleKeys) {
      try {
        const imported = await figma.importStyleByKeyAsync(key)
        cache.set(imported.key, imported.id)
        successCount++
      } catch (error) {
        console.warn(`Failed to import style: ${error}`)
      }
    }
    
    if (successCount === 0 && styleKeys.length > 0) {
      console.warn('No styles imported. Check that required libraries are enabled.')
    }
  } catch (error) {
    console.warn('Failed to initialize effect styles:', error)
  }
}

/**
 * Get effect style ID by key, importing from team library if needed
 * Returns null if not found (caller handles fallback)
 */
export async function getOrImportEffectStyleByKey(
  styleKey: string
): Promise<string | null> {
  const cached = cache.get(styleKey)
  if (cached) return cached
  
  try {
    const imported = await figma.importStyleByKeyAsync(styleKey)
    cache.set(imported.key, imported.id)
    return imported.id
  } catch (error) {
    // Style import failed, caller will use fallback
    void error
    return null
  }
}
