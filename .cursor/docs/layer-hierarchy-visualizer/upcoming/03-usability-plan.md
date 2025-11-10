# Phase 3: Usability Plan

---

## ⚠️ CRITICAL: Apply Phase 2 Lessons

Before implementing Phase 3, **review Phase 2 Implementation Lessons** in `02-mvp-view-plan-v2.md`.

**Key guardrails for Phase 3:**

1. **✅ Use correct terminology**: `FigmaCanvasLayerSnapshot`, not `Layer`
2. **✅ Smart/Dumb separation**: New UI controls (toggles, info panel) go in App.tsx or dedicated components, NOT in TiltViewer
3. **✅ Name by purpose**: Classes like `-isolation-controls`, `-layer-info-panel`, NOT `-container` or `-div`
4. **✅ Don't overengineer**: No useMemo for simple operations, inline trivial calculations
5. **✅ Accept className props**: All new components should be composable
6. **✅ Keep canvas mounted**: Never conditionally unmount the Three.js canvas

**New components expected:**
- `LayerInfoPanel` (dumb - just displays data)
- `ViewerControls` (dumb - just renders toggles)
- App.tsx manages state for isolation/transparency modes

---

## 1. Phase summary

**Phase name**: Usability  
**Goal**: Add focus isolation, sibling dimming, transparent rendering of occluded layers, and a compact info panel to help designers navigate and understand complex layer structures.

**Why this phase matters for designers in Figma**: When looking at a complex scene with many layers, designers need to focus on what matters. Isolating a selected node and its children lets them study one section without distraction. Showing occluded layers transparently reveals hidden content. The info panel provides concrete details—name, type, position, depth—grounding spatial exploration in Figma's familiar language. This transforms the 3D view from interesting to genuinely useful for daily work.

## 2. Scope and non-goals

**In scope:**
- Focus isolation mode that shows only selected node and its descendants
- Dim mode that reduces opacity of non-selected nodes
- Transparency for occluded layers (layers behind selected node in Z-order)
- Compact info panel showing selected node details
- Toggle controls for isolation and transparency modes
- Visual feedback for active modes
- Smooth material updates when selection changes

**Out of scope:**
- Structural insights or issue detection
- Automated cleanup suggestions
- Performance optimizations
- Smooth animations or transitions
- View presets or camera positions
- Keyboard shortcuts
- Batch operations on multiple nodes

## 3. Objectives and acceptance criteria

**Objectives:**
- Allow designers to isolate focus on one section of hierarchy
- Reduce visual noise by dimming irrelevant nodes
- Reveal what's hidden behind selected layers
- Provide concrete node information in Figma vocabulary
- Keep all interactions optional and toggleable
- Maintain educational purpose: help designers understand their structure

**Acceptance criteria:**
- [ ] Isolation mode hides all nodes except selected node and its descendants
- [ ] Dim mode reduces opacity of non-selected siblings and their descendants
- [ ] Transparency mode shows occluded layers (behind selected in Z) with reduced opacity
- [ ] Info panel displays: node name, type, bounds (x, y, width, height), depth, paint order
- [ ] Toggle buttons for isolation and transparency modes work correctly
- [ ] Toggling isolation shows/hides appropriate nodes instantly
- [ ] Toggling transparency changes materials of occluded nodes
- [ ] Selection changes update info panel immediately
- [ ] Modes can be combined (isolation + transparency together)
- [ ] Exiting isolation restores all nodes to visibility
- [ ] Info panel is compact and non-intrusive

## 4. Inputs and outputs

**Inputs this phase expects from Phase 2:**
- Working Three.js scene with all surfaces rendered in TiltViewer component
- Focus state (`focusedLayerId: string | null`) accessible via React state for plugin UI interactions
- Layers array from Phase 1 (`Layer[]` from `shared/types/layer.ts`) stored in UI state (built from Figma selection)
- Layer-to-mesh mapping (suggest `Map<string, Mesh>` keyed by layer.id) for manipulating materials
- Camera controls functional (OrbitControls)
- TiltViewer component at `app/src/ui/components/TiltViewer/tilt-viewer.tsx`
- Scene utilities at `app/src/ui/utils/scene-utils.ts`

**Important**: 
- Continue using `Layer` type and `layerId` naming consistently. Do NOT introduce new naming like "node" or "nodeId".
- Use `focusedLayerId` (not selectedLayerId) to distinguish from Figma selection. This tracks which layer user clicked in plugin viewer.

**Outputs this phase produces for Phase 4:**
- Focus isolation logic using node hierarchy
- Material manipulation utilities for dimming and transparency
- LayerInfoPanel component displaying node details
- ViewerControls component with mode toggles
- Foundation for adding insight overlays and badges
- Established patterns for showing/hiding subsets of nodes

## 5. Source of truth and mapping rules

**Conceptual model:**

The node model remains the source of truth. UI modes (isolation, transparency) are views that filter or modify how the model is rendered without changing the model itself. Info panel reads from model, never from Three.js scene state.

**Isolation logic:**
- When node is selected, calculate visible set: selected node + all descendants
- Get descendant IDs by traversing childrenIds recursively from selected node
- Hide all meshes not in visible set (set mesh.visible = false)
- Show all meshes in visible set (set mesh.visible = true)
- When isolation is toggled off, show all meshes

**Dim logic:**
- When node is selected, calculate dim set: all nodes except selected node and its ancestors/descendants
- For each mesh in dim set, reduce material opacity to 0.3 or change color to desaturated gray
- For selected node and its subtree, use full opacity and normal color
- When dim mode is off, restore all materials to normal

**Transparency for occlusion:**
- When node is selected, find all nodes with depth < selected node's depth (behind it in Z)
- Apply transparent material (opacity 0.4) to occluded nodes
- Keep selected node and nodes in front (depth > selected depth) at full opacity
- When transparency mode is off, restore all materials to normal

**Info panel data mapping:**
- Read from layers array using `focusedLayerId` as lookup: `const focusedLayer = layers.find(l => l.id === focusedLayerId)`
- Display layer.name exactly as stored (string)
- Display layer.type formatted: "FRAME" → "Frame", "RECTANGLE" → "Rectangle", etc. (create formatLayerType utility)
- Display layer.bounds as "Position: {x}, {y} • Size: {width} × {height}" (round to integers)
- Display layer.depth as "Depth: {depth}" (round to 1 decimal)
- Display layer.paintOrder as "Paint order: {paintOrder}"
- If `focusedLayerId` is null, show "No layer focused" message

**Terminology**: "Focused layer" = layer clicked in plugin viewer. Different from Figma selection.

## 6. Designer experience

Designer has a 3D scene open with many layers visible. Designer clicks a button in the UI to select it. Info panel appears showing the button's name, type (Frame), position, and depth. Designer sees at a glance where this button lives in the structure.

Designer toggles isolation mode. Everything except the button and its children (icon + text) disappears. Designer can now focus on just this button's internal structure without distraction from the rest of the page.

Designer toggles transparency mode while looking at the button. The card behind the button becomes semi-transparent, revealing it's there but emphasizing the button. Designer rotates the view to see the button sits on top of the card, which sits on a background frame—all visible at once through strategic transparency.

Designer toggles isolation off. The full scene returns. Designer selects a different layer to study. The info panel updates. The exploration continues—each mode helping the designer understand relationships and structure.

Learning moment: "I didn't realize this icon was nested three frames deep inside the button."

## 7. Three.js tweak points

**Dim mode opacity**: Opacity level for dimmed nodes (default: 0.3, range 0.1 to 0.5)

**Dim mode desaturation**: Whether to desaturate colors or just reduce opacity (default: opacity only)

**Transparency mode opacity**: Opacity for occluded layers (default: 0.4, range 0.2 to 0.6)

**Transparency threshold**: Z-depth difference to consider a layer occluded (default: any depth less than selected)

**Info panel position**: Where panel appears (default: top-right corner, fixed)

**Info panel background**: Panel background color and opacity (default: dark semi-transparent)

**Info panel font size**: Text size for readability (default: 12px, medium weight)

**Transition speed**: How fast materials change when toggling modes (default: instant, can add smooth transitions later)

**Isolation fade**: Whether to fade out or instantly hide non-isolated nodes (default: instant hide)

**Selected node highlight preservation**: Whether selected node keeps highlight color in isolation mode (default: yes, maintains context)

## 8. Plan options

**Option A: Modify existing mesh materials directly**
- Approach: When toggling modes, iterate through all meshes and change their material.opacity or material.color properties directly
- Trade-offs: Simple to implement, no additional memory overhead, materials update immediately, may cause performance issues with many nodes
- When to choose: If selections are small (under 50 nodes) and we want straightforward code

**Option B: Swap between pre-created material instances**
- Approach: Create normal, dimmed, and transparent material instances upfront, swap mesh.material when modes change
- Trade-offs: More memory overhead (3 materials per node), faster mode switching, cleaner separation of concerns, easier to manage material states
- When to choose: If we need fast mode toggling and selections can be large (50+ nodes)

**Selected: Option A (modify existing materials directly)**

Rationale: Simpler to implement for MVP, lower memory footprint, acceptable performance for typical selections. Material property changes are fast in Three.js. Can optimize to Option B in Phase 5 if profiling shows performance issues. Prioritizes getting the feature working over premature optimization.

## 9. Risks and mitigations

**Risk: Isolation logic incorrectly calculates descendants, hiding relevant nodes**
- Mitigation: Write explicit tree traversal function with tests. Verify against simple known structures first (frame > group > shape). Use node model's childrenIds array as source of truth.

**Risk: Material opacity changes don't render correctly (transparency sorting issues)**
- Mitigation: Set material.transparent = true when changing opacity. Enable renderer depthWrite correctly. Test with various viewing angles. May need to adjust renderOrder for correct transparency sorting.

**Risk: Info panel blocks view of scene or important controls**
- Mitigation: Position panel in corner with compact design. Make panel draggable or collapsible as future enhancement. Test with various screen sizes.

**Risk: Toggling modes feels slow or janky with many nodes**
- Mitigation: Profile with realistic selections. If needed, batch material updates or use requestAnimationFrame. Document recommended node limits.

**Risk: Combined modes (isolation + transparency) create confusing visual state**
- Mitigation: Define clear priority rules. Test each combination. Provide visual feedback for active modes. Document expected behavior.

**Risk: Transparency makes it hard to see what's selected**
- Mitigation: Always keep selected node at full opacity regardless of mode. Maintain highlight color for selected node. Provide clear visual hierarchy.

**Risk: Info panel data is out of sync with visual selection**
- Mitigation: Update info panel immediately when selection changes. Use same selectedNodeId for both visual highlight and panel data. Single source of truth.

## 10. Validation and success metrics

**What we will test:**
- Select a nested node, toggle isolation, verify only that node and descendants remain visible
- Toggle isolation off, verify all nodes return
- Select a node, toggle dim mode, verify siblings are dimmed but selected node is clear
- Select a node, toggle transparency, verify nodes behind it (lower Z) become transparent
- Combine isolation and transparency, verify both work together
- Select different nodes quickly, verify info panel updates correctly
- Check info panel displays all expected fields (name, type, bounds, depth, paint order)
- Test with deeply nested structure (5+ levels), verify isolation traverses correctly

**How we know it works:**
- Visual inspection: isolated view shows only expected nodes
- Interaction: toggling modes feels immediate and predictable
- Info panel: data matches what we see in Figma layers panel
- No visual glitches or sorting issues with transparency
- Modes are clearly explained (tooltips or labels)

**Smallest proof:**

Select a frame with 3 buttons, where each button contains an icon. Toggle isolation on the second button. Verify only that button and its icon are visible. Toggle transparency. Verify the first button (behind in Z-order) becomes semi-transparent. Check info panel shows button name, type, position, depth. Toggle isolation off. Verify all 3 buttons return to view.

## 11. Review checklist

- [ ] Tree traversal function calculates descendants correctly from node model
- [ ] Isolation mode shows/hides correct nodes based on selection
- [ ] Dim mode reduces opacity of non-selected nodes appropriately
- [ ] Transparency mode identifies occluded nodes by Z-depth comparison
- [ ] Material properties update correctly (opacity, transparent flag set)
- [ ] LayerInfoPanel component created in ui/components/LayerInfoPanel/
- [ ] Info panel displays all required node properties
- [ ] Info panel updates immediately when selection changes
- [ ] ViewerControls component created with toggle buttons for modes
- [ ] Toggle buttons provide visual feedback for active state
- [ ] Modes can be combined without conflicts
- [ ] Selected node maintains highlight in all modes
- [ ] No transparency sorting glitches at various camera angles
- [ ] Component follows architecture standards (co-location, types files, compKey)
- [ ] Styling uses compKey pattern and appropriate SCSS/Tailwind mix
- [ ] TypeScript compiles with zero errors
- [ ] Run cleanup-protocol.mdc and verify all items pass

## 12. Handoff notes

**What the next phase needs:**

Phase 4 (Insights) requires:
- Working node model with hierarchy traversal utilities
- Access to node properties for analysis (bounds, childrenIds, paintOrder)
- Visual overlay system for badges or highlights (can extend material system)
- Pattern for optional, toggleable features (similar to isolation/transparency toggles)
- Info panel pattern that can be extended with insights
- Foundation for detecting structural issues using node relationships

**How to consume:**

Phase 4 will:
- Analyze node model to detect stray layers, redundant wrappers, deep nesting
- Add insight badges or overlays to flagged nodes in scene
- Extend info panel or create separate insights panel with explanations
- Use similar toggle pattern for showing/hiding insights
- Reference node hierarchy utilities from this phase for detection logic
- May color-code or outline nodes with detected issues

---

## Next Actions Checklist

1. Create utility in `app/src/ui/utils/layer-utils.ts`: export function `getDescendantIds(layerId: string, layers: Layer[]): string[]` that recursively collects all descendant IDs using childrenIds
2. Create LayerInfoPanel component directory: `app/src/ui/components/LayerInfoPanel/` with exact files: `layer-info-panel.tsx`, `layer-info-panel.types.ts`, `layer-info-panel.scss`, `comp-key.ts`
3. In `comp-key.ts`: `export const compKey = 'layer-info-panel'`
4. In `layer-info-panel.types.ts`: `export interface LayerInfoPanelProps { focusedLayer: Layer | null }` (note: "focused" not "selected")
5. In `layer-info-panel.tsx`: display layer name, formatLayerType(layer.type), formatted bounds, depth (1 decimal), paintOrder. Handle null case with "No layer focused in viewer"
6. Create ViewerControls component directory: `app/src/ui/components/ViewerControls/` with exact files: `viewer-controls.tsx`, `viewer-controls.types.ts`, `viewer-controls.scss`, `comp-key.ts`
7. In `comp-key.ts`: `export const compKey = 'viewer-controls'`
8. In `viewer-controls.types.ts`: `export interface ViewerControlsProps { isolationEnabled: boolean; onToggleIsolation: () => void; transparencyEnabled: boolean; onToggleTransparency: () => void }`
9. In `viewer-controls.tsx`: render two toggle buttons using shadcn Button component with variant toggle, clear labels "Isolation" and "Transparency"
10. In parent component (likely App.tsx or TiltViewer): manage state `const [isolationEnabled, setIsolationEnabled] = useState(false)` and `const [transparencyEnabled, setTransparencyEnabled] = useState(false)`, pass to TiltViewer to update mesh visibility/materials based on modes

**Critical**: Use only `Layer` type, `layerId` naming, and `layers` array. Do NOT create "node" variants. Create utility file `layer-utils.ts` (not node-utils.ts). Keep naming consistent throughout.

