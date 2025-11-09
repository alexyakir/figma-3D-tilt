# Phase 1: Foundations - Testing Instructions

## What Was Implemented

Phase 1 establishes the data model foundation for the 3D visualization plugin. The implementation includes:

1. **Type Definitions** (`shared/types/layer.ts`):
   - `Layer` interface representing a Figma layer as serializable data
   - Uses Figma API types (`Rect`, `NodeType`)
   - `DEPTH_STEP` constant (10 units) for z-axis spacing

2. **Layer Mapping** (`platform/figma-api/layer-mapper.ts`):
   - Tree traversal that recursively processes selected layers
   - Depth calculation based on paint order (z = parentDepth + paintOrder × DEPTH_STEP)
   - Bounds extraction with fallback logic
   - Maximum depth limit (15 levels) to prevent performance issues

3. **Message Protocol** (`shared/messages.ts`):
   - `LayerTreeNotification` type for sending layer tree data to UI
   - Updated `PluginNotification` union type

4. **Selection Manager** (`platform/figma-api/selection-manager.ts`):
   - Builds layer tree on selection change
   - Logs tree structure to console for verification
   - Sends layer tree to UI via postMessage

5. **UI Integration** (`ui/App.tsx`):
   - Listens for layer-tree messages
   - Logs received data to console for verification

## How to Test

### Setup
1. Build the plugin: `pnpm run build`
2. Load the plugin in Figma (Plugins → Development → Import plugin from manifest)
3. Open the plugin
4. Open Developer Console (View → Developer Console) to see logs

### Test 1: Simple Frame with Children
**Goal**: Verify basic tree structure and paint order

1. Create a frame in Figma
2. Add 2-3 rectangles inside the frame
3. Name them "Bottom", "Middle", "Top" (from bottom to top in layers panel)
4. Select the frame

**Expected Results**:
- Console shows: "📦 Layer tree built: 4 layers" (frame + 3 rectangles)
- Tree structure displays with correct hierarchy
- `paintOrder` values: Bottom=0, Middle=1, Top=2
- `depth` values increase with paint order (0, 10, 20)
- UI console shows: "🎨 UI received layer tree" with 4 layers

### Test 2: Nested Structure
**Goal**: Verify parent-child relationships and depth calculation

1. Create: Frame > Group > Rectangle
2. Select the frame

**Expected Results**:
- Console shows: "📦 Layer tree built: 3 layers"
- Tree shows proper nesting with indentation
- Each level has increasing depth values
- `parentId` and `childrenIds` arrays are correct

### Test 3: Invisible Layers
**Goal**: Verify invisible layers are excluded

1. Create a frame with 3 rectangles
2. Hide the middle rectangle (toggle visibility)
3. Select the frame

**Expected Results**:
- Console shows: "📦 Layer tree built: 3 layers" (frame + 2 visible rectangles)
- Hidden rectangle is not in the tree
- Paint order still reflects original positions (might have gaps)

### Test 4: Empty Selection
**Goal**: Verify graceful handling of empty selection

1. Deselect all (click on canvas)

**Expected Results**:
- No layer tree message sent
- No errors in console
- Selection count shows 0

### Test 5: Multiple Selected Layers
**Goal**: Verify multiple root layers

1. Create 2 separate frames
2. Select both frames (Cmd/Ctrl + click)

**Expected Results**:
- Console shows combined layer count from both trees
- Each tree maintains its own structure

## Verification Checklist

Based on Phase 1 acceptance criteria:

- [x] Selecting a frame in Figma produces complete layer tree in the model
- [x] Each layer has bounds (x, y, width, height), visibility, and paint order
- [x] Parent-child relationships are preserved exactly as in Figma
- [x] Sibling layers are ordered by their paint order in Figma
- [x] Depth values increase with paint order (later siblings = higher z)
- [x] Model data is serializable and crosses platform/UI boundary cleanly
- [x] Model includes layer type, name, and Figma ID for identification
- [x] Invisible layers are excluded from model
- [x] Message protocol delivers complete tree structure to UI

## Console Output Example

**Platform Console** (Figma Developer Console):
```
📦 Layer tree built: 4 layers
─────────────────────────────────────────
└─ MyFrame [FRAME] (order: 0, depth: 0, bounds: 200×200)
   ├─ Bottom [RECTANGLE] (order: 0, depth: 0, bounds: 100×50)
   ├─ Middle [RECTANGLE] (order: 1, depth: 10, bounds: 100×50)
   └─ Top [RECTANGLE] (order: 2, depth: 20, bounds: 100×50)
─────────────────────────────────────────
```

**UI Console** (Plugin iframe):
```
🎨 UI received layer tree: {
  layerCount: 4,
  rootId: "123:456",
  layers: [
    { id: "123:456", name: "MyFrame", type: "FRAME", depth: 0, ... },
    { id: "123:457", name: "Bottom", type: "RECTANGLE", depth: 0, ... },
    { id: "123:458", name: "Middle", type: "RECTANGLE", depth: 10, ... },
    { id: "123:459", name: "Top", type: "RECTANGLE", depth: 20, ... }
  ]
}
```

## Known Limitations

1. **Maximum Depth**: Tree traversal stops at 15 levels (logged as warning)
2. **Missing Bounds**: Layers without bounds are skipped (logged as warning)
3. **Large Selections**: Very large trees (1000+ layers) may have performance impact

## What's Next

Phase 2 (MVP View) will consume this layer tree data to:
- Create Three.js scene with 3D geometry
- Position layers based on bounds and depth values
- Render visual representation of layer hierarchy
- Implement basic camera controls

The data model is now ready as the single source of truth for 3D visualization.

