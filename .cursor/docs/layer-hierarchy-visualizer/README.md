# Layer Hierarchy Visualizer Documentation

## 📖 Documentation Order

**Read these documents in this exact order:**

1. **[NAMING-NON-NEGOTIABLES.md](./NAMING-NON-NEGOTIABLES.md)** ⚠️ **START HERE**
   - Absolute rules learned from painful experience
   - Must read before writing any code
   - Quick reference for naming patterns

2. **[LESSONS-LEARNED.md](./LESSONS-LEARNED.md)** ⚠️ **PHASE 2 BUGS & FIXES**
   - 8 critical bugs encountered and fixed
   - Prevention strategies for each
   - Mandatory reading before ANY new phase

3. **[02-mvp-view-plan-v2.md](./upcoming/02-mvp-view-plan-v2.md)**
   - Complete Phase 2 implementation plan
   - Includes all non-negotiables + lessons learned
   - Step-by-step implementation checklist

4. **[02-mvp-view-plan.md](./upcoming/02-mvp-view-plan.md)** *(outdated)*
   - Original plan (kept for historical reference)
   - Contains terminology mistakes
   - Do NOT use for implementation

---

## 🚨 Critical Lessons Learned

During Phase 2 implementation, we made several critical mistakes that cost hours of refactoring:

### ❌ **What We Did Wrong**

1. **Used "layer" terminology** instead of Figma's "node"
2. **Duplicated Figma's types** (Rect, NodeType) instead of using what exists
3. **Used short, ambiguous names** (NodeModel, nodes, selectedId)
4. **Didn't specify context** in function names

### ✅ **What We Fixed**

1. **Use "node" exclusively** - matches Figma's terminology
2. **Use Figma's types directly** - no duplication
3. **Ultra-explicit naming** - SerializableFigmaNode, not NodeModel
4. **Always specify context** - convertFigmaCoordsToThreeJS(), not toThree()

---

## 📋 Quick Reference

### Core Type
```typescript
// ✅ CORRECT
interface SerializableFigmaNode {
  id: string
  name: string
  type: string              // From Figma node.type
  bounds: {                 // Matches Figma Rect exactly
    x: number
    y: number
    width: number
    height: number
  }
  visible: boolean
  parentId: string | null
  childrenIds: string[]
  paintOrder: number
  depth: number
}
```

### Message Type
```typescript
// ✅ CORRECT
type SerializableFigmaNodesNotification = {
  type: "serializable-figma-nodes"
  payload: { 
    nodes: SerializableFigmaNode[]
    rootId: string | null 
  }
}
```

### Key Functions
```typescript
// Platform (Figma API → Serializable data)
buildFigmaNodeTree(rootNode: SceneNode): SerializableFigmaNode[]
buildSerializableFigmaNodesFromSelection(selection): SerializableFigmaNode[]

// UI (Figma data → Three.js visualization)
calculateThreeJSSceneBounds(figmaNodes): ThreeJSSceneBounds
convertFigmaCoordsToThreeJS(x, y, z, center): Vector3
createThreeJSMeshFromFigmaNode(figmaNode, center): Mesh
```

### Two Separate Concepts
```typescript
// Figma Selection (in Figma UI) - received from Figma API
const figmaSelection: readonly SceneNode[]

// Plugin Focus (in plugin 3D viewer) - user clicks a mesh
const focusedFigmaNodeId: string | null
function onFocusedFigmaNodeChange(figmaNodeId: string | null)
```

---

## 🎯 Implementation Status

- [x] **Phase 1: Foundation** (node model, message protocol) ✅ **COMPLETE**
- [x] **Phase 2: MVP View** (Three.js visualization) ✅ **COMPLETE**
  - [x] Type refactoring (Layer → FigmaCanvasLayerSnapshot)
  - [x] Function naming cleanup
  - [x] Complete Three.js implementation
  - [x] Camera positioning fix
  - [x] Canvas persistence fix
  - [x] Smart/Dumb separation
  - [x] Dev GUI for real-time tweaking
  - [x] All tests passing
- [ ] Phase 3: Usability (isolation, transparency) ← **Next**
- [ ] Phase 4: Insights (analysis, metrics)
- [ ] Phase 5: Performance (optimization)

---

## 🔗 File Locations

### Types & Messages
- `app/src/shared/types/serializable-figma-node.ts`
- `app/src/shared/messages.ts`

### Platform (Figma API)
- `app/src/platform/figma-api/node-mapper.ts`
- `app/src/platform/figma-api/selection-manager.ts`

### UI (Three.js)
- `app/src/ui/components/TiltViewer/tilt-viewer.tsx`
- `app/src/ui/utils/scene-utils.ts`
- `app/src/ui/utils/dev-settings.ts`
- `app/src/ui/App.tsx`

---

## ⚙️ Verification Commands

```bash
# Type checking (must pass)
pnpm typecheck

# Linting (must pass with zero warnings)
pnpm lint

# Build (must succeed)
pnpm build

# Development
pnpm dev
```

---

## 📚 Additional Resources

- Figma Plugin API: https://www.figma.com/plugin-docs/
- Three.js Documentation: https://threejs.org/docs/
- lil-gui (dev settings): https://lil-gui.georgealways.com/

---

## 🤝 Contributing

Before writing any code:

1. Read [NAMING-NON-NEGOTIABLES.md](./NAMING-NON-NEGOTIABLES.md) completely
2. Follow all naming rules without exception
3. When in doubt, be more explicit, not less
4. Run `pnpm typecheck && pnpm lint` before committing

**Remember**: Short names save typing but cost understanding. Always choose clarity over brevity.
