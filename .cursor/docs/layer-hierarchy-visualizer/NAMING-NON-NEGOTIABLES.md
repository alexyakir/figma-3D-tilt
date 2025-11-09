# NON-NEGOTIABLE NAMING RULES

> **Read this FIRST before writing any code. These rules are absolute.**

---

## 🚫 RULE #1: NEVER USE "LAYER" 

**Figma calls them NODES. We call them NODES.**

| ❌ WRONG | ✅ CORRECT |
|---------|-----------|
| `Layer` | `SerializableFigmaNode` |
| `layers` | `figmaNodes` |
| `layerId` | `figmaNodeId` |
| `LayerModel` | `SerializableFigmaNode` |
| `buildLayerTree()` | `buildFigmaNodeTree()` |

**Why**: Figma's API uses "node" (SceneNode, FrameNode, GroupNode). Using "layer" creates a parallel vocabulary that causes confusion.

---

## 🚫 RULE #2: NEVER DUPLICATE FIGMA'S TYPES

**Use what Figma provides. Don't reinvent the wheel.**

```typescript
// ❌ WRONG - duplicating Figma's types
export type NodeType = "FRAME" | "GROUP" | "RECTANGLE" | ...
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

// ✅ CORRECT - use Figma's types directly
// Figma node.type is already a string
// Figma node.absoluteBoundingBox is already { x, y, width, height }

export interface SerializableFigmaNode {
  id: string
  name: string
  type: string  // ← Figma's node.type value
  bounds: {     // ← Matches Figma's Rect exactly
    x: number
    y: number
    width: number
    height: number
  }
  // ... rest
}
```

**Why**: You're creating maintenance burden and type mismatches. Figma's types work perfectly.

---

## 🚫 RULE #3: ULTRA-EXPLICIT NAMING

**Every name must scream what it represents. No guessing.**

| ❌ WRONG (ambiguous) | ✅ CORRECT (explicit) |
|---------------------|----------------------|
| `NodeModel` | `SerializableFigmaNode` |
| `nodes` | `figmaNodes` |
| `selectedId` | `focusedFigmaNodeId` |
| `bounds` | `threeJSSceneBounds` |
| `createMesh()` | `createThreeJSMeshFromFigmaNode()` |
| `toThree()` | `convertFigmaCoordsToThreeJS()` |
| `getBounds()` | `calculateThreeJSSceneBounds()` |
| `DEPTH_STEP` | `DEPTH_STEP_IN_3D_UNITS` |

**Why**: In a plugin with Figma API + Three.js + Browser DOM, "node" is too ambiguous. Which node? Figma node? Three.js object? DOM node? Be explicit.

---

## 🚫 RULE #4: ALWAYS SPECIFY CONTEXT

**Prefix names with their system/context.**

### Figma Context (Platform)
```typescript
const figmaNode: SerializableFigmaNode
const figmaNodeId: string
const figmaSelection: readonly SceneNode[]
function buildFigmaNodeTree(rootNode: SceneNode)
function buildSerializableFigmaNodesFromSelection(selection)
function mapFigmaNodeToSerializable(node: SceneNode)
```

### Three.js Context (UI)
```typescript
const threeJSScene: Scene
const threeJSCamera: PerspectiveCamera
const threeJSMesh: Mesh
const threeJSSceneBounds: ThreeJSSceneBounds
function calculateThreeJSSceneBounds(figmaNodes)
function convertFigmaCoordsToThreeJS(x, y, z, center)
function createThreeJSMeshFromFigmaNode(figmaNode, center)
```

### Plugin UI State
```typescript
const focusedFigmaNodeId: string | null  // ← Clicked in plugin 3D viewer
function onFocusedFigmaNodeChange(figmaNodeId: string | null)
```

**Why**: Clear boundaries prevent confusion. When you see `figmaNode`, you know it's Figma data. When you see `threeJSMesh`, you know it's a Three.js object.

---

## 🚫 RULE #5: DISTINGUISH SELECTION VS FOCUS

**These are TWO DIFFERENT CONCEPTS. Never confuse them.**

| Concept | What It Is | Where | How to Name |
|---------|-----------|-------|-------------|
| **Figma Selection** | What user selects in Figma UI | Figma canvas | `figmaSelection`, received from Figma API |
| **Plugin Focus** | What user clicks in plugin 3D viewer | Plugin UI | `focusedFigmaNodeId`, `onFocusedFigmaNodeChange()` |

```typescript
// ✅ CORRECT
const [focusedFigmaNodeId, setFocusedFigmaNodeId] = useState<string | null>(null)

function handleFocusedFigmaNodeChange(figmaNodeId: string | null) {
  setFocusedFigmaNodeId(figmaNodeId)
  console.log('User focused Figma node in plugin viewer:', figmaNodeId)
}

// ❌ WRONG - ambiguous
const [selectedId, setSelectedId] = useState<string | null>(null)  // Selected where?
function handleSelect(id: string | null) { ... }  // What kind of selection?
```

**Why**: User can select a Frame in Figma (this renders all its children in 3D), then click/focus a specific Button child in the plugin viewer. These are independent actions.

---

## QUICK REFERENCE: Correct Naming Patterns

### Types
```typescript
✅ SerializableFigmaNode           // The data structure
✅ ThreeJSSceneBounds              // Bounds in Three.js coordinate space
❌ NodeModel, Layer, SceneBounds   // Too vague
```

### Variables
```typescript
✅ const figmaNodes: SerializableFigmaNode[]
✅ const figmaNode: SerializableFigmaNode
✅ const figmaNodeId: string
✅ const focusedFigmaNodeId: string | null
✅ const threeJSMesh: Mesh
✅ const figmaNodeToMeshMap: Map<string, Mesh>

❌ const nodes, layers, model, mesh, map  // Too generic
```

### Functions (Platform)
```typescript
✅ buildFigmaNodeTree(rootNode: SceneNode): SerializableFigmaNode[]
✅ buildSerializableFigmaNodesFromSelection(selection): SerializableFigmaNode[]
✅ mapFigmaNodeToSerializable(node: SceneNode): SerializableFigmaNode | null

❌ buildTree(), buildNodesFromSelection(), mapNode()  // Missing context
```

### Functions (UI - Three.js)
```typescript
✅ calculateThreeJSSceneBounds(figmaNodes): ThreeJSSceneBounds
✅ convertFigmaCoordsToThreeJS(x, y, z, center): Vector3
✅ getFigmaNodeMeshCenter(figmaNode): { x, y, z }
✅ calculateThreeJSCameraDistance(diagonal, fov, multiplier): number
✅ positionThreeJSCameraAtDefaultAngle(camera, distance, center): void
✅ createThreeJSMeshFromFigmaNode(figmaNode, center): Mesh

❌ getBounds(), toThree(), getCenter(), calcDistance(), positionCamera(), createMesh()
```

### Component Props
```typescript
✅ interface TiltViewerProps {
  figmaNodes: SerializableFigmaNode[]
  onFocusedFigmaNodeChange?: (figmaNodeId: string | null) => void
}

❌ interface TiltViewerProps {
  nodes: Node[]           // Which nodes? Too vague
  layers: Layer[]         // Figma doesn't use "layer"
  onSelect?: (id) => void // What kind of selection?
}
```

### Constants
```typescript
✅ export const DEPTH_STEP_IN_3D_UNITS = 10

❌ export const DEPTH_STEP = 10  // Units ambiguous
```

---

## WHY THESE RULES MATTER

### The Problem Without These Rules

```typescript
// 😱 NIGHTMARE CODE (ambiguous, short names)
const nodes = getNodes()           // Which nodes?
const selectedId = getId()         // Selected where?
const bounds = calculateBounds()   // What coordinate system?
const mesh = createMesh(node)      // From what? To what?
```

**Questions this code raises:**
- Which nodes? Figma nodes? Three.js nodes? DOM nodes?
- Selected in Figma or in the plugin UI?
- Bounds in Figma coordinates or Three.js coordinates?
- What is `node`? A Figma node object? Serialized data? Three.js object?

### The Solution With These Rules

```typescript
// ✅ CRYSTAL CLEAR CODE (explicit, contextual)
const figmaNodes = buildSerializableFigmaNodesFromSelection(figmaSelection)
const focusedFigmaNodeId = getFocusedFigmaNodeId()
const threeJSBounds = calculateThreeJSSceneBounds(figmaNodes)
const threeJSMesh = createThreeJSMeshFromFigmaNode(figmaNode, threeJSBounds.center)
```

**No questions. Everything is explicit:**
- `figmaNodes` = serializable data from Figma
- `focusedFigmaNodeId` = which Figma node is focused in plugin UI
- `threeJSBounds` = bounds in Three.js coordinate space
- `createThreeJSMeshFromFigmaNode()` = creates a Three.js mesh from Figma node data

---

## CHECKLIST BEFORE COMMITTING

- [ ] No use of "layer" terminology anywhere
- [ ] Not duplicating any of Figma's existing types
- [ ] All variable names include context (figma/threeJS/focused/etc)
- [ ] All function names specify what they operate on and produce
- [ ] Clear distinction between Figma selection and plugin focus
- [ ] No ambiguous names like `node`, `mesh`, `bounds`, `selectedId`
- [ ] Constants specify units or context
- [ ] `pnpm typecheck` passes with zero errors
- [ ] `pnpm lint` passes with zero warnings

---

## ENFORCEMENT

**If you find yourself about to write:**
- "layer" → STOP. Use "figma node"
- A generic variable name → STOP. Add context
- A short function name → STOP. Make it explicit
- "selected" without qualifier → STOP. Specify "focused in plugin" or "Figma selection"

**These rules are non-negotiable. Every violation creates confusion and technical debt.**

