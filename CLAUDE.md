# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Figma 3D Tilt is a Figma plugin that visualizes flat layer hierarchies as explorable 3D scenes. It transforms 2D design structures into a "topography" where layers appear as textured slabs at different Z-depths, revealing nesting, redundant wrappers, and spatial relationships.

## Essential Commands

### Development
```bash
pnpm dev          # Start both plugin code and UI watchers in parallel
pnpm build        # Build production bundles for both plugin and UI
pnpm typecheck    # Run all TypeScript checks (plugin, app, node)
pnpm lint         # Run ESLint
```

### Individual Build Commands
```bash
# Plugin code (esbuild) - outputs to dist/code.js
pnpm dev:plugin:code    # Watch mode
pnpm build:plugin:code  # Production build

# UI (Vite + React) - outputs to dist/ui.html
pnpm dev:plugin:ui      # Watch mode
pnpm build:plugin:ui    # Production build
```

### TypeScript Checking
```bash
pnpm typecheck:plugin   # Check platform code (uses @figma/plugin-typings)
pnpm typecheck:app      # Check UI/React code
pnpm typecheck:node     # Check build scripts
```

## Architecture

### Dual-Context Environment

The plugin runs in two **completely separate** JavaScript contexts that communicate via `postMessage`:

**Platform (Plugin Sandbox)** - `app/src/platform/`
- Entry point: `app/src/platform/index.ts`
- Has access to Figma API (`figma.currentPage`, `figma.ui`, etc.)
- No DOM access
- Compiled by esbuild to `dist/code.js`
- Referenced in `manifest.json` as `"main": "dist/code.js"`

**UI (Iframe)** - `app/src/ui/`
- Entry point: `app/src/ui/index.tsx`
- React application with Three.js 3D rendering
- No access to Figma API
- Compiled by Vite to single self-contained `dist/ui.html`
- Referenced in `manifest.json` as `"ui": "dist/ui.html"`

### Communication Pattern

All communication is **asynchronous** and **strictly typed** via messages defined in `app/src/shared/messages.ts`:

**UI → Platform Requests:**
- `ui-ready`: UI initialized, request current state
- `compute-layers`: Compute and send full layer tree for visualization
- `select-layer`: Select a layer in Figma canvas (from 3D click)
- `select-layers`: Select multiple layers
- `clear-scene`: Exit visualization
- `shatter-layer`: Ungroup/remove a layer

**Platform → UI Notifications:**
- `figma-selection-changed`: Lightweight notification (just counts, IDs, names)
- `figma-layer-tree`: Heavy notification with full serialized layer tree
- `skin-image`: PNG export of selected layer (used as texture)
- `shatter-result`: Result of ungroup/remove operation

### Serialization Boundary

**CRITICAL:** Figma API objects (SceneNode, etc.) cannot be sent via postMessage. The platform code serializes them to plain `FigmaLayer` objects:

```
Platform (Figma API) → node-mapper.ts → FigmaLayer (plain object) → UI
```

Key files:
- `app/src/platform/figma-api/node-mapper.ts` - Serialization logic
- `app/src/shared/types/figma-layer.ts` - FigmaLayer interface definition

### 3D Terminology

From the project vision (`.cursor/rules/project-rules.mdc`):

- **Slab**: A 3D box representing one Figma node with uniform thickness
- **Skin**: A textured fragment on a slab's front face showing its actual appearance
- **Topography**: The stepped 3D terrain where slabs sit at discrete elevation levels

### Depth Assignment Algorithm

Layers are converted to Z-depth using a sophisticated "paint-order packing" algorithm:

1. **Physical Overlap**: If nodes overlap in 2D, they MUST separate in 3D
2. **Permeability**: Flow-positioned nodes ignore floating absolute subtrees to prevent "staircase effects"
3. **Absolute Barrier**: Absolute nodes float above grounded flow siblings

The depth value is calculated as: `depth = slotIndex * PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS`

## Key Components

### Platform Code (`app/src/platform/`)

**`index.ts`** - Main entry point
- Shows UI iframe
- Initializes selection listener
- Routes incoming messages from UI

**`figma-api/selection-manager.ts`** - Core platform handlers
- `handleUiReady()` - Sends current selection state when UI mounts
- `computeLayerTreeForUI()` - Serializes entire selected layer tree + exports PNG
- `selectFigmaLayerById()` - Selects layer in Figma (from 3D click)
- `shatterFigmaLayer()` - Ungroups or removes a layer
- `initializeSelectionListener()` - Subscribes to Figma selection changes

**`figma-api/node-mapper.ts`** - Serialization
- Converts Figma SceneNode objects to plain FigmaLayer objects
- Computes depth, visible bounds, and other derived properties

### UI Code (`app/src/ui/`)

**`components/App/App.tsx`** - Root React component
- State machine: `idle` → `ready` → `loading` → `visualizing`
- Message routing from platform
- Manages slab spacing (depth scale) and auto-rotate
- Syncs 3D selections with Figma selections

**`components/TiltViewer/`** - 3D scene rendering
- Main component: `tilt-viewer.tsx`
- 12 specialized hooks for Three.js scene management:
  - `useTiltScene()` - Scene, Camera, Renderer setup
  - `useFigmaLayerSlabs()` - Converts FigmaLayer to Three.js meshes
  - `useSkinTexture()` - Loads and applies PNG texture
  - `useTiltCameraAuthority()` - Camera animation and OrbitControls
  - `useSlabFocus()` - Highlights focused layer, dims others
  - `useSlabShatter()` - Animates ungroup/remove operations
  - And more...

**`components/ActionBar/`** - Controls UI
- Visualize button, Clear button
- Slab spacing slider
- Settings menu (glass effect toggle, etc.)

### Shared Code (`app/src/shared/`)

**`types/figma-layer.ts`** - FigmaLayer interface (226 lines)
- Complete serializable representation of a Figma node
- Includes computed properties: depth, visibleBounds, overlappingChildrenIds, etc.

**`messages.ts`** - Message type definitions
- All UI ↔ Platform communication types
- Strictly typed for safety

**`constants.ts`** - Shared constants
- `PAINT_ORDER_DEPTH_SPACING_IN_3D_UNITS` and other depth-related values

## Coding Standards

### Naming Conventions (Non-Negotiable)

**Two Worlds Principle**: Figma-world and Plugin-world are conceptually separate.

- Figma has *selections*, the plugin has *focus*
- Figma has *layers*, the plugin has *slabs*
- Always prefix ambiguous terms: `figmaLayer`, `slabNode`, `uiSelection`

### Component Design Principles

1. **Self-Contained**: Co-locate implementation, types, and styles in component folders
2. **Smart/Dumb Pattern**:
   - Smart components manage "what" to see (loading states, view switching, data fetching)
   - Dumb components manage "how" it looks (3D scene, UI chrome, animations)
3. **Stateless Default**: Push state up; keep local state only for immediate UX feedback
4. **Flat DOM**: Avoid wrappers; pass `className` to components instead of wrapping
5. **Internal Determination**: Never pass props from outside if they can be reliably derived from existing internal data

### Code Philosophy

- **Functional First**: Prefer pure functions, immutability, and declarative patterns
- **Earn Your Abstraction**: Inline logic is fine; extract into helpers only with proven reuse or genuine complexity
- **YAGNI**: Build for current requirements, not hypothetical futures
- **Memoization**: Only for expensive computations or stable references—never by default

### Styling (compKey Pattern)

- Format: `${compKey}-element-modifier` (single dashes only)
- **Idiomatic First**: Follow framework patterns; don't force framework solutions when plain code is simpler
- **Semantic Names**: Name by PURPOSE, not by element type
- AI provides semantic class names; never write styles unless explicitly asked

## Build System

### Dual Build Process

The plugin requires two separate builds:

**Plugin Code:**
- Source: `app/src/platform/index.ts`
- Tool: esbuild (fast, IIFE format)
- Output: `dist/code.js` (single file)
- Config: Inline in package.json scripts

**UI Code:**
- Source: `app/src/ui/index.tsx` + all React components
- Tool: Vite + React plugin + Tailwind + vite-plugin-singlefile
- Output: `dist/ui.html` (self-contained single HTML file)
- Config: `vite.plugin.config.ts`

### TypeScript Configs

Three separate tsconfigs for different contexts:
- `tsconfig.plugin.json` - Platform code (includes `@figma/plugin-typings`)
- `tsconfig.app.json` - React/UI code
- `tsconfig.node.json` - Build scripts

## Important Implementation Notes

### When Working with Platform Code

1. **Never send Figma API objects via postMessage** - Always serialize to plain objects first
2. **Use lightweight notifications when possible** - Don't compute the full layer tree unless user clicks "Visualize"
3. **Validate layer IDs** - Always check if a layer still exists before accessing it (users can delete layers)

### When Working with UI Code

1. **Never try to access Figma API** - It doesn't exist in the iframe context
2. **All Figma interactions go through messages** - Use `postToPlugin()` to communicate
3. **Handle async updates gracefully** - Platform responses are not immediate
4. **Manage Three.js resources** - Always dispose of geometries/materials/textures in cleanup functions

### Performance Considerations

- **Lightweight vs. Heavy updates**: Selection changes send minimal data; full visualization sends complete tree
- **PNG export is expensive**: Only happens when user clicks "Visualize"
- **Three.js scene complexity**: Large designs with hundreds of layers can impact performance

## Common Workflows

### Adding a New Platform Feature

1. Define message types in `app/src/shared/messages.ts`
2. Add handler function in `app/src/platform/figma-api/selection-manager.ts`
3. Route message in `app/src/platform/index.ts`
4. Update UI to send the new message and handle responses

### Adding a New UI Feature

1. Create component in `app/src/ui/components/`
2. Co-locate styles, types, and logic
3. If needs Figma data, request via `postToPlugin()`
4. Update `App.tsx` message handlers if needed

### Modifying 3D Rendering

1. Changes typically go in `app/src/ui/components/TiltViewer/`
2. Use or create specialized hooks for Three.js logic
3. Follow React patterns for resource management (useEffect cleanup)
4. Test with various layer structures (nested, overlapping, absolute positioned)
