# Phase 4: Insights Plan

---

## ⚠️ CRITICAL: Apply Lessons from Phases 1-3

**Before implementing, review:**
- Phase 2 Implementation Lessons in `02-mvp-view-plan-v2.md`
- `smart-dumb-pattern.mdc` for component separation
- `styling.mdc` for naming by purpose

**Mandatory patterns:**

1. **✅ Correct terminology**: Use `FigmaCanvasLayerSnapshot`, `figmaCanvasNodeId`
2. **✅ Smart/Dumb**: 
   - Insight detection logic → Platform or App.tsx (smart)
   - Insight display (badges, panel) → Dedicated components (dumb)
3. **✅ Name by purpose**: 
   - `-issue-badge` not `-badge`
   - `-structural-issue-panel` not `-insights-div`
4. **✅ No overengineering**: Detect issues with simple filters/checks, don't build complex analysis engines
5. **✅ Composable components**: All new UI components accept `className` props

**Component architecture:**
```typescript
// App.tsx orchestrates
const issues = detectStructuralIssues(figmaCanvasLayerSnapshots)
const [showInsights, setShowInsights] = useState(true)

return showInsights && issues.length > 0 ? (
  <StructuralIssuesPanel issues={issues} className="..." />
) : null
```

---

## 1. Phase summary

**Phase name**: Insights  
**Goal**: Detect structural issues in layer hierarchy—stray layers, redundant wrappers, and deep nesting—with one-sentence explanations to help designers clean up their files.

**Why this phase matters for designers in Figma**: Complex files accumulate technical debt: extra groups that serve no purpose, layers positioned far from their logical parents, nested frames six levels deep. These issues slow down work and create confusion. The 3D view makes structure visible, and insights make problems obvious. Each detected issue includes a clear explanation in Figma terms, helping designers understand what's wrong and decide how to fix it. This is the diagnostic moment: "I didn't realize I had 8 layers of nested frames there."

## 2. Scope and non-goals

**In scope:**
- Stray layer detection: nodes positioned far from sibling or parent bounds
- Redundant wrapper detection: single-child groups or frames that add no value
- Deep nesting detection: excessive hierarchy depth that creates complexity
- One-sentence explanation for each detected issue using Figma vocabulary
- Optional toggle to show/hide insights (default: on)
- Visual badges or color coding for flagged nodes in 3D scene
- Insights panel or section in info panel listing detected issues
- Non-intrusive presentation: insights inform but never nag

**Out of scope:**
- Automated cleanup or "fix it" buttons
- Bulk operations on multiple nodes
- Suggestions for how to fix (just identify the issue)
- Overlapping layer detection (visual analysis, not structural)
- Unused component instances or style references
- Performance issues (empty fills, complex effects)
- Z-order conflicts or visual stacking mistakes

## 3. Objectives and acceptance criteria

**Objectives:**
- Identify structural patterns that indicate problems in Figma files
- Explain each issue in one clear sentence using Figma language
- Present insights optionally and non-intrusively
- Help designers learn to recognize these patterns themselves
- Maintain educational purpose: teach, don't automate
- Make issues obvious through 3D spatial representation
- Follow "explainable insights" principle from architecture rules

**Acceptance criteria:**
- [ ] Stray layer detection identifies nodes far from siblings (configurable threshold, suggest 500px)
- [ ] Redundant wrapper detection identifies single-child groups/frames with identical bounds
- [ ] Deep nesting detection identifies hierarchy exceeding depth limit (configurable, suggest 5 levels)
- [ ] Each detected issue has a one-sentence explanation stored with node reference
- [ ] Insights can be toggled on/off without affecting other features
- [ ] Flagged nodes show visual indicator in 3D scene (badge, outline, or color)
- [ ] Insights panel lists all detected issues with node names and explanations
- [ ] Clicking an insight in panel selects the corresponding node in scene
- [ ] Info panel shows insights for currently selected node (if any)
- [ ] No false positives for legitimate design patterns
- [ ] Insights update when selection changes

## 4. Inputs and outputs

**Inputs this phase expects from Phase 3:**
- Layers array (`Layer[]` from `shared/types/layer.ts`) with all properties and hierarchy (built from Figma selection)
- Tree traversal utilities from `app/src/ui/utils/layer-utils.ts` (getDescendantIds function)
- LayerInfoPanel component at `app/src/ui/components/LayerInfoPanel/` that can be extended
- Layer-to-mesh mapping (`Map<string, Mesh>`) for adding visual overlays
- Toggle pattern from ViewerControls component for optional features
- Working focus system with `focusedLayerId` state (tracks which layer is highlighted in plugin viewer)
- TiltViewer component where badges/overlays will be rendered

**Important**: 
- Continue using `Layer` type, `layerId`, and `layers` naming. Do NOT introduce "node" terminology.
- Use `focusedLayerId` (not selectedLayerId) to track plugin UI interactions, distinct from Figma selection.

**Outputs this phase produces for Phase 5:**
- Insight detection algorithms for three structural issues
- Insight data structure (node ID, issue type, explanation)
- SceneStatisticsPanel component showing insights
- Visual badge or color system for flagged nodes
- Toggle control for showing/hiding insights
- Foundation for adding more insight types in future
- Pattern for non-intrusive diagnostic feedback

## 5. Source of truth and mapping rules

**Conceptual model:**

The layers array is analyzed to produce insights. Insights are derived data, not stored in the layers. Re-run detection when layers change (new selection). Insights are optional overlays on the core visualization.

**Insight structure (create in `shared/types/insight.ts`):**
```typescript
export interface Insight {
  layerId: string  // ID of flagged layer
  issueType: "stray-layer" | "redundant-wrapper" | "deep-nesting"
  explanation: string  // One-sentence description
  severity: "info" | "warning"  // For future prioritization
}
```

**Detection results:**
- Function returns `Insight[]` array
- Store in UI state: `const [insights, setInsights] = useState<Insight[]>([])`
- Run detection when layers change: `useEffect(() => { setInsights(detectInsights(layers)) }, [layers])`

**Detection rules:**

**Stray layer detection:**
1. For each layer, calculate center point: `{ x: layer.bounds.x + layer.bounds.width / 2, y: layer.bounds.y + layer.bounds.height / 2 }`
2. Find all siblings: `const siblings = layers.filter(l => l.parentId === layer.parentId && l.id !== layer.id)`
3. If layer has siblings (siblings.length > 0), calculate distance from layer center to each sibling center using Euclidean distance: `Math.sqrt((x2-x1)^2 + (y2-y1)^2)`
4. Find minimum distance: `const minDistance = Math.min(...distances)`
5. If minDistance > STRAY_THRESHOLD (constant: 500), create insight: `{ layerId: layer.id, issueType: "stray-layer", explanation: \`This layer is positioned ${Math.round(minDistance)}px from its siblings.\`, severity: "info" }`
6. Skip layers with parentId === null (roots) and layers without siblings

**Redundant wrapper detection:**
1. For each layer where `layer.type === "FRAME" || layer.type === "GROUP"`, check `layer.childrenIds.length`
2. If exactly one child: `if (layer.childrenIds.length === 1)`
3. Get child layer: `const child = layers.find(l => l.id === layer.childrenIds[0])`
4. Compare bounds with tolerance: `const BOUNDS_TOLERANCE = 1` (pixels)
5. Check if bounds match: `Math.abs(parent.bounds.x - child.bounds.x) <= BOUNDS_TOLERANCE && Math.abs(parent.bounds.y - child.bounds.y) <= BOUNDS_TOLERANCE && Math.abs(parent.bounds.width - child.bounds.width) <= BOUNDS_TOLERANCE && Math.abs(parent.bounds.height - child.bounds.height) <= BOUNDS_TOLERANCE`
6. If bounds match, create insight: `{ layerId: layer.id, issueType: "redundant-wrapper", explanation: "This group contains only one child at the same position and size.", severity: "info" }`
7. Note: Phase 1 doesn't capture clip/effects/blend mode properties, so skip this check for MVP. Document as future enhancement.

**Deep nesting detection:**
1. For each layer, calculate hierarchy depth (number of ancestors, not the z-depth property)
2. Create utility function `calculateHierarchyDepth(layerId: string, layers: Layer[]): number` that counts ancestors by following parentId chain until reaching null
3. Define threshold: `const DEEP_NESTING_THRESHOLD = 5` (levels)
4. For each layer: `const hierarchyDepth = calculateHierarchyDepth(layer.id, layers)`
5. If `hierarchyDepth > DEEP_NESTING_THRESHOLD && layer.childrenIds.length === 0` (leaf nodes only)
6. Create insight: `{ layerId: layer.id, issueType: "deep-nesting", explanation: \`This layer is nested ${hierarchyDepth} levels deep, making the structure complex.\`, severity: "warning" }`
7. Skip intermediate containers (layers with children) to avoid flagging entire branches

## 6. Designer experience

Designer has a 3D scene open showing a page with multiple sections. Designer sees small badges on a few nodes—some are highlighted with a subtle color. Designer opens the insights panel and sees:

- "Background Group (redundant wrapper): This group contains only one child at the same position and size."
- "Icon Layer (stray layer): This layer is positioned 650px from its siblings."
- "Button Label (deep nesting): This layer is nested 7 levels deep, making the structure complex."

Designer clicks the "Icon Layer" insight. The scene rotates to that node, selects it, and highlights it. Designer orbits the view and sees the icon is indeed far from the other icons in the group. Designer thinks: "Why is this one icon so far away? Should it be in a different group?"

Designer toggles insights off to focus on exploration without diagnostic overlays. Designer toggles insights back on when ready to audit the file. The insights are helpful but never intrusive—they inform, they don't nag.

Action taken: Designer returns to Figma, flattens the redundant group, moves the stray icon closer to siblings, and restructures the deeply nested button to reduce complexity.

## 7. Three.js tweak points

**Badge size**: Size of insight badges on nodes (default: small, 10px sphere or icon)

**Badge position**: Where badge appears relative to node (default: top-right corner of bounds)

**Badge color by issue type**: Color coding for different issues (default: yellow for stray, orange for redundant, red for deep nesting)

**Flagged node outline**: Whether to outline flagged nodes (default: subtle outline, 2px)

**Outline color**: Color for flagged node outlines (default: same as badge color)

**Flagged node material**: Whether to change material color slightly (default: no, keep original color, just add badge/outline)

**Badge visibility**: Whether badges always visible or only when insights panel open (default: always visible when insights enabled)

**Stray threshold**: Distance in pixels to consider a layer stray (default: 500px, configurable)

**Deep nesting threshold**: Hierarchy depth to flag as excessive (default: 5 levels, configurable)

**Bounds tolerance**: Pixel difference for considering bounds identical (default: 1px)

**Insight panel position**: Where insights panel appears (default: bottom or side panel)

## 8. Plan options

**Option A: Real-time detection on every render**
- Approach: Run detection algorithms every time scene updates or selection changes, store insights in UI state
- Trade-offs: Always up to date, may cause performance issues with large selections, simple to implement
- When to choose: If selections are small (under 50 nodes) and detection is fast

**Option B: On-demand detection with caching**
- Approach: Run detection once when model is received, cache results, only re-run when model changes or thresholds adjusted
- Trade-offs: Better performance, more complex caching logic, insights may feel delayed on first view
- When to choose: If selections can be large (100+ nodes) and we need consistent performance

**Selected: Option A (real-time detection)**

Rationale: Simpler to implement for MVP, ensures insights are always current, acceptable performance for typical selections under 50 nodes. Detection algorithms are straightforward calculations (distance, bounds comparison, depth counting). Can optimize to Option B in Phase 5 if profiling shows issues. Prioritizes correctness and simplicity over premature optimization.

## 9. Risks and mitigations

**Risk: False positives flag legitimate design patterns as issues**
- Mitigation: Set conservative thresholds. Test with real Figma files. Add exceptions for known patterns (e.g., skip frames with clip content for redundant wrapper detection). Document edge cases.

**Risk: Insights overwhelm designers with too many issues**
- Mitigation: Flag only the most obvious issues. Limit to 3 issue types initially. Make toggle prominent. Default to insights on but allow easy dismissal.

**Risk: Stray layer detection gives false positives for intentionally isolated elements**
- Mitigation: Set reasonable threshold (500px is quite far). Consider making threshold adjustable. Only flag if significantly far from all siblings.

**Risk: Redundant wrapper detection misses wrappers that serve non-obvious purposes**
- Mitigation: Skip wrappers with clip content, effects, blend modes, or opacity < 1. These serve styling or masking purposes. Only flag truly redundant containers.

**Risk: Deep nesting threshold is too strict or too lenient for different use cases**
- Mitigation: Start with 5 levels (reasonable depth). Make threshold configurable. Test with various file complexities. Document reasoning.

**Risk: Badges clutter the 3D view or obscure important nodes**
- Mitigation: Keep badges small and positioned at corners. Use subtle colors. Allow toggling insights off. Test with various node densities.

**Risk: Insights panel takes up too much space or blocks scene**
- Mitigation: Design compact panel. Make it collapsible or draggable. Position to avoid blocking main scene area. Test on various screen sizes.

## 10. Validation and success metrics

**What we will test:**
- Create frame with 2 close rectangles and 1 rectangle 600px away, verify stray detection flags the distant one
- Create group with single child at identical bounds, verify redundant wrapper detection flags it
- Create structure 6 levels deep, verify deep nesting detection flags appropriate nodes
- Toggle insights on/off, verify badges appear/disappear
- Click insight in panel, verify corresponding node is selected in scene
- Test with legitimate patterns (frame with clip content + single child), verify no false positive
- Check all explanations are one sentence and use Figma vocabulary

**How we know it works:**
- Visual inspection: badges appear on expected nodes
- Insights panel: lists all detected issues with clear explanations
- Interaction: clicking insight selects correct node
- No false positives on tested real-world files
- Explanations are clear and actionable

**Smallest proof:**

Create a test frame with:
- 2 buttons close together
- 1 button 700px away (stray)
- 1 group containing single rectangle at same bounds (redundant wrapper)
- 1 text layer nested 6 levels deep

Open in plugin. Verify insights panel shows 3 issues (stray, redundant wrapper, deep nesting). Verify each explanation is clear. Click each insight, verify correct node is selected. Toggle insights off, verify badges disappear. Toggle on, verify they return.

## 11. Review checklist

- [ ] Stray layer detection algorithm implemented with configurable threshold
- [ ] Redundant wrapper detection algorithm implemented with bounds comparison
- [ ] Deep nesting detection algorithm implemented with depth counting
- [ ] Insight data structure defined (nodeId, issueType, explanation, severity)
- [ ] Detection runs when model is received or selection changes
- [ ] SceneStatisticsPanel component created in ui/components/SceneStatisticsPanel/
- [ ] Insights panel displays all detected issues with explanations
- [ ] Clicking insight in panel selects corresponding node in scene
- [ ] Info panel shows insights for selected node (if any flagged)
- [ ] Visual badges added to flagged nodes in 3D scene (positioned at corners)
- [ ] Badge colors differentiate issue types
- [ ] Toggle control for showing/hiding insights works correctly
- [ ] All explanations are one sentence using Figma vocabulary
- [ ] No false positives on tested patterns (clip content, effects, etc.)
- [ ] Component follows architecture standards (co-location, types files, compKey)
- [ ] TypeScript compiles with zero errors
- [ ] Run cleanup-protocol.mdc and verify all items pass

## 12. Handoff notes

**What the next phase needs:**

Phase 5 (Performance and Packaging) requires:
- Working insight detection that can be profiled for performance
- Visual overlay system (badges, outlines) that may need optimization
- Scene with potentially many nodes (100+) for performance testing
- Toggle patterns for all optional features (isolation, transparency, insights)
- Complete feature set ready for optimization and packaging
- User-facing messages and explanations that need documentation

**How to consume:**

Phase 5 will:
- Profile insight detection with large selections to identify bottlenecks
- Optimize rendering of badges if needed (instancing, culling)
- May cache insight results if detection is slow
- Document insight thresholds and how to adjust them
- Create user documentation explaining each insight type
- Package insights as part of complete plugin workflow
- Test insights with real-world complex Figma files

---

## Next Actions Checklist

1. Create `app/src/shared/types/insight.ts` with exact structure: `export interface Insight { layerId: string; issueType: "stray-layer" | "redundant-wrapper" | "deep-nesting"; explanation: string; severity: "info" | "warning" }`
2. Create `app/src/ui/utils/insights.ts` with three detection functions, each returning `Insight[]`
3. Create constants in insights.ts: `const STRAY_THRESHOLD = 500`, `const BOUNDS_TOLERANCE = 1`, `const DEEP_NESTING_THRESHOLD = 5`
4. Implement `detectStrayLayers(layers: Layer[]): Insight[]` with center point calculation, sibling distance measurement, threshold comparison
5. Implement `detectRedundantWrappers(layers: Layer[]): Insight[]` finding single-child FRAME/GROUP with matching bounds within tolerance
6. Implement `calculateHierarchyDepth(layerId: string, layers: Layer[]): number` utility, then `detectDeepNesting(layers: Layer[]): Insight[]` flagging leaves > threshold
7. Create main function: `export function detectInsights(layers: Layer[]): Insight[] { return [...detectStrayLayers(layers), ...detectRedundantWrappers(layers), ...detectDeepNesting(layers)] }`
8. Create SceneStatisticsPanel component directory: `app/src/ui/components/SceneStatisticsPanel/` with exact files: `scene-statistics-panel.tsx`, `scene-statistics-panel.types.ts`, `scene-statistics-panel.scss`, `comp-key.ts`
9. In `comp-key.ts`: `export const compKey = 'scene-statistics-panel'`. In types: `export interface SceneStatisticsPanelProps { insights: Insight[]; layers: Layer[]; onInsightClick: (layerId: string) => void }`
10. In panel: map over insights, display layer name (lookup from layers), explanation, make clickable to call onInsightClick (this focuses the layer in plugin viewer, setting `focusedLayerId`). Add toggle in ViewerControls: `insightsEnabled: boolean; onToggleInsights: () => void`. Test with known structures, verify no false positives.

**Critical**: 
- Use `Layer` type, `layerId` naming throughout. File names: `insight.ts` (not node-insight.ts), `insights.ts` detection file, `layer-utils.ts` utilities. NO duplication.
- When user clicks an insight, it focuses that layer in plugin viewer (updates `focusedLayerId`), not Figma selection.

