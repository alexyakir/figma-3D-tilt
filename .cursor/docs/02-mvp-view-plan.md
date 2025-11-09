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
- Click on a surface to select it and provide visual feedback
- Maintain structure over polish: clarity trumps aesthetics
- Create explorable 3D scene matching figma-tilt-project.mdc vision

**Acceptance criteria:**
- [ ] All visible nodes from model appear as 3D surfaces (planes)
- [ ] Surfaces positioned at correct locations matching Figma bounds
- [ ] Surfaces stacked at correct depths matching paint order
- [ ] Designer can click and drag to orbit around scene
- [ ] Designer can scroll to zoom in and out
- [ ] Clicking a surface highlights it visually (color or outline change)
- [ ] Scene renders at acceptable frame rate (30+ fps) for selections under 100 nodes
- [ ] Camera starts at reasonable default position showing entire scene
- [ ] Coordinate system correctly converts Figma top-left origin to Three.js center origin

## 4. Inputs and outputs

**Inputs this phase expects from Phase 1:**
- Complete node model with all properties
- Node bounds (x, y, width, height) and depth values
- NodeModel and Bounds type definitions from shared layer
- Message protocol delivering node tree from platform to UI
- Selection change notifications

**Outputs this phase produces for Phase 3:**
- Working Three.js scene with rendered surfaces
- TiltViewer component managing scene lifecycle
- Selection state tracking (selectedNodeId)
- Camera controls functional and responsive
- Node-to-mesh mapping for click detection
- Foundation for adding isolation and transparency features

## 5. Source of truth and mapping rules

**Conceptual model:**

The Three.js scene is a read-only view of the node model. Scene does not mutate model—it only renders what the model describes. All user interactions update selection state, which triggers visual updates in scene.

**Scene structure:**
- One Three.js scene containing all meshes
- One mesh (PlaneGeometry + Material) per node in model
- Mesh userData stores node id for click detection
- Camera positioned to view entire scene from angled perspective
- Lights configured for clear visibility without dramatic shadows

**Mapping rules from model to scene:**

1. Receive node model via message from platform
2. Calculate scene bounds (min/max x, y, z across all nodes)
3. Calculate scene center point
4. For each node in model:
   - Create PlaneGeometry with width and height from node.bounds
   - Position mesh at (bounds.x, bounds.y, depth) converted to Three.js coordinates
   - Apply material with base color (can vary by node type or use neutral default)
   - Store node.id in mesh.userData.nodeId for selection lookup
   - Add mesh to scene
5. Position camera to view entire scene with comfortable margin
6. On click: raycast from mouse to scene, find intersected mesh, read nodeId from userData
7. Update selectedNodeId state, change highlighted mesh material

**Coordinate conversion:**

Figma uses top-left origin with +Y down. Three.js uses center origin with +Y up.
- X: Figma x - sceneCenter.x → Three.js x
- Y: -(Figma y - sceneCenter.y) → Three.js y (flip sign)
- Z: depth → Three.js z (no conversion needed)

## 6. Designer experience

Designer selects a frame or group in Figma. Plugin UI shows a 3D scene with all layers rendered as flat surfaces stacked in space. Surfaces are positioned where they appear in Figma, stacked by paint order with visible separation.

Designer clicks and drags to orbit around the scene—viewing from different angles reveals which layers sit on top and which are behind. Designer scrolls to zoom in for detail or out for overview.

Designer clicks a surface to select it—the surface changes color or shows an outline. Designer can see at a glance: "These three buttons are stacked on top of this card background, which sits on the main frame."

This is the first "aha" moment: hierarchy becomes tangible and spatial.

## 7. Three.js tweak points

**Surface thickness**: Depth of each plane geometry (default: thin like paper, 0.5 units)

**Material type**: MeshStandardMaterial or MeshBasicMaterial (default: MeshStandardMaterial for better lighting)

**Material base color**: Default color for all surfaces (default: neutral light gray #CCCCCC)

**Material opacity**: Transparency level (default: fully opaque 1.0, all surfaces solid)

**Node type colors**: Optional color mapping by node type (frames blue, groups green, shapes gray, text yellow)

**Depth scale multiplier**: Global scale applied to all depth values (default: 1.0, increase for more separation)

**Background color**: Scene background (default: dark gray #2C2C2C for contrast with light surfaces)

**Ambient light intensity**: Overall scene brightness (default: 0.6)

**Directional light intensity**: Highlight intensity from angled light (default: 0.8)

**Directional light position**: Where top light comes from (default: slightly above and to side)

**Camera FOV**: Field of view in degrees (default: 50)

**Camera initial position**: Starting camera location (default: angled view 45 degrees, distance based on scene bounds)

**Orbit controls damping**: Smoothness of rotation (default: enabled with factor 0.1)

**Zoom limits**: Min and max camera distance (default: prevent getting too close or too far)

**Pan enabled**: Allow dragging to move scene center (default: disabled for simplicity, orbit only)

**Selection highlight color**: Color for selected surface (default: bright blue #4A90E2)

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
2. Create TiltViewer component directory structure: `ui/components/TiltViewer/` with tilt-viewer.tsx, tilt-viewer.types.ts, comp-key.ts
3. Initialize Three.js scene, camera (PerspectiveCamera), and renderer (WebGLRenderer) in TiltViewer component
4. Add ambient light (AmbientLight) and directional light (DirectionalLight) to scene
5. Create function to calculate scene bounds and center from node model
6. Create function to convert node bounds and depth to Three.js mesh with correct positioning
7. Implement coordinate system conversion (Figma to Three.js)
8. Add OrbitControls from three/examples/jsm/controls/OrbitControls
9. Implement click detection with Raycaster, update selection state, and change material color for highlight
10. Handle window resize to update renderer size and camera aspect ratio, test with simple selection, and verify surfaces match Figma layout

