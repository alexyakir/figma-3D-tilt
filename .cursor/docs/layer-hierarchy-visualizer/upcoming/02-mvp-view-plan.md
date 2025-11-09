# Phase 2: MVP View Plan

## 1. Phase summary

**Phase name**: MVP View  
**Goal**: Render the node model as stacked 3D surfaces using Three.js with camera controls for orbit and zoom, plus click-to-select interaction.

**Why this phase matters for designers in Figma**: Designers need to see their layer structure in 3D space to understand stacking relationships at a glance. This transforms abstract hierarchy into concrete spatial visualization—revealing what sits on top, what's behind, and how sections relate. This is the moment the plugin becomes useful: "Wow, that's what my file actually looks like underneath."

## 2. Scope and non-goals

**In scope:**
- Three.js scene setup with camera, lights, and renderer
- Create 3D surfaces (planes) from node bounds at calculated depth positions
- Orbit controls for rotating view around scene center
- Zoom controls for getting closer or farther from scene
- Click detection to identify which node was clicked
- Basic highlight when a node is selected
- Simple material and color per surface
- Coordinate system conversion from Figma to Three.js

**Out of scope:**
- Focus isolation or dimming non-selected nodes
- Transparent rendering of occluded layers
- Info panels, labels, or text overlays
- Insights or structural analysis
- Performance optimizations (culling, instancing)
- Smooth animations or transitions
- View presets or saved camera positions

## 3. Objectives and acceptance criteria

**Objectives:**
- Display all nodes from model as 3D surfaces in space
- Position surfaces at correct x, y, z coordinates based on bounds and depth
- Allow designer to orbit around the scene intuitively
- Allow designer to zoom in and out smoothly
- Click on a surface to **focus** it in the plugin viewer (highlight it visually)
- Maintain structure over polish: clarity trumps aesthetics
- Create explorable 3D scene matching figma-tilt-project.mdc vision

**Terminology**: Use "focus" or "highlight" for plugin UI interactions, reserve "select" for Figma UI.

**Acceptance criteria:**
- [ ] All visible nodes from model appear as 3D surfaces (planes)
- [ ] Surfaces positioned at correct locations matching Figma bounds
- [ ] Surfaces stacked at correct depths matching paint order
- [ ] Designer can click and drag to orbit around scene
- [ ] Designer can scroll to zoom in and out
- [ ] Clicking a surface **in plugin viewer** focuses/highlights it visually (color or outline change)
- [ ] Scene renders at acceptable frame rate (30+ fps) for layer trees under 100 layers (based on Figma selection size)
- [ ] Camera starts at reasonable default position showing entire scene
- [ ] Coordinate system correctly converts Figma top-left origin to Three.js center origin

## 4. Inputs and outputs

**Inputs this phase expects from Phase 1:**
- Complete Layer type from `shared/types/layer.ts` with all properties
- Layer bounds (x, y, width, height) using Figma's `Rect` type and depth values
- Layer array delivered via `LayerTreeNotification` message type from `shared/messages.ts`
- Message protocol delivering layer tree from platform to UI
- Figma selection change notifications (`FigmaSelectionChangedNotification`)

**Important**: Use the `Layer` type (not NodeModel). This is the established naming from Phase 1.
**Naming**: "Selection" without context is ambiguous. Always specify "Figma selection" (layers selected in Figma) vs "focused layer" (clicked in plugin 3D viewer).

**Outputs this phase produces for Phase 3:**
- Working Three.js scene with rendered surfaces
- TiltViewer component managing scene lifecycle
- Focus state tracking (`focusedLayerId: string | null`) for plugin UI interactions
- Camera controls functional and responsive
- Layer-to-mesh mapping for click detection
- Foundation for adding isolation and transparency features

**Important**: `focusedLayerId` refers to the layer clicked in the plugin's 3D viewer, NOT Figma selection.

## 5. Source of truth and mapping rules

**Conceptual model:**

The Three.js scene is a read-only view of the node model. Scene does not mutate model—it only renders what the model describes. All user interactions update selection state, which triggers visual updates in scene.

**Scene structure:**
- One Three.js scene containing all meshes
- One mesh (PlaneGeometry + Material) per layer in model
- Mesh userData stores layer.id for click detection in plugin viewer
- Camera positioned to view entire scene from angled perspective
- Lights configured for clear visibility without dramatic shadows

**State management:**
- `focusedLayerId` tracks which layer is highlighted in plugin viewer (clicked by user)
- This is separate from Figma selection - user can focus different layers in plugin than what's selected in Figma

**Mapping rules from model to scene:**

1. Receive layer array via `LayerTreeNotification` message from platform (listen for `type: "layer-tree"`)
2. Store layers in state: `const [layers, setLayers] = useState<Layer[]>([])`
3. Calculate scene bounds (min/max x, y, z across all layers using bounds.x, bounds.y, bounds.width, bounds.height, depth)
4. Calculate scene center point: `{ x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 }`
5. For each layer in layers array:
   - Create PlaneGeometry with `new PlaneGeometry(layer.bounds.width, layer.bounds.height)`
   - Calculate mesh center position: `{ x: layer.bounds.x + layer.bounds.width / 2, y: layer.bounds.y + layer.bounds.height / 2, z: layer.depth }`
   - Position mesh at converted coordinates (see coordinate conversion below)
   - Apply MeshStandardMaterial with base color (suggest #CCCCCC or color by layer.type)
   - Store layer.id in `mesh.userData.layerId` for selection lookup
   - Add mesh to scene with `scene.add(mesh)`
6. Position camera to view entire scene: distance = sceneDiagonal * 1.5, position at 45-degree angle
7. On click in plugin viewer: use Raycaster, find intersected mesh, read layerId from `mesh.userData.layerId`, update `focusedLayerId` state
8. When `focusedLayerId` changes, find mesh by userData, change material.color to highlight color (suggest 0x4A90E2)

**Important**: `focusedLayerId` is plugin UI state, independent of Figma selection. Designer focuses layers by clicking in 3D viewer.

**Coordinate conversion:**

Figma uses top-left origin with +Y down. Three.js uses center origin with +Y up.
- X: Figma x - sceneCenter.x → Three.js x
- Y: -(Figma y - sceneCenter.y) → Three.js y (flip sign)
- Z: depth → Three.js z (no conversion needed)

## 6. Designer experience

Designer selects a frame or group **in Figma** (Figma UI selection). Plugin UI shows a 3D scene with all layers from that Figma selection rendered as flat surfaces stacked in space. Surfaces are positioned where they appear in Figma, stacked by paint order with visible separation.

Designer clicks and drags to orbit around the scene—viewing from different angles reveals which layers sit on top and which are behind. Designer scrolls to zoom in for detail or out for overview.

Designer clicks a surface **in the plugin's 3D viewer** to focus/highlight it—the surface changes color (to blue). Designer can see at a glance: "These three buttons are stacked on top of this card background, which sits on the main frame."

This is the first "aha" moment: hierarchy becomes tangible and spatial.

**Two separate interactions:**
1. **Figma selection** (in Figma UI) → determines which layers are rendered in 3D
2. **Layer focus** (in plugin UI) → highlights a specific layer in the 3D viewer for inspection

## 7. Three.js tweak points & Development GUI

### Purpose of Tweakable Settings

To find the right look and feel for the 3D visualization, we need **real-time experimentation**. All settings below should be exposed via a development GUI (using **lil-gui** library) for rapid iteration without code changes.

### Recommended Tool: lil-gui

**Install**: `pnpm add lil-gui`  
**Why**: Lightweight (17KB), TypeScript support, easy to hide in production, no dependencies  
**Reference**: See `reference/threejs-tweaking-libraries.md` for full implementation guide

### Comprehensive Settings Categories

#### A. **Materials** (Surface Appearance)

**Surface Color** (hex color)
- Default: `#CCCCCC` (neutral light gray)
- Purpose: Base color for all layer surfaces
- Range: Any hex color
- Impact: Overall visual tone of the scene

**Surface Opacity** (number)
- Default: `1.0` (fully opaque)
- Purpose: Transparency level for all surfaces
- Range: 0.0 to 1.0
- Impact: Ability to see through layers

**Surface Metalness** (number)
- Default: `0.0` (non-metallic)
- Purpose: How metallic the surface appears
- Range: 0.0 to 1.0
- Impact: Shininess and reflection behavior

**Surface Roughness** (number)
- Default: `0.7` (slightly rough)
- Purpose: Micro-surface detail affecting light scattering
- Range: 0.0 (smooth/glossy) to 1.0 (rough/matte)
- Impact: How diffuse vs sharp light reflections appear

**Surface Thickness** (number)
- Default: `0.5` units
- Purpose: Depth of each plane geometry (z-thickness)
- Range: 0.1 to 5.0
- Impact: How "paper-thin" vs "cardboard-thick" surfaces look from the side

**Focused Layer Color** (hex color)
- Default: `#4A90E2` (bright blue)
- Purpose: Highlight color when layer is focused in plugin viewer
- Range: Any hex color
- Impact: Visual feedback clarity for selection

**Layer Type Colors** (object, optional)
- Purpose: Color-code by Figma layer type
- Example: `{ FRAME: '#3498db', GROUP: '#2ecc71', RECTANGLE: '#95a5a6', TEXT: '#f39c12' }`
- Impact: Visual distinction between layer types

#### B. **Depth & Spacing** (Z-Axis Layout)

**Depth Scale** (number)
- Default: `10` units (from Phase 1 DEPTH_STEP)
- Purpose: Multiplier for spacing between paint order levels
- Range: 1 to 50
- Impact: Vertical separation between stacked layers (too small = flat, too large = spread out)

**Depth Scale Multiplier** (number)
- Default: `1.0`
- Purpose: Global scale applied to all calculated depth values
- Range: 0.1 to 5.0
- Impact: Overall "tallness" of the layer stack

#### C. **Lighting** (Scene Illumination)

**Ambient Light Intensity** (number)
- Default: `0.6`
- Purpose: Overall scene brightness (non-directional)
- Range: 0.0 to 2.0
- Impact: Baseline visibility of all surfaces

**Ambient Light Color** (hex color)
- Default: `#FFFFFF` (white)
- Purpose: Tint of ambient lighting
- Range: Any hex color
- Impact: Color cast on all surfaces

**Directional Light Intensity** (number)
- Default: `0.8`
- Purpose: Strength of angled light creating depth perception
- Range: 0.0 to 2.0
- Impact: How pronounced shadows and highlights are

**Directional Light Color** (hex color)
- Default: `#FFFFFF` (white)
- Purpose: Color of directional light source
- Range: Any hex color
- Impact: Warmth/coolness of highlights

**Directional Light Position X, Y, Z** (numbers)
- Default: `(100, 200, 100)` (slightly above and to the side)
- Purpose: 3D position of directional light source
- Range: -500 to 500 for each axis
- Impact: Angle and direction of shadows/highlights

#### D. **Camera** (Viewpoint)

**Camera FOV** (number)
- Default: `50` degrees
- Purpose: Field of view angle
- Range: 20 (telephoto/narrow) to 120 (wide-angle)
- Impact: Perspective distortion and how much scene fits in view

**Camera Initial Distance** (number)
- Default: `1.5` (multiplier of scene diagonal)
- Purpose: How far camera starts from scene center
- Range: 0.5 (close) to 5.0 (far)
- Impact: Initial zoom level, how much of scene is visible

**Camera Position Preset** (enum)
- Options: 'default', 'top', 'side', 'isometric'
- Purpose: Quick camera angle presets
- Impact: Viewing angle for different use cases

#### E. **Controls** (Interaction Behavior)

**Orbit Speed** (number)
- Default: `1.0`
- Purpose: How fast scene rotates when dragging
- Range: 0.1 (slow) to 2.0 (fast)
- Impact: Responsiveness of rotation

**Orbit Damping** (number)
- Default: `0.1`
- Purpose: Smoothness/inertia of rotation
- Range: 0.0 (instant stop) to 0.5 (smooth coast)
- Impact: Feel of interaction (snappy vs smooth)

**Zoom Speed** (number)
- Default: `1.0`
- Purpose: How fast camera zooms in/out on scroll
- Range: 0.1 (slow) to 2.0 (fast)
- Impact: Zoom responsiveness

**Min Zoom Distance** (number)
- Default: `0.5` (multiplier of scene size)
- Purpose: Closest camera can get to scene
- Range: 0.1 to 2.0
- Impact: Prevents clipping into surfaces

**Max Zoom Distance** (number)
- Default: `5.0` (multiplier of scene size)
- Purpose: Farthest camera can move from scene
- Range: 2.0 to 10.0
- Impact: Prevents losing sight of scene entirely

**Pan Enabled** (boolean)
- Default: `false`
- Purpose: Allow dragging to move scene center (vs orbit only)
- Range: true/false
- Impact: Whether user can pan or only rotate

**Auto Rotate** (boolean, optional for Phase 2)
- Default: `false`
- Purpose: Scene slowly rotates automatically
- Range: true/false
- Impact: Demo mode or continuous reveal of depth

**Auto Rotate Speed** (number, if enabled)
- Default: `2.0`
- Purpose: Rotation speed in auto mode
- Range: 0.5 to 10.0
- Impact: How fast automatic rotation is

#### F. **Background & Atmosphere**

**Background Color** (hex color)
- Default: `#2C2C2C` (dark gray)
- Purpose: Scene background color
- Range: Any hex color
- Impact: Contrast with surfaces, overall mood

**Fog Enabled** (boolean)
- Default: `false`
- Purpose: Add depth fog for distance perception
- Range: true/false
- Impact: Far surfaces fade into background

**Fog Color** (hex color, if enabled)
- Default: `#000000` (black)
- Purpose: Color of fog
- Range: Any hex color (usually matches or complements background)
- Impact: Atmospheric effect color

**Fog Near Distance** (number, if enabled)
- Default: `10` units
- Purpose: Where fog starts
- Range: 1 to 500
- Impact: How close fog begins

**Fog Far Distance** (number, if enabled)
- Default: `1000` units
- Purpose: Where fog is fully dense
- Range: 100 to 2000
- Impact: How far surfaces remain visible

#### G. **Grid & Helpers** (Development Aids)

**Show Grid** (boolean)
- Default: `false` (only for development)
- Purpose: Display reference grid at z=0
- Range: true/false
- Impact: Helps orient spatial relationships

**Grid Size** (number, if enabled)
- Default: `1000` units
- Purpose: Size of grid
- Range: 100 to 5000
- Impact: Coverage area of grid

**Show Axes** (boolean)
- Default: `false` (only for development)
- Purpose: Display XYZ axes at origin
- Range: true/false
- Impact: Helps understand coordinate system

**Show Bounding Boxes** (boolean)
- Default: `false` (only for development)
- Purpose: Display wireframe boxes around each surface
- Range: true/false
- Impact: Debug spatial positioning

### Implementation Strategy

1. **Create settings interface** (`SceneSettings`) in `ui/utils/dev-settings.ts`
2. **Use lil-gui** to create control panel (only in development mode)
3. **Organize into folders**: Materials, Depth, Lighting, Camera, Controls, Background
4. **Make reactive**: Settings changes trigger scene updates immediately
5. **Document optimal values**: Once found, document in code comments
6. **Hide in production**: Wrap GUI creation in `if (!import.meta.env.PROD)`

### Benefits

✅ **Find sweet spots** for all visual parameters without rebuilding  
✅ **Rapid iteration** on look and feel  
✅ **Visual feedback** in real-time  
✅ **Team collaboration** - share settings configurations  
✅ **Document decisions** - settings become self-documenting  
✅ **Easy to remove** - strip GUI for production, keep final values

## 8. Plan options

**Option A: One mesh per node with simple materials**
- Approach: Create individual PlaneGeometry and Mesh for each node, apply basic MeshStandardMaterial, handle selection by swapping materials
- Trade-offs: Simple to implement, easy to debug, easy to update individual nodes, may have performance issues with 100+ nodes, straightforward click detection
- When to choose: If typical selections are small (under 50 nodes) and we prioritize implementation speed and maintainability

**Option B: Instanced meshes grouped by size**
- Approach: Group nodes by similar dimensions, use InstancedMesh for each size group, handle selection with custom shaders or instance color attributes
- Trade-offs: Better performance for many nodes, more complex to implement, harder to update selections, requires shader knowledge
- When to choose: If selections are regularly large (100+ nodes) and performance is critical from the start

**Selected: Option A (one mesh per node with simple materials)**

Rationale: Matches "ship value early" principle. Simpler to implement and debug, easier to handle per-node selection and highlighting, acceptable for MVP scope with typical selections under 50 nodes. Performance optimizations can come in Phase 5 if needed. Prioritizes getting the core experience working over premature optimization.

## 9. Risks and mitigations

**Risk: Coordinate system mismatch causes surfaces to appear in wrong positions**
- Mitigation: Calculate scene center point from bounds, offset all node positions by center, flip Y axis. Test with known simple layout first.

**Risk: Very large bounds (full page frame) make child layers invisible at default camera distance**
- Mitigation: Calculate camera distance based on scene bounds diagonal. Implement zoom-to-fit on initial load. Allow designers to zoom in freely.

**Risk: Many nodes cause low frame rate or stuttering**
- Mitigation: Document recommended limit (suggest under 100 nodes for MVP). Add warning if model exceeds limit. Defer optimization to Phase 5.

**Risk: Click detection misses small surfaces or fails with overlapping surfaces**
- Mitigation: Use Three.js Raycaster with default settings. Raycast returns closest surface first, which matches expected behavior. Test with various surface sizes.

**Risk: Depth spacing too small makes layers appear flat, too large makes scene unwieldy**
- Mitigation: Make depthStep configurable. Start with conservative value (10 units). Test with various nesting depths. Document as tweak point.

**Risk: Lighting makes some surfaces too dark to see clearly**
- Mitigation: Use ambient light for overall brightness plus directional light for depth perception. Avoid dramatic shadows. Test with various view angles.

**Risk: Orbit controls feel sluggish or too sensitive**
- Mitigation: Use Three.js OrbitControls with damping enabled. Set reasonable rotation speed. Test on different input devices (mouse, trackpad).

## 10. Validation and success metrics

**What we will test:**
- Select frame with 3 layers, verify 3 surfaces appear stacked vertically
- Orbit around scene, verify all surfaces remain visible and properly oriented
- Zoom in and out, verify scene scales appropriately and surfaces stay sharp
- Click a surface, verify it highlights correctly
- Verify surfaces positioned correctly relative to each other (matching Figma layout)
- Select nested structure, verify depth separation is visible
- Test with empty frame (only root node), verify single surface renders

**How we know it works:**
- Visual inspection: surfaces match Figma layer positions when viewed from above
- Interaction: orbit and zoom feel responsive and smooth
- Selection: clicked surface changes appearance immediately
- Spatial clarity: can identify which layers are on top by rotating view
- No console errors during rendering or interaction

**Smallest proof:**

Select a frame containing 2 overlapping rectangles ("Bottom" and "Top"). See 2 distinct surfaces stacked in 3D space. Orbit view to confirm Top surface is higher in Z than Bottom surface. Click Top surface to highlight it, verify visual feedback. Click Bottom surface, verify highlight moves. Zoom in to see detail, zoom out to see full scene.

## 11. Review checklist

- [ ] Three.js installed and imported correctly in UI context
- [ ] TiltViewer component created in ui/components/TiltViewer/
- [ ] Scene, camera, renderer initialized properly
- [ ] Ambient and directional lights added with reasonable intensity
- [ ] Node model received from platform and stored in UI state
- [ ] Surfaces created from all nodes in model
- [ ] Surfaces positioned at correct x, y, z coordinates (coordinate system converted)
- [ ] Scene center calculated and used for positioning
- [ ] OrbitControls enabled and configured
- [ ] Zoom controls working (mouse wheel or pinch)
- [ ] Raycaster implemented for click detection
- [ ] Selected surface highlights visually
- [ ] Selection state managed correctly
- [ ] Window resize handled (renderer and camera aspect ratio updated)
- [ ] Scene renders smoothly for simple selections
- [ ] Camera starts at reasonable default view showing entire scene
- [ ] No TypeScript errors in UI context
- [ ] Component follows component architecture (co-location, types file)
- [ ] Run cleanup-protocol.mdc and verify all items pass

## 12. Handoff notes

**What the next phase needs:**

Phase 3 (Usability) requires:
- Working Three.js scene with all surfaces rendered
- Selection state (selectedNodeId) accessible to other components
- Camera controls functional
- Node model available in UI context
- Node-to-mesh mapping for manipulating visibility and materials
- Access to scene and meshes for implementing isolation and transparency

**How to consume:**

Phase 3 will:
- Use selectedNodeId to determine which nodes to isolate or dim
- Access node model to find parent/child relationships for focus isolation
- Modify mesh materials to implement dimming (reduce opacity or desaturate)
- Toggle mesh visibility to hide non-focused nodes
- Add transparency to occluded nodes (nodes behind selected node in Z)
- Read node properties for info panel (name, type, bounds, depth)
- May need to expose scene and meshes via context or props for manipulation

---

## Next Actions Checklist

1. Install Three.js: `pnpm add three @types/three`
2. Create TiltViewer component directory: `app/src/ui/components/TiltViewer/` with these exact files: `tilt-viewer.tsx`, `tilt-viewer.types.ts`, `tilt-viewer.scss` (if needed), `comp-key.ts`
3. In `comp-key.ts` export: `export const compKey = 'tilt-viewer'`
4. In `tilt-viewer.types.ts` define: `export interface TiltViewerProps { layers: Layer[] }` (import Layer from shared/types/layer)
5. Initialize Three.js in tilt-viewer.tsx: create Scene, PerspectiveCamera (FOV: 50), WebGLRenderer with canvas ref
6. Add lights: `new AmbientLight(0xffffff, 0.6)` and `new DirectionalLight(0xffffff, 0.8)` positioned at (100, 200, 100)
7. Create utility function `calculateSceneBounds(layers: Layer[]): { min: Vector3, max: Vector3, center: Vector3, diagonal: number }` in file `app/src/ui/utils/scene-utils.ts`
8. Create function `createMeshFromLayer(layer: Layer, sceneCenter: Vector3): Mesh` that creates PlaneGeometry, applies MeshStandardMaterial, positions correctly, and stores layer.id in userData.layerId
9. Import OrbitControls: `import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'`, initialize with camera and renderer.domElement, enable damping
10. Implement click with Raycaster, listen for canvas click, raycast from mouse, get intersectedMesh.userData.layerId, update `focusedLayerId` state, change material.color to 0x4A90E2 for focused mesh (store mesh reference in Map for quick lookup)

**Critical**: Do NOT create both "NodeModel" and "Layer" types. Use only `Layer` from `shared/types/layer.ts`. Do NOT create duplicate mapper files.
**Naming**: Use `focusedLayerId` (not selectedLayerId) to distinguish from Figma selection. This tracks which layer is highlighted in plugin viewer.

