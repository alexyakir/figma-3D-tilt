# Phase 2: MVP View Plan (Updated)

---

## ⚠️ CRITICAL: NON-NEGOTIABLE RULES (LEARNED FROM IMPLEMENTATION)

### **🚫 RULE #1: NEVER USE "LAYER" TERMINOLOGY**
Figma's API uses **"Node"**, not "Layer". Using "Layer" creates ambiguity and confusion.

✅ **CORRECT**: `figmaNode`, `SerializableFigmaNode`, `buildFigmaNodeTree()`  
❌ **WRONG**: `layer`, `LayerModel`, `buildLayerTree()`

**Why**: Figma documentation, API, and types all use "node" (SceneNode, FrameNode, etc.). Introducing "layer" creates a parallel vocabulary that doesn't exist in Figma.

---

### **🚫 RULE #2: NEVER DUPLICATE FIGMA'S EXISTING TYPES**
Use Figma's built-in types. Don't redefine what already exists.

✅ **CORRECT**: Use `node.type` (already a string), use `node.absoluteBoundingBox` (already matches Rect structure)  
❌ **WRONG**: `export type NodeType = "FRAME" | "GROUP" ...`, `export interface Rect { x, y, width, height }`

**Why**: You're creating maintenance burden and type mismatches. Figma's types are already serializable and correct.

---

### **🚫 RULE #3: ULTRA-EXPLICIT NAMING - NO SHORTCUTS**
Every name must be crystal clear about what it represents and which context it belongs to.

✅ **CORRECT**: 
- `SerializableFigmaNode` (not `NodeModel`)
- `convertFigmaCoordsToThreeJS()` (not `figmaToThree()`)
- `calculateThreeJSSceneBounds()` (not `calculateBounds()`)
- `figmaNodes` variable (not `nodes`)
- `focusedFigmaNodeId` (not `selectedId` or `focusedId`)

❌ **WRONG**: Short, ambiguous names like `NodeModel`, `Layer`, `nodes`, `selectedId`

**Why**: In a plugin with two contexts (Figma Platform vs Three.js UI), ambiguity kills productivity. When you read `nodes`, which nodes? DOM nodes? Figma nodes? Three.js objects? Be explicit.

---

### **🚫 RULE #4: ALWAYS SPECIFY CONTEXT IN NAMES**
Prefix or qualify names to show which system they belong to.

✅ **CORRECT**:
- **Figma data**: `figmaNode`, `figmaNodeId`, `SerializableFigmaNode`
- **Three.js concepts**: `threeJSMesh`, `threeJSCamera`, `ThreeJSSceneBounds`
- **Plugin UI state**: `focusedFigmaNodeId` (clicked in plugin), separate from Figma selection

❌ **WRONG**: Generic names without context like `node`, `mesh`, `bounds`, `selectedId`

**Why**: Clear context prevents confusion between Figma's node objects and Three.js mesh objects.

---

### **🚫 RULE #5: DISTINGUISH FIGMA SELECTION VS PLUGIN FOCUS**
These are TWO COMPLETELY DIFFERENT CONCEPTS.

✅ **CORRECT**:
- **Figma Selection**: What user selects in Figma UI → determines what gets rendered
- **Plugin Focus**: What user clicks in plugin's 3D viewer → highlights a specific node

Use: `figmaSelection` vs `focusedFigmaNodeId` / `onFocusedFigmaNodeChange()`

❌ **WRONG**: Using "select" or "selection" for both concepts

**Why**: User can select a Frame in Figma (renders all children), then click/focus a specific child Button in the plugin viewer. These are independent.

---

## ⚠️ PHASE 2 IMPLEMENTATION LESSONS (PREVENT REPEATING)

### **🐛 BUG #1: Camera Positioned in Wrong Coordinate Space**

**Mistake:** Camera was positioned at Figma coordinates `(x: -12320, y: -962, z: 1013)` instead of being centered at origin `(0, 0, 0)` where meshes were centered.

**Why it happened:** `positionThreeJSCameraAtDefaultAngle()` received `bounds.center` (Figma coords) and added it to camera position, but meshes were already centered via coordinate conversion.

**Fix:** Position camera relative to origin, not Figma scene center.

```typescript
// ❌ WRONG
camera.position.set(
  sceneCenter.x + distance * Math.cos(angle),
  sceneCenter.y + distance * Math.sin(angle),
  sceneCenter.z + distance
)

// ✅ CORRECT
camera.position.set(
  distance * Math.cos(angle),
  distance * Math.sin(angle),
  distance
)
```

**Lesson:** When coordinate conversion centers meshes at origin, camera must also work relative to origin.

---

### **🐛 BUG #2: Canvas Conditional Rendering**

**Mistake:** Canvas was removed from DOM when empty, causing Three.js re-initialization failure on reselection.

**Why it happened:** 
```typescript
if (noData) return <EmptyState />
return <canvas />  // Removed and recreated
```

useEffect with empty deps `[]` only runs on mount. When canvas was destroyed and recreated, the effect didn't re-run.

**Fix:** Keep canvas in DOM always, overlay empty state.

**Lesson:** Never conditionally render the core rendering element when using imperative libraries (Three.js, D3, etc.). Keep it mounted, show/hide overlays instead.

---

### **🐛 BUG #3: Smart/Dumb Separation Violated**

**Mistake:** TiltViewer contained empty states, "View in 3D" button, and flow control logic.

**Why it happened:** Didn't strictly separate orchestration (what to show) from rendering (how to show it).

**Fix:** App.tsx controls all flow. TiltViewer only visualizes.

**Correct architecture:**
```typescript
// App.tsx - Smart (orchestration)
if (loading) return <LoadingState />
if (noData) return <EmptyNoSelection />
if (hasDataButNotRendering) return <EmptyReadyState />
return <TiltViewer data={data} />

// TiltViewer.tsx - Dumb (visualization only)
export function TiltViewer({ data }) {
  // Just render the 3D scene, no flow logic
  return <canvas />
}
```

**Lesson:** Created `smart-dumb-pattern.mdc` to enforce this. App.tsx decides WHAT, TiltViewer decides HOW.

---

### **🐛 BUG #4: Overengineering with useMemo**

**Mistake:** Wrapped trivial operations in useMemo/useCallback.

```typescript
// ❌ WRONG - overengineered
const summaryClassName = useMemo(() => 
  condition ? "class-a" : "class-b", 
  [deps]
)
const rootSummary = useMemo(() => "simple string", [deps])
```

**Fix:** Inline simple operations.

```typescript
// ✅ CORRECT
const summaryClassName = condition ? "class-a" : "class-b"
const getRootSummary = () => "simple string"
```

**Lesson:** Only use useMemo for expensive operations or preventing child re-renders. String concatenation and conditionals don't need memoization.

---

### **🐛 BUG #5: Naming by Element Type Instead of Purpose**

**Mistake:** Classes named after HTML tags: `-canvas`, `-container`, `-text`

**Why wrong:** When you see `${compKey}-canvas` in DevTools, you learn nothing about its purpose. You already know it's a canvas - the HTML tells you that.

**Fix:** Name by responsibility:
```typescript
// ❌ WRONG
<canvas className={`${compKey}-canvas`} />
<div className={`${compKey}-container`} />
<span className={`${compKey}-text`} />

// ✅ CORRECT
<canvas className={`${compKey}-3d-viewport`} />     // 3D interaction area
<div className={`${compKey}-selection-info`} />     // Shows selection state
<span className={`${compKey}-selection-info-label`} /> // Label within info
```

**Lesson:** Ask "What is this element's job in the product?" not "What HTML tag is it?" Updated `styling.mdc` with this rule.

---

### **🐛 BUG #6: Redundant Wrapper Divs**

**Mistake:** Components didn't accept `className` props, forcing parents to wrap them.

```typescript
// ❌ WRONG - forces wrapper
<div className="parent-style">
  <TiltViewer />  // No className prop
</div>

// ✅ CORRECT - composable
<TiltViewer className="parent-style" />
```

**Lesson:** Most components should accept optional `className` prop for styling flexibility. Exception: Components with their own strong identity (TiltViewer has `compKey="tilt-viewer"`) don't need it.

---

### **🐛 BUG #7: Root className Applied at Wrong Level**

**Mistake:** Passed root className (`"figma-3d-tilt"`) down through component tree.

**Fix:** Apply at mount point in `index.tsx`:
```typescript
// ✅ CORRECT
createRoot(document.getElementById('root')!).render(
  <App className="figma-3d-tilt" />
)
```

**Lesson:** Root container styles belong at the mount point, not managed by the App component itself.

---

### **🐛 BUG #8: Shadcn Import Path Issues**

**Mistake:** Shadcn CLI generated wrong import paths: `@/app/ui/utils` instead of `@/ui/utils`

**Fix:** Updated `components.json` aliases to match tsconfig paths.

**Lesson:** After adding shadcn components, always verify imports are correct. The CLI doesn't always infer paths correctly.

---

## 1. Phase Summary

**Phase name**: MVP View  
**Goal**: Render Figma nodes as stacked 3D surfaces using Three.js with camera controls for orbit and zoom, plus click-to-focus interaction.

**Why this phase matters**: Designers need to see their Figma node hierarchy in 3D space to understand stacking relationships at a glance. This transforms abstract hierarchy into concrete spatial visualization.

---

## 2. Scope and Non-Goals

**In scope:**
- Three.js scene setup with camera, lights, and renderer
- Create 3D plane meshes from Figma node bounds at calculated depth positions
- Orbit controls for rotating view around scene center
- Zoom controls for getting closer or farther from scene
- Click detection to identify which Figma node was clicked in plugin viewer
- Visual highlight when a Figma node is focused in plugin viewer
- Simple material and color per mesh
- Coordinate system conversion from Figma to Three.js

**Out of scope:**
- Focus isolation or dimming non-focused nodes
- Transparent rendering of occluded nodes
- Info panels, labels, or text overlays
- Insights or structural analysis
- Performance optimizations (culling, instancing)
- Smooth animations or transitions
- View presets or saved camera positions

---

## 3. Objectives and Acceptance Criteria

**Objectives:**
- Display all Figma nodes as 3D meshes in Three.js scene
- Position meshes at correct x, y, z coordinates based on Figma bounds and calculated depth
- Allow designer to orbit around the Three.js scene intuitively
- Allow designer to zoom in and out smoothly
- Click on a mesh to **focus** the corresponding Figma node (highlight it visually in plugin viewer)
- Maintain structure over polish: clarity trumps aesthetics

**Acceptance criteria:**
- [ ] All visible Figma nodes appear as 3D plane meshes
- [ ] Meshes positioned at correct locations matching Figma bounds
- [ ] Meshes stacked at correct depths matching paint order
- [ ] Designer can click and drag to orbit around Three.js scene
- [ ] Designer can scroll to zoom in and out
- [ ] Clicking a mesh **in plugin viewer** focuses/highlights it visually (color change)
- [ ] Scene renders at acceptable frame rate (30+ fps) for under 100 Figma nodes
- [ ] Camera starts at reasonable default position showing entire scene
- [ ] Coordinate system correctly converts Figma (top-left, +Y down) to Three.js (center, +Y up)

---

## 4. Inputs and Outputs

**Inputs this phase expects from Phase 1:**

✅ **CORRECT type name**: `SerializableFigmaNode` from `shared/types/serializable-figma-node.ts`

Interface structure:
```typescript
interface SerializableFigmaNode {
  id: string                    // Figma node ID
  name: string                  // Figma node name
  type: string                  // Figma node.type (e.g. "FRAME", "GROUP")
  bounds: { x, y, width, height } // Matches Figma's Rect exactly
  visible: boolean              // From Figma node.visible
  parentId: string | null       // Parent Figma node ID
  childrenIds: string[]         // Child Figma node IDs
  paintOrder: number            // Sibling index (0 = bottom)
  depth: number                 // Calculated z-position in 3D
}
```

Message protocol:
```typescript
type SerializableFigmaNodesNotification = {
  type: "serializable-figma-nodes"
  payload: { 
    nodes: SerializableFigmaNode[]
    rootId: string | null 
  }
}
```

**Outputs this phase produces for Phase 3:**
- Working Three.js scene with rendered plane meshes
- TiltViewer component managing scene lifecycle
- Focus state tracking (`focusedFigmaNodeId: string | null`) for plugin UI interactions
- Camera controls functional and responsive
- Figma node-to-mesh mapping for click detection
- Foundation for adding isolation and transparency features

**IMPORTANT**: `focusedFigmaNodeId` refers to the Figma node clicked in the plugin's 3D viewer, NOT Figma selection.

---

## 5. Source of Truth and Mapping Rules

**Conceptual model:**

The Three.js scene is a **read-only view** of the serializable Figma nodes. Scene does not mutate data—it only renders what the model describes.

**Scene structure:**
- One Three.js scene containing all plane meshes
- One mesh (PlaneGeometry + MeshStandardMaterial) per Figma node
- Mesh `userData.figmaNodeId` stores Figma node ID for click detection
- Camera positioned to view entire scene from angled perspective
- Lights configured for clear visibility without dramatic shadows

**State management:**
- `focusedFigmaNodeId` tracks which Figma node is highlighted in plugin viewer (clicked by user)
- This is **separate** from Figma selection - user can focus different nodes in plugin than what's selected in Figma

**Mapping rules from Figma nodes to Three.js meshes:**

1. Receive `SerializableFigmaNode[]` via `SerializableFigmaNodesNotification` message from platform
2. Store in state: `const [figmaNodes, setFigmaNodes] = useState<SerializableFigmaNode[]>([])`
3. Calculate Three.js scene bounds using `calculateThreeJSSceneBounds(figmaNodes)`
4. For each Figma node:
   - Create `PlaneGeometry` with `new PlaneGeometry(figmaNode.bounds.width, figmaNode.bounds.height)`
   - Calculate mesh center: `getFigmaNodeMeshCenter(figmaNode)`
   - Convert to Three.js coords: `convertFigmaCoordsToThreeJS(center.x, center.y, center.z, sceneCenter)`
   - Apply `MeshStandardMaterial` with base color
   - Store Figma node ID: `mesh.userData.figmaNodeId = figmaNode.id`
   - Add mesh to scene: `scene.add(mesh)`
5. Position camera: `positionThreeJSCameraAtDefaultAngle(camera, distance, sceneCenter)`
6. On click in plugin viewer: 
   - Use Raycaster
   - Find intersected mesh
   - Read `mesh.userData.figmaNodeId`
   - Update `focusedFigmaNodeId` state
   - Change material color to highlight color

**Coordinate conversion:**

Figma uses top-left origin with +Y down. Three.js uses center origin with +Y up.

```typescript
function convertFigmaCoordsToThreeJS(
  figmaX: number,
  figmaY: number, 
  figmaZ: number,
  sceneCenter: Vector3
): Vector3 {
  return new Vector3(
    figmaX - sceneCenter.x,           // X: offset from center
    -(figmaY - sceneCenter.y),        // Y: flip sign
    figmaZ                             // Z: no conversion
  )
}
```

---

## 6. Designer Experience

Designer selects a frame or group **in Figma** (Figma UI selection). Plugin UI shows a 3D scene with all Figma nodes from that selection rendered as flat plane meshes stacked in space.

Designer clicks and drags to orbit around the Three.js scene—viewing from different angles reveals which Figma nodes sit on top and which are behind.

Designer clicks a mesh **in the plugin's 3D viewer** to focus the corresponding Figma node—the mesh changes color (to blue). This lets designer inspect: "These three button nodes are stacked on top of this card node, which sits on the main frame node."

**Two separate interactions:**
1. **Figma selection** (in Figma UI) → determines which Figma nodes are rendered in 3D
2. **Plugin focus** (in plugin 3D viewer) → highlights a specific Figma node's mesh for inspection

---

## 7. Naming Conventions Reference

### **Type Names**
- `SerializableFigmaNode` (the data structure) ✅
- `ThreeJSSceneBounds` (bounds in Three.js space) ✅

### **Function Names** (always specify context)
```typescript
// Platform (builds from Figma API)
buildFigmaNodeTree(rootNode: SceneNode): SerializableFigmaNode[]
buildSerializableFigmaNodesFromSelection(selection: SceneNode[]): SerializableFigmaNode[]
mapFigmaNodeToSerializable(node: SceneNode, ...): SerializableFigmaNode | null

// UI (Three.js operations)
calculateThreeJSSceneBounds(figmaNodes: SerializableFigmaNode[]): ThreeJSSceneBounds
convertFigmaCoordsToThreeJS(x, y, z, center): Vector3
getFigmaNodeMeshCenter(figmaNode: SerializableFigmaNode): { x, y, z }
calculateThreeJSCameraDistance(diagonal, fov, multiplier): number
positionThreeJSCameraAtDefaultAngle(camera, distance, center): void
createThreeJSMeshFromFigmaNode(figmaNode, sceneCenter): Mesh
```

### **Variable Names**
```typescript
// Figma data
const figmaNodes: SerializableFigmaNode[]
const figmaNode: SerializableFigmaNode
const figmaNodeId: string
const focusedFigmaNodeId: string | null

// Three.js objects
const threeJSScene: Scene
const threeJSCamera: PerspectiveCamera
const threeJSMesh: Mesh
const figmaNodeToMeshMap: Map<string, Mesh>

// Mixed context (make relationship explicit)
mesh.userData.figmaNodeId = figmaNode.id
```

### **Prop and Callback Names**
```typescript
// Component props
interface TiltViewerProps {
  figmaNodes: SerializableFigmaNode[]
  onFocusedFigmaNodeChange?: (figmaNodeId: string | null) => void
}

// NOT: nodes, layers, onSelect, onFocus
```

---

## 8. Implementation Checklist

### **Phase 1: Setup**
- [ ] Install: `pnpm add three @types/three lil-gui`
- [ ] Verify `SerializableFigmaNode` exists in `shared/types/serializable-figma-node.ts`
- [ ] Verify message type is `SerializableFigmaNodesNotification` in `shared/messages.ts`

### **Phase 2: Create TiltViewer Component**
- [ ] Create directory: `app/src/ui/components/TiltViewer/`
- [ ] Create `comp-key.ts`: `export const compKey = "tilt-viewer"`
- [ ] Create `tilt-viewer.types.ts`:
  ```typescript
  import type { SerializableFigmaNode } from "../../../shared/types/serializable-figma-node"
  
  export interface TiltViewerProps {
    figmaNodes: SerializableFigmaNode[]
    onFocusedFigmaNodeChange?: (figmaNodeId: string | null) => void
  }
  ```
- [ ] Create `tilt-viewer.tsx` (main component)
- [ ] Create `tilt-viewer.scss` (styles)

### **Phase 3: Create Utilities**
- [ ] Create `app/src/ui/utils/scene-utils.ts`:
  - `calculateThreeJSSceneBounds(figmaNodes)`
  - `convertFigmaCoordsToThreeJS(x, y, z, center)`
  - `getFigmaNodeMeshCenter(figmaNode)`
  - `calculateThreeJSCameraDistance(...)`
  - `positionThreeJSCameraAtDefaultAngle(...)`

- [ ] Create `app/src/ui/utils/dev-settings.ts`:
  - `SceneSettings` interface
  - `defaultSettings` object
  - `createDevGUI(settings, onChange)` function

### **Phase 4: Implement Three.js Scene**
- [ ] Initialize Scene, PerspectiveCamera, WebGLRenderer
- [ ] Add AmbientLight and DirectionalLight
- [ ] Import OrbitControls from `three/examples/jsm/controls/OrbitControls.js`
- [ ] Setup animation loop with `requestAnimationFrame`
- [ ] Handle window resize

### **Phase 5: Implement Mesh Creation**
- [ ] Create `createThreeJSMeshFromFigmaNode(figmaNode, sceneCenter)` function
- [ ] Use `PlaneGeometry` for each Figma node
- [ ] Apply `MeshStandardMaterial`
- [ ] Store `figmaNode.id` in `mesh.userData.figmaNodeId`
- [ ] Map each Figma node to its Three.js mesh

### **Phase 6: Implement Interaction**
- [ ] Setup Raycaster for click detection
- [ ] Listen for canvas click events
- [ ] Find intersected mesh, extract `mesh.userData.figmaNodeId`
- [ ] Update `focusedFigmaNodeId` state
- [ ] Change focused mesh material color to highlight color
- [ ] Call `onFocusedFigmaNodeChange(figmaNodeId)` callback

### **Phase 7: Connect to App**
- [ ] Update `App.tsx` to receive `SerializableFigmaNodesNotification`
- [ ] Store `figmaNodes` in state
- [ ] Pass `figmaNodes` to `<TiltViewer>`
- [ ] Handle `onFocusedFigmaNodeChange` callback

### **Phase 8: Validation**
- [ ] Run `pnpm typecheck` - zero errors
- [ ] Run `pnpm lint` - zero warnings
- [ ] Run `pnpm build` - successful build
- [ ] Test in Figma: select frame with 3+ nodes, verify 3D rendering
- [ ] Test orbit controls: smooth rotation
- [ ] Test zoom: smooth zoom in/out
- [ ] Test click: mesh highlights on click
- [ ] Verify coordinate conversion: nodes positioned correctly

---

## 9. Common Mistakes to Avoid

### **❌ MISTAKE #1: Using ambiguous "Layer" terminology**
```typescript
// WRONG
interface Layer { ... }
const layers: Layer[]
function buildLayerTree() { ... }

// CORRECT
interface SerializableFigmaNode { ... }
const figmaNodes: SerializableFigmaNode[]
function buildFigmaNodeTree() { ... }
```

### **❌ MISTAKE #2: Duplicating Figma's types**
```typescript
// WRONG - don't redefine these
export type NodeType = "FRAME" | "GROUP" | "RECTANGLE" | ...
export interface Rect { x: number; y: number; width: number; height: number }

// CORRECT - use Figma's types directly
// node.type is already a string
// node.absoluteBoundingBox already matches { x, y, width, height }
```

### **❌ MISTAKE #3: Short, ambiguous names**
```typescript
// WRONG
const nodes = []
const selectedId = "..."
function calculateBounds() { ... }

// CORRECT
const figmaNodes: SerializableFigmaNode[] = []
const focusedFigmaNodeId: string | null = "..."
function calculateThreeJSSceneBounds(figmaNodes) { ... }
```

### **❌ MISTAKE #4: Mixing Figma selection with plugin focus**
```typescript
// WRONG - "selected" is ambiguous
const selectedNodeId = "..."  // Selected where? In Figma or in plugin?

// CORRECT - be explicit
const focusedFigmaNodeId = "..."  // Focused in plugin 3D viewer
// Figma selection comes from Figma API, not stored in plugin UI state
```

### **❌ MISTAKE #5: Missing context in function names**
```typescript
// WRONG - which coordinate system?
function toThree(x, y, z) { ... }
function getBounds(nodes) { ... }

// CORRECT - explicit about conversion
function convertFigmaCoordsToThreeJS(x, y, z, center) { ... }
function calculateThreeJSSceneBounds(figmaNodes) { ... }
```

---

## 10. Success Criteria

**You know you've succeeded when:**

1. ✅ **Zero ambiguous names** - every variable/function clearly states what it represents
2. ✅ **Zero duplicate types** - using Figma's built-in types where applicable
3. ✅ **Clear context separation** - "Figma" prefix for Figma data, "ThreeJS" for Three.js concepts
4. ✅ **Distinct interactions** - Figma selection vs plugin focus are clearly different
5. ✅ **All checks pass** - `pnpm typecheck && pnpm lint && pnpm build` runs clean
6. ✅ **Visual proof** - select Figma nodes, see them in 3D, click to focus, orbit around

**The ultimate test:** Another developer can read your code without asking "What does this variable represent?" or "Where does this data come from?"

---

## 11. References

**Correct file locations:**
- Type: `app/src/shared/types/serializable-figma-node.ts`
- Messages: `app/src/shared/messages.ts`
- Platform mapper: `app/src/platform/figma-api/node-mapper.ts`
- UI utils: `app/src/ui/utils/scene-utils.ts`
- UI component: `app/src/ui/components/TiltViewer/tilt-viewer.tsx`

**Key constants:**
- `DEPTH_STEP_IN_3D_UNITS = 10` (spacing between paint order levels)

**External libraries:**
- Three.js: `three` + `@types/three`
- Dev GUI: `lil-gui`
- Controls: `three/examples/jsm/controls/OrbitControls.js`

