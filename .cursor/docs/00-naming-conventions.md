# Naming Conventions: Avoiding Selection Ambiguity

## The Problem

The word "selection" is ambiguous in a Figma plugin because we have **two separate user interfaces**:

1. **Figma UI** - Designer selects layers in the Figma canvas/layers panel
2. **Plugin UI** - Designer clicks/interacts with 3D surfaces in the plugin

Using "selection" without context creates confusion in code, types, and messages.

## Solution: Context-Specific Terminology

### Figma UI Context (Platform Layer)

**Use "Figma selection" explicitly:**
- ✅ `FigmaSelectionChangedNotification` - Clear this refers to Figma
- ✅ `buildLayerTreeFromFigmaSelection()` - Explicit
- ✅ `onFigmaSelectionChange()` - No ambiguity
- ❌ `SelectionChangedNotification` - Ambiguous
- ❌ `getSelection()` - Which selection?

**What it means:** Layers that the designer has selected in Figma (highlighted in blue in layers panel)

### Plugin UI Context (UI Layer)

**Use "focused" or "highlighted" instead of "selected":**
- ✅ `focusedLayerId: string | null` - Layer clicked in 3D view
- ✅ `highlightedLayer: Layer | null` - Currently highlighted 3D surface
- ✅ `onLayerFocus(layerId: string)` - Callback when 3D surface clicked
- ✅ `focusedMesh: Mesh | null` - Currently highlighted mesh
- ❌ `selectedLayerId` - Ambiguous (selected where? Figma or plugin?)
- ❌ `onLayerSelect()` - Which UI?

**What it means:** The 3D surface that the designer has clicked in the plugin's 3D viewer

### Message Types

**Be explicit about which UI triggered the event:**

```typescript
// Figma → Plugin: Figma selection changed
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: { count: number; types: string[] }
}

// Figma → Plugin: Layer tree built from Figma selection
export type LayerTreeNotification = {
  type: "layer-tree"
  payload: { layers: Layer[]; rootId: string | null }
}

// Plugin → Figma: User focused a layer in plugin UI (maybe sync to Figma)
export type PluginLayerFocusedRequest = {
  type: "plugin-layer-focused"
  payload: { layerId: string }
}
```

### State Variables

**Component state should be radically explicit about origin:**

```typescript
// ✅ Radically explicit naming
const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)  // Plugin UI
const [highlightedMesh, setHighlightedMesh] = useState<Mesh | null>(null)  // Plugin UI
const [figmaLayers, setFigmaLayers] = useState<Layer[]>([])  // From Figma selection

// ⚠️ Less explicit (acceptable but not ideal)
const [layers, setLayers] = useState<Layer[]>([])  // Which layers? From where?

// ❌ Ambiguous naming
const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)  // Which UI?
const [selection, setSelection] = useState([])  // What selection?
```

**Principle**: Even "layers" alone can be ambiguous. Prefer `figmaLayers` to make origin crystal clear.

### Function Names

**Use verbs that specify context, return values that specify origin:**

```typescript
// ✅ Platform functions with explicit return naming
function buildFigmaLayersFromSelection(figmaSelection: readonly SceneNode[]): Layer[]
function onFigmaSelectionChange(): void
function getFigmaSelectedNodes(): readonly SceneNode[]

// ⚠️ Less explicit (acceptable but not ideal)
function buildLayerTreeFromFigmaSelection(figmaSelection: readonly SceneNode[]): Layer[]

// ✅ UI functions
function handleLayerFocusInViewer(layerId: string): void
function highlightMeshInViewer(mesh: Mesh): void
function clearPluginFocus(): void

// ❌ Ambiguous functions
function getSelection()  // From where?
function onSelectionChange()  // Which UI?
function selectLayer()  // In Figma or plugin?
function buildLayers()  // From what? To where?
```

**Principle**: Function names AND variable names should make origin clear. `figmaLayers` > `layers`.

### Comments and Documentation

**Always specify which UI when using "selection":**

```typescript
// ✅ Clear comments
// Listen for Figma selection changes to rebuild layer tree
figma.on('selectionchange', handleFigmaSelectionChange)

// Highlight the focused layer in plugin's 3D viewer
function highlightFocusedLayer(layerId: string) { ... }

// ❌ Ambiguous comments
// Handle selection change  <- Which selection?
// Get selected layer  <- From where?
```

## Quick Reference

| Context | Most Explicit (Preferred) | Acceptable | Avoid |
|---------|---------------------------|------------|-------|
| **Figma UI** | "Figma selection", "Figma selected nodes" | "layers from Figma" | "selection" (alone) |
| **Plugin UI** | "focused layer in viewer", "highlighted layer" | "focused layer" | "selected layer" |
| **State (data)** | `figmaLayers`, `figmaLayersFromSelection` | `layers` | `selection`, `data` |
| **State (focus)** | `focusedLayerId`, `focusedLayerInViewer` | `highlightedLayerId` | `selectedLayerId` |
| **Messages** | `FigmaSelectionChanged`, `FigmaLayerTree` | `LayerTreeFromSelection` | `SelectionChanged` |
| **Functions** | `buildFigmaLayersFromSelection`, `handleLayerFocusInViewer` | `buildLayerTreeFromFigmaSelection` | `onSelectionChange`, `buildLayers` |

**Golden Rule**: When in doubt, add more context. `figmaLayers` > `layers`, `focusedInViewer` > `focused`.

## Examples in Practice

### Message Protocol
```typescript
// ✅ Clear: Figma selection changed
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: { count: number; types: string[] }
}

// ✅ Clear: User focused a layer in plugin 3D viewer
export type LayerFocusedInPluginNotification = {
  type: "layer-focused-in-plugin"
  payload: { layerId: string }
}
```

### Component State
```typescript
// ✅ TiltViewer component
function TiltViewer({ layers }: TiltViewerProps) {
  // Layer currently focused in 3D viewer (clicked by user)
  const [focusedLayerId, setFocusedLayerId] = useState<string | null>(null)
  
  // Mesh corresponding to focused layer
  const [focusedMesh, setFocusedMesh] = useState<Mesh | null>(null)
  
  function handleCanvasClick(event: MouseEvent) {
    const intersectedMesh = raycast(event)
    if (intersectedMesh) {
      const layerId = intersectedMesh.userData.layerId
      setFocusedLayerId(layerId)  // Focus in plugin UI
      setFocusedMesh(intersectedMesh)
    }
  }
}
```

### Selection Manager
```typescript
// ✅ Platform selection manager
export function initializeFigmaSelectionListener() {
  figma.on('selectionchange', () => {
    // Figma selection changed - rebuild layer tree
    const figmaSelectedLayers = figma.currentPage.selection
    const layers = buildLayerTreeFromFigmaSelection(figmaSelectedLayers)
    
    figma.ui.postMessage({
      type: 'layer-tree-from-figma-selection',
      payload: { layers }
    })
  })
}
```

## Apply This Standard

When writing or reviewing code:
1. **Find all uses of "select" or "selection"**
2. **Ask: "Which UI?"**
3. **Add context**: "Figma selection" or "focused in plugin"
4. **Update variable/function names** to be explicit
5. **Add clarifying comments** if context isn't obvious

This prevents confusion for future developers and makes the dual-UI architecture clear.

