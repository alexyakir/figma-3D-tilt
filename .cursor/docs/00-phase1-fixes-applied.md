# Phase 1 Implementation Fixes Applied

## Problem: Ambiguous Terminology

The initial Phase 1 implementation had ambiguous naming that didn't distinguish between:
1. **Figma UI** - Where designers select layers in Figma's layers panel/canvas
2. **Plugin UI** - Where designers will click on 3D surfaces in the viewer

This created confusion about what "selection" and "layers" referred to.

## Solution: Radical Explicitness

Applied the principle: **When in doubt, add more context**.

### Files Updated

#### 1. `app/src/shared/messages.ts`
**Before:**
```typescript
export type SelectionChangedNotification = {
  type: "selection-changed"
  payload: { count: number; types: string[] }
}

export type LayerTreeNotification = {
  type: "layer-tree"
  payload: { layers: Layer[]; rootId: string | null }
}
```

**After:**
```typescript
export type FigmaSelectionChangedNotification = {
  type: "figma-selection-changed"
  payload: { count: number; types: string[] }
}

export type FigmaLayerTreeNotification = {
  type: "figma-layer-tree"
  payload: { figmaLayers: Layer[]; rootId: string | null }
}
```

**Why:** Message types now explicitly state they come from Figma UI. Payload uses `figmaLayers` instead of ambiguous `layers`.

---

#### 2. `app/src/platform/figma-api/selection-manager.ts`

**Before:**
```typescript
export async function notifyUIOfSelectionChange() {
  const selection = figma.currentPage.selection
  
  const layers = buildLayerTreesFromSelection(selection)
  logLayerTree(layers)
  
  figma.ui.postMessage({
    type: "layer-tree",
    payload: { layers, rootId },
  })
}

export function initializeSelectionChangeListener() {
  figma.on("selectionchange", notifyUIOfSelectionChange)
}
```

**After:**
```typescript
export async function notifyUIOfFigmaSelectionChange() {
  const figmaSelection = figma.currentPage.selection
  
  const figmaLayers = buildLayerTreesFromSelection(figmaSelection)
  logFigmaLayerTree(figmaLayers)
  
  // Notify UI that Figma selection changed
  figma.ui.postMessage({
    type: "figma-layer-tree",
    payload: { figmaLayers, rootId },
  })
}

export function initializeFigmaSelectionListener() {
  figma.on("selectionchange", notifyUIOfFigmaSelectionChange)
}
```

**Why:** 
- Function names explicitly mention "Figma"
- Variables use `figmaSelection` and `figmaLayers` instead of ambiguous `selection`/`layers`
- Console logs clarify "Figma selection" context
- Comments explain which UI is involved

---

#### 3. `app/src/platform/index.ts`

**Before:**
```typescript
initializeSelectionChangeListener()
notifyUIOfSelectionChange()
```

**After:**
```typescript
// Initialize Figma selection listener
initializeFigmaSelectionListener()

// Send initial Figma selection state
notifyUIOfFigmaSelectionChange()
```

**Why:** Function calls and comments clarify these track Figma UI selections, not plugin UI interactions.

---

#### 4. `app/src/ui/App.tsx`

**Before:**
```typescript
const [selectionCount, setSelectionCount] = useState(0)
const [selectionTypes, setSelectionTypes] = useState<string[]>([])

const handleMessage = (event: MessageEvent) => {
  if (msg?.type === "selection-changed") {
    const notification = msg as SelectionChangedNotification
    setSelectionCount(notification.payload.count)
    setSelectionTypes(notification.payload.types)
  }
  
  if (msg?.type === "layer-tree") {
    const notification = msg as LayerTreeNotification
    console.log("UI received layer tree:", {
      layers: notification.payload.layers,
    })
  }
}

<HelloWorld selectionCount={selectionCount} selectionTypes={selectionTypes} />
```

**After:**
```typescript
const [figmaSelectionCount, setFigmaSelectionCount] = useState(0)
const [figmaSelectionTypes, setFigmaSelectionTypes] = useState<string[]>([])

const handleMessage = (event: MessageEvent) => {
  // Handle Figma selection change notification (from Figma UI)
  if (msg?.type === "figma-selection-changed") {
    const notification = msg as FigmaSelectionChangedNotification
    setFigmaSelectionCount(notification.payload.count)
    setFigmaSelectionTypes(notification.payload.types)
  }
  
  // Handle Figma layer tree notification (built from Figma selection)
  if (msg?.type === "figma-layer-tree") {
    const notification = msg as FigmaLayerTreeNotification
    const figmaLayers = notification.payload.figmaLayers
    
    console.log("UI received Figma layer tree:", {
      figmaLayers,
    })
  }
}

<HelloWorld 
  figmaSelectionCount={figmaSelectionCount} 
  figmaSelectionTypes={figmaSelectionTypes} 
/>
```

**Why:**
- State variables prefixed with `figma` to show origin
- Comments clarify which UI each message comes from
- Extract `figmaLayers` explicitly from payload
- Props passed to HelloWorld are explicitly named

---

#### 5. `app/src/ui/components/HelloWorld/hello-world.types.ts`

**Before:**
```typescript
export interface HelloWorldProps {
  selectionCount: number
  selectionTypes: string[]
}
```

**After:**
```typescript
export interface HelloWorldProps {
  figmaSelectionCount: number  // Count of layers selected in Figma UI
  figmaSelectionTypes: string[]  // Types of layers selected in Figma UI
}
```

**Why:** Props explicitly indicate they represent Figma UI state, with comments for clarity.

---

#### 6. `app/src/ui/components/HelloWorld/hello-world.tsx`

**Before:**
```typescript
export function HelloWorld({ selectionCount, selectionTypes }: HelloWorldProps) {
  return (
    <div>
      <p>Selection: {selectionCount} items</p>
      <p>Types: {selectionTypes.join(", ")}</p>
      <Button onClick={handleGetInfo}>Get Selection</Button>
    </div>
  )
}
```

**After:**
```typescript
export function HelloWorld({ figmaSelectionCount, figmaSelectionTypes }: HelloWorldProps) {
  return (
    <div>
      <p>Figma selection: {figmaSelectionCount} items</p>
      <p>Types: {figmaSelectionTypes.join(", ")}</p>
      <Button onClick={handleGetInfo}>Get Figma Selection</Button>
    </div>
  )
}
```

**Why:** 
- Props destructured with explicit `figma` prefix
- UI text says "Figma selection" not ambiguous "Selection"
- Button label clarifies action targets Figma selection

---

## New Documentation Created

### `00-naming-conventions.md`
Comprehensive guide explaining:
- The dual-UI problem (Figma vs Plugin)
- Explicit naming rules
- `figmaLayers` > `layers`
- `focusedLayerId` > `selectedLayerId` (for plugin UI)
- Message type naming conventions
- Function naming patterns
- Quick reference table

### All 5 Phase Plans Updated
Every phase plan now uses:
- `figmaLayers` instead of `layers`
- `figmaSelection` instead of `selection`
- `focusedLayerId` for plugin UI interactions
- Explicit context in all descriptions

---

## Naming Principles Applied

### Golden Rule
**When in doubt, add more context. `figmaLayers` > `layers`, `focusedInViewer` > `focused`.**

### Before and After Examples

| Context | Before (Ambiguous) | After (Explicit) |
|---------|-------------------|------------------|
| **Data from Figma** | `layers` | `figmaLayers` or `figmaLayersFromSelection` |
| **Figma UI state** | `selection` | `figmaSelection` |
| **Plugin UI state** | `selectedLayerId` | `focusedLayerId` or `focusedLayerInViewer` |
| **Message types** | `SelectionChanged` | `FigmaSelectionChangedNotification` |
| **Functions** | `notifyUIOfSelectionChange()` | `notifyUIOfFigmaSelectionChange()` |
| **Console logs** | `"Layer tree built"` | `"Figma layer tree built from Figma selection"` |

---

## Impact

✅ **No more ambiguity** about which UI is involved  
✅ **Self-documenting code** - variables explain their origin  
✅ **Easier onboarding** - new developers understand context immediately  
✅ **Future-proof** - when plugin UI adds interaction, no naming collision  
✅ **Consistent** - same principle applied across all files and plans  

---

## Next Steps for Future Phases

When implementing Phase 2+:
1. Always use `figmaLayers` when data comes from Figma selection
2. Use `focusedLayerId` when tracking which layer user clicked in 3D viewer
3. Add comments clarifying UI context when not obvious
4. Consult `00-naming-conventions.md` when unsure
5. Run cleanup-protocol.mdc to ensure consistency

**Remember:** Plugin will have TWO separate interaction models:
- **Figma selection** (in Figma UI) → determines what to render
- **Layer focus** (in plugin UI) → highlights for inspection

These must never be confused in code, types, or documentation.

