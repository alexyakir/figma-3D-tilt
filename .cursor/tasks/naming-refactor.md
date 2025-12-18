# Naming Refactor Assignment

## Context

This codebase follows strict naming conventions defined in `.cursor/rules/naming.mdc`. A deep clean audit identified naming violations that need to be corrected to align with the established rules.

## Governing Rule

From `naming.mdc`:

> **Rule 2: "Layer" is allowed only when qualified by context**
> - Avoid "node" by itself; it's too generic in this repo.
> - If you use "layer", it must be coupled with the domain: `figmaLayer…`, `slabLayer…`, `viewerLayer…`, etc. Never `layer`, `layers`, `layerId` alone.

> **Rule 5: Always specify context in names**
> - **Figma/platform concepts**: `figma*` (selection, node IDs, bounds in Figma space)
> - **Three.js concepts**: `threeJS*` (scene, camera, mesh, bounds in Three.js space)
> - **Plugin/UI state**: `ui*` or `plugin*` (iframe state, view state, focus state)

---

## Renames Required

### Category 0: File Renames (Do First)

File names must also follow the naming rules. Rename files BEFORE updating their contents.

| Current Path | Rename To | Reason |
|-------------|-----------|--------|
| `app/src/ui/constants/layer-spacing.ts` | `slab-spacing.ts` | Controls slab spacing in 3D, not Figma layer spacing |
| `app/src/ui/components/TiltViewer/use-layer-slabs.ts` | `use-figma-layer-slabs.ts` | Qualifies "layer" with domain (Figma layers → slabs) |
| `app/src/ui/components/TiltViewer/use-layer-focus.ts` | `use-slab-focus.ts` | Focuses slabs in viewer, not Figma layers |

**Execution:**
```bash
# Rename files first
cd app/src/ui

# Constants
git mv constants/layer-spacing.ts constants/slab-spacing.ts

# TiltViewer hooks
git mv components/TiltViewer/use-layer-slabs.ts components/TiltViewer/use-figma-layer-slabs.ts
git mv components/TiltViewer/use-layer-focus.ts components/TiltViewer/use-slab-focus.ts
```

**Update imports after rename:**
- All imports of `./constants/layer-spacing` → `./constants/slab-spacing`
- All imports of `./use-layer-slabs` → `./use-figma-layer-slabs`
- All imports of `./use-layer-focus` → `./use-slab-focus`

---

### Category 1: `layers` → `figmaLayers`

The `layers` prop/variable holds `FigmaLayer[]` data. Rename to `figmaLayers` for clarity.

> **Note:** File paths below reflect names AFTER Category 0 renames.

| File | Current | Rename To |
|------|---------|-----------|
| `app/src/ui/App.tsx` | `figmaLayers` state | ✅ Already correct |
| `app/src/ui/App.tsx` | `layers` in message handler | `figmaLayers` |
| `app/src/ui/components/TiltViewer/tilt-viewer.tsx` | `layers` prop | `figmaLayers` |
| `app/src/ui/components/TiltViewer/tilt-viewer.types.ts` | `layers: FigmaLayer[]` | `figmaLayers` |
| `app/src/ui/components/TiltViewer/use-figma-layer-slabs.ts` | `layers` param | `figmaLayers` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `layers` param | `figmaLayers` |
| `app/src/ui/utils/figma-to-3d-coordinates.ts` | `layers` param in functions | `figmaLayers` |

### Category 2: `layerId` → `figmaLayerId`

Layer IDs always refer to Figma node IDs. Add the `figma` prefix.

| File | Current | Rename To |
|------|---------|-----------|
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `layerId` | `figmaLayerId` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `hoveredLayerId` | `hoveredFigmaLayerId` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `nextLayerId` | `nextFigmaLayerId` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `newHoveredId` | `newHoveredFigmaLayerId` |
| `app/src/ui/components/TiltViewer/use-figma-layer-slabs.ts` | `layerId` in forEach | `figmaLayerId` |
| `app/src/ui/components/TiltViewer/tilt-viewer.types.ts` | `layerId` in `LayerMeshUserData` | `figmaLayerId` |

### Category 3: `layerIdToMeshMap` → `figmaLayerIdToSlabMeshMap`

This map connects Figma layer IDs to Three.js mesh pairs (slabs). Both domains should be explicit.

| File | Current | Rename To |
|------|---------|-----------|
| `app/src/ui/components/TiltViewer/tilt-viewer.tsx` | `layerIdToMeshMap` | `figmaLayerIdToSlabMeshMap` |
| `app/src/ui/components/TiltViewer/use-figma-layer-slabs.ts` | `layerIdToMeshMap` param | `figmaLayerIdToSlabMeshMap` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `layerIdToMeshMap` param | `figmaLayerIdToSlabMeshMap` |
| `app/src/ui/components/TiltViewer/use-front-projection.ts` | `layerIdToMeshMap` param | `figmaLayerIdToSlabMeshMap` |
| `app/src/ui/components/TiltViewer/use-slab-shatter.ts` | `layerIdToMeshMap` param | `figmaLayerIdToSlabMeshMap` |

### Category 4: `layerSpacingScale` → `slabSpacingScale`

This controls the Z-spacing of 3D slabs, not Figma layers. Use `slab` context.

| File | Current | Rename To |
|------|---------|-----------|
| `app/src/ui/App.tsx` | `layerSpacingScale` state | `slabSpacingScale` |
| `app/src/ui/App.tsx` | `handleLayerSpacingChange` | `handleSlabSpacingChange` |
| `app/src/ui/components/ActionBar/action-bar.tsx` | `layerSpacingScale` prop | `slabSpacingScale` |
| `app/src/ui/components/ActionBar/action-bar.types.ts` | `layerSpacingScale` | `slabSpacingScale` |
| `app/src/ui/components/ActionBar/action-bar.types.ts` | `onLayerSpacingChange` | `onSlabSpacingChange` |
| `app/src/ui/components/TiltViewer/tilt-viewer.tsx` | `layerSpacingScale` prop | `slabSpacingScale` |
| `app/src/ui/components/TiltViewer/tilt-viewer.types.ts` | `layerSpacingScale` | `slabSpacingScale` |
| `app/src/ui/components/TiltViewer/use-figma-layer-slabs.ts` | `layerSpacingScale` param | `slabSpacingScale` |
| `app/src/ui/constants/slab-spacing.ts` | `LAYER_SPACING_SLIDER` | `SLAB_SPACING_SLIDER` |
| `app/src/ui/constants/slab-spacing.ts` | `DEFAULT_LAYER_SPACING_SCALE` | `DEFAULT_SLAB_SPACING_SCALE` |

### Category 5: Focus/Selection clarification

The `focusedLayerId` in TiltViewer refers to Figma layer focus. Ensure consistency.

| File | Current | Rename To |
|------|---------|-----------|
| `app/src/ui/components/TiltViewer/tilt-viewer.tsx` | `focusedLayerId` prop | `focusedFigmaLayerId` |
| `app/src/ui/components/TiltViewer/tilt-viewer.types.ts` | `focusedLayerId` | `focusedFigmaLayerId` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `focusedLayerId` state | `focusedFigmaLayerId` |
| `app/src/ui/components/TiltViewer/use-slab-focus.ts` | `externalFocusedLayerId` | `externalFocusedFigmaLayerId` |

---

## Execution Strategy

1. **Category 0 first** - Rename files and update all imports before any symbol renames
2. **Start with types** - Update interface definitions first so TypeScript catches all usages
3. **Use IDE rename** - Use "Rename Symbol" (F2) for safe refactoring where possible
4. **Grep for stragglers** - After each category, grep for the old name to catch strings/comments
5. **Run verification after each category**:
   ```bash
   pnpm typecheck && pnpm lint && pnpm build
   ```

## Files in Scope

```
app/src/ui/
├── App.tsx
├── components/
│   ├── ActionBar/
│   │   ├── action-bar.tsx
│   │   └── action-bar.types.ts
│   └── TiltViewer/
│       ├── tilt-viewer.tsx
│       ├── tilt-viewer.types.ts
│       ├── use-figma-layer-slabs.ts  ← renamed from use-layer-slabs.ts
│       ├── use-slab-focus.ts         ← renamed from use-layer-focus.ts
│       ├── use-front-projection.ts
│       └── use-slab-shatter.ts
├── constants/
│   └── slab-spacing.ts               ← renamed from layer-spacing.ts
└── utils/
    └── figma-to-3d-coordinates.ts
```

## Verification

After completing all renames:

```bash
# Type safety
pnpm typecheck

# Lint (no warnings)
pnpm lint

# Build succeeds
pnpm build

# Grep for orphaned old names (should return nothing)
grep -r "layerIdToMeshMap\|[^a]layers[^G]\|layerSpacingScale" app/src/ui --include="*.ts" --include="*.tsx"
```

## Notes

- Do NOT rename `FigmaLayer` type - it's already correctly prefixed
- Do NOT rename platform code - only UI code is in scope
- File renames in Category 0 MUST be done first, then update all imports before proceeding
- After file renames, run `pnpm typecheck` to catch any broken imports

