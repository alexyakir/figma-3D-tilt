# Phase 1: Foundations Plan

## 1. Phase summary

**Phase name**: Foundations  
**Goal**: Establish the source of truth data model that mirrors Figma's layer tree and define mapping rules from Figma nodes to 3D depth positions.

**Why this phase matters for designers in Figma**: Designers need accurate representation of their actual layer structure. What they see in 3D must match what exists in Figma, with no invented nodes or reordered layers. This phase builds the foundation that makes spatial visualization trustworthy and useful.

## 2. Scope and non-goals

**In scope:**
- Data model capturing node properties, bounds, visibility, paint order, and parent-child relationships
- Mapping functions extracting serializable data from Figma nodes
- Depth calculation strategy using paint order as z-axis position
- Message protocol updates to carry node tree data from platform to UI
- Type definitions for the model in shared layer

**Out of scope:**
- 3D rendering or visualization
- Camera controls or interaction
- Visual styling or materials
- Performance optimizations
- Insights or analysis features
- User interface components

## 3. Objectives and acceptance criteria

**Objectives:**
- Create clean node model representing Figma layers as serializable data
- Map Figma selection to model with all necessary properties
- Calculate depth positions that respect paint order deterministically
- Ensure model is single source of truth for all future phases
- Maintain dual-context architecture boundaries

**Acceptance criteria:**
- [ ] Selecting a frame in Figma (Figma UI selection) produces complete layer tree in the model
- [ ] Each node has bounds (x, y, width, height), visibility, and paint order
- [ ] Parent-child relationships are preserved exactly as in Figma
- [ ] Sibling nodes are ordered by their paint order in Figma
- [ ] Depth values increase with paint order (later siblings = higher z)
- [ ] Model data is serializable and crosses platform/UI boundary cleanly
- [ ] Model includes node type, name, and Figma ID for identification
- [ ] Invisible nodes are excluded from model
- [ ] Message protocol delivers complete tree structure to UI

## 4. Inputs and outputs

**Inputs this phase expects:**
- Existing message protocol for selection changes
- Figma selection API access via platform context
- Current selection manager detecting changes
- Dual-context architecture already in place

**Outputs this phase produces:**
- NodeModel type definitions in shared layer
- Bounds type definition (x, y, width, height)
- Mapping functions in platform layer converting Figma nodes to model
- Depth calculation utility assigning z positions
- Updated message types carrying full node tree data
- Tree traversal logic processing selected node and descendants

## 5. Source of truth and mapping rules

**Conceptual model:**

The node model is a flat list of nodes with references, where each node represents one Figma layer. This approach keeps serialization simple while preserving tree relationships.

**Node structure:**
- `id`: Figma node ID (string)
- `name`: Layer name as shown in Figma
- `type`: Figma node type (FRAME, GROUP, RECTANGLE, TEXT, etc.)
- `bounds`: Object with x, y, width, height (absolute coordinates)
- `visible`: Boolean from Figma visibility
- `parentId`: ID of parent node (null for root)
- `childrenIds`: Array of child node IDs (empty for leaves)
- `paintOrder`: Sibling index (0 = bottom, higher = top)
- `depth`: Calculated z-position in 3D space

**Mapping rules from Figma nodes:**

1. Start from selected node in Figma (the root)
2. Traverse all descendants recursively using node.children
3. For each node, extract bounds from node.absoluteBoundingBox (fallback to absoluteRenderBounds if null)
4. Extract visibility from node.visible (skip invisible nodes and their children)
5. Extract type from node.type, name from node.name, id from node.id
6. For siblings, use index in parent.children array as paintOrder
7. Calculate depth: root at z=0, each child at parentDepth + (paintOrder × depthStep)
8. Build flat array with parent references and children ID arrays
9. Stop traversal at invisible nodes (exclude entire invisible branches)

**Depth calculation formula:**
- Root node: depth = 0
- Child node: depth = parent.depth + (node.paintOrder × depthStep)
- depthStep is a constant (configurable, suggest starting at 10 units)

## 6. Designer experience

Designer selects a frame, group, or page in Figma. Plugin extracts the complete layer tree and builds the data model. No visual output yet—this phase establishes the data structure foundation.

Designer sees no change in the plugin UI during this phase, but behind the scenes, the accurate model of their layer structure is being built and transmitted to the UI context. The foundation is ready for 3D rendering in Phase 2.

## 7. Three.js tweak points

Not applicable in this phase—no rendering occurs yet. 

**For future phases:**
- `depthStep`: Spacing constant between paint order levels (controls vertical separation in 3D)

## 8. Plan options

**Option A: Flat node list with parent references**
- Approach: Single array of all nodes, each node has parentId string and childrenIds string array
- Trade-offs: Simple to iterate, easy to serialize, requires lookups for tree traversal, minimal memory overhead
- When to choose: If we need fast flat iteration and simple message passing across platform/UI boundary

**Option B: Nested tree structure**
- Approach: Root node contains children array, each child contains its own children recursively
- Trade-offs: Natural tree traversal, matches mental model, more complex serialization, harder to update individual nodes
- When to choose: If we need frequent tree walks and parent-child queries without lookups

**Selected: Option A (flat list with parent references)**

Rationale: Easier to serialize across platform/UI boundary, simpler to update individual nodes without deep cloning, and we can build tree views on demand when needed for specific operations.

## 9. Risks and mitigations

**Risk: Figma bounds may be null for some node types (vectors, certain effects)**
- Mitigation: Use absoluteRenderBounds as fallback, or calculate from children bounds for groups. Document nodes that lack bounds.

**Risk: Paint order might not match visual stacking in complex cases with blend modes**
- Mitigation: Use parent.children array order which Figma maintains for paint order. This is the source of truth.

**Risk: Large selections could produce huge node trees (1000+ nodes)**
- Mitigation: Set reasonable depth limit (suggest 15 levels max) and document the limit. Warn if limit is reached.

**Risk: Model becomes out of sync if Figma selection changes during processing**
- Mitigation: Rebuild entire model on every Figma selection change event (`figma.on('selectionchange')`). Keep processing fast.

**Risk: TypeScript boundaries might allow platform code in UI or vice versa**
- Mitigation: Use project references correctly (tsconfig.plugin.json vs tsconfig.app.json). Verify shared layer has no environment-specific imports.

## 10. Validation and success metrics

**What we will test:**
- Select simple frame with 3 visible layers, verify model has 4 nodes (frame + 3 children)
- Select nested group (frame > group > shape), verify parent-child links are correct
- Select frame with one invisible layer, verify invisible layer excluded from model
- Verify paint order matches: first child has paintOrder 0, last child has highest number
- Select empty frame, verify model has only the frame node
- Select deeply nested structure, verify depth values increase consistently

**How we know it works:**
- Log model structure to console with clear formatting
- Manually verify against Figma layers panel
- Check depth values increase with paint order
- Confirm all nodes have required properties (no undefined values)
- Verify serialization by checking message in UI context

**Smallest proof:**
Select a frame with 2 overlapping rectangles named "Bottom" and "Top". Confirm model shows 3 nodes (frame + 2 rectangles), with correct paintOrder values (0 for Bottom, 1 for Top), and depth values reflecting this order (Bottom has lower z, Top has higher z).

## 11. Review checklist

- [x] NodeModel type defined in shared layer with all required fields
- [x] Bounds type defined with x, y, width, height
- [x] Mapping function converts Figma selection to model correctly
- [x] Tree traversal processes all visible descendants
- [x] Model includes all required properties for each node
- [x] Depth calculation assigns z values based on paint order
- [x] Message protocol updated to carry complete node tree
- [x] Invisible nodes and their children are excluded
- [x] Parent-child relationships preserved exactly
- [x] Sibling order matches Figma paint order
- [x] Model is fully serializable (no functions, no Figma node references)
- [x] Manual test with simple selection produces correct model (ready for testing - see 01-foundations-test.md)
- [x] TypeScript compiles with zero errors in both platform and UI contexts
- [x] Run cleanup-protocol.mdc and verify all items pass

## 12. Handoff notes

**What the next phase needs:**

Phase 2 (MVP View) requires:
- Complete node model with all properties populated
- Depth values calculated for each node
- Message that delivers model from platform to UI on selection change
- Type definitions available in both platform and UI contexts via shared layer
- Stable data structure (changes should be additive only)

**How to consume:**

Phase 2 will:
- Receive model data via message listener in UI context
- Use node bounds (x, y, width, height) for geometry positioning
- Use depth values for z-axis placement in Three.js scene
- Use node type and name for visual identification
- Use id for selection tracking and highlighting
- Use parentId and childrenIds for tree operations (focus, isolation)

---

## Next Actions Checklist

1. Create `shared/types/node-model.ts` with NodeModel and Bounds type definitions
2. Add `depthStep` constant to shared layer (suggest 10 as starting value)
3. Create `platform/figma-api/node-mapper.ts` with function to convert single Figma node to NodeModel
4. Create tree traversal function in node-mapper that recursively processes selected node and descendants
5. Implement depth calculation in node-mapper using paintOrder and parent depth
6. Update `shared/messages.ts` to include NodeTreeData message type with nodes array
7. Modify `platform/figma-api/selection-manager.ts` to build model on selection change
8. Send node tree to UI via postMessage when model is ready
9. Add error handling for null bounds and missing properties
10. Test with simple frame selection, log model to console, and verify structure matches Figma layers panel exactly

