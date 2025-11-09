/**
 * Variable import and caching system
 * Demonstrates pattern for managing design system variables from team libraries
 * 
 * This is a reference implementation - customize for your plugin's needs
 */

// Cache structure: name -> variable data
const cache = new Map<
  string,
  {
    id: string
    name: string
    type: string
  }
>()

// Reverse cache: id -> name (for detection)
const idToNameCache = new Map<string, string>()

/**
 * Initialize local variable cache at startup
 * Silent on success, warns on failure
 */
export async function initializeFigmaVariables(): Promise<void> {
  try {
    const localVars = await figma.variables.getLocalVariablesAsync()
    localVars.forEach((v) => {
      cache.set(v.name, {
        id: v.id,
        name: v.name,
        type: v.resolvedType,
      })
      idToNameCache.set(v.id, v.name)
    })
  } catch (error) {
    console.warn("Failed to initialize variables:", error)
  }
}

/**
 * Get the variable ID to name mapping for detection purposes
 */
export function getVariableIdToNameMap(): Map<string, string> {
  return idToNameCache
}

/**
 * Get variable ID by name, importing from team library if needed
 * Returns null if not found (caller handles fallback)
 */
export async function getOrImportVariableIdByName(name: string): Promise<string | null> {
  // Fast path: check cache
  const cached = cache.get(name)
  if (cached) return cached.id

  // Slow path: search and import from team libraries
  try {
    const collections = await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync()

    // Search all collections for the target variable
    for (const collection of collections) {
      const variables = await figma.teamLibrary.getVariablesInLibraryCollectionAsync(collection.key)

      const target = variables.find((v) => v.name === name)

      if (target) {
        const imported = await figma.variables.importVariableByKeyAsync(target.key)

        cache.set(imported.name, {
          id: imported.id,
          name: imported.name,
          type: imported.resolvedType,
        })
        idToNameCache.set(imported.id, imported.name)

        return imported.id
      }
    }

    return null
  } catch (error) {
    console.warn(`Failed to import variable "${name}":`, error)
    return null
  }
}

/**
 * Resolve the actual color value of a Figma variable
 * Returns RGB color or null if variable not found or wrong type
 */
export async function resolveVariableColorValue(variableName: string): Promise<RGB | null> {
  const variableId = await getOrImportVariableIdByName(variableName)
  if (!variableId) return null

  const variable = await figma.variables.getVariableByIdAsync(variableId)
  if (!variable || variable.resolvedType !== "COLOR") return null

  const modeId = Object.keys(variable.valuesByMode)[0]
  const value = variable.valuesByMode[modeId] as RGBA

  return { r: value.r, g: value.g, b: value.b }
}
