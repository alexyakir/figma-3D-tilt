# Phase 5: Performance and Packaging Plan

## 1. Phase summary

**Phase name**: Performance and Packaging  
**Goal**: Optimize rendering for large selections, add view presets and keyboard shortcuts for efficiency, integrate core Figma plugin commands, and create concise documentation for designers.

**Why this phase matters for designers in Figma**: Real-world files can have hundreds of layers. Performance must stay smooth even with complex selections. Keyboard shortcuts make the plugin fast to use. View presets let designers jump to useful angles instantly. Plugin commands integrate the tool into Figma's native workflow. Documentation helps designers get started quickly and understand what they're seeing. This phase transforms a working prototype into a polished, production-ready tool that designers will actually use daily.

## 2. Scope and non-goals

**In scope:**
- Frustum culling to skip rendering off-screen surfaces
- LOD (Level of Detail) decision points for large scenes
- Instancing decision points for repeated geometry
- Smooth transitions when toggling modes or changing selection
- View presets (top view, side view, isometric, default)
- Keyboard shortcuts for common actions (toggle modes, switch views, reset camera)
- Figma plugin commands for quick actions menu
- Brief user documentation (what plugin does, how to use it, what insights mean)
- Performance testing with large selections (100+, 500+ nodes)
- Error handling and edge cases (empty selection, invalid nodes)

**Out of scope:**
- Advanced rendering techniques (shadows, reflections, ambient occlusion)
- Custom shaders or post-processing effects
- Export to external formats (GLTF, OBJ, etc.)
- Animated transitions (basic instant transitions are enough)
- Collaborative features or sharing 3D views
- Plugin settings panel or preferences persistence
- A/B testing or analytics

## 3. Objectives and acceptance criteria

**Objectives:**
- Maintain 30+ fps with selections up to 500 nodes
- Reduce rendering workload by culling off-screen surfaces
- Provide instant access to useful camera positions via presets
- Make all features accessible via keyboard for speed
- Integrate plugin into Figma's command palette for discoverability
- Create clear, concise documentation that explains value in designer terms
- Handle edge cases gracefully with helpful error messages
- Prepare plugin for distribution and real-world use

**Acceptance criteria:**
- [ ] Frustum culling skips rendering surfaces outside camera view
- [ ] Performance testing shows 30+ fps with 100 nodes, acceptable performance (20+ fps) with 500 nodes
- [ ] View presets instantly position camera: Top (looking down), Side (looking from edge), Isometric (angled), Default (entry view)
- [ ] Keyboard shortcuts work: I (toggle isolation), T (toggle transparency), S (toggle insights), 1-4 (view presets), R (reset camera)
- [ ] Plugin commands in Figma: "Open 3D Tilt View", "Analyze Structure", "Reset View"
- [ ] Documentation includes: what plugin does, how to select and explore, what each mode does, what insights mean, keyboard shortcuts
- [ ] Empty selection shows helpful message instead of blank scene
- [ ] Large selections (500+ nodes) show warning and option to proceed or cancel
- [ ] Error states handled gracefully with clear messages
- [ ] Smooth transitions when toggling modes (fade materials over 200ms)

## 4. Inputs and outputs

**Inputs this phase expects from Phase 4:**
- Complete working plugin with all features implemented
- Node model, scene rendering, interaction modes, insights
- Toggle controls for all optional features
- Visual overlay system (badges, highlights)
- Info panel and insights panel
- TiltViewer component managing scene

**Outputs this phase produces:**
- Production-ready plugin package
- Optimized rendering pipeline with culling
- View preset system with camera positions
- Keyboard shortcut system
- Figma plugin commands registered
- User documentation (README or in-plugin help)
- Performance benchmarks and limits documented
- Error handling for all edge cases
- Polished, distributable product

## 5. Source of truth and mapping rules

**Conceptual model:**

Performance optimizations are transparent to the user—they don't change behavior, just make it faster. View presets are shortcuts to useful camera positions, not new features. Keyboard shortcuts map to existing actions. Documentation explains the mental model designers should have when using the plugin.

**Frustum culling logic:**
- Each frame, calculate camera frustum (view volume)
- For each mesh, check if bounding box intersects frustum
- If outside frustum, set mesh.visible = false (skip rendering)
- If inside frustum, set mesh.visible = true (render normally)
- Respect mode visibility state (isolation, etc.) as override

**View preset positions:**
- Calculate scene bounds (min/max x, y, z across all nodes)
- Calculate scene center and diagonal size
- Top view: camera at (center.x, center.y + distance, center.z), looking down at center
- Side view: camera at (center.x + distance, center.y, center.z), looking at center
- Isometric view: camera at (center.x + distance, center.y + distance, center.z + distance), looking at center
- Default view: balanced angled position showing all three axes clearly
- Distance calculated to fit entire scene in view with margin

**Keyboard shortcut mapping:**
- I: Toggle isolation mode
- T: Toggle transparency mode
- S: Toggle insights (statistics)
- 1: Top view preset
- 2: Side view preset
- 3: Isometric view preset
- 4: Default view preset
- R: Reset camera to default position
- Esc: Clear selection
- H: Toggle help/shortcuts panel

**Plugin command mapping:**
- "3D Tilt: Open View" → Opens plugin UI, builds model from selection
- "3D Tilt: Analyze Structure" → Opens plugin with insights panel visible
- "3D Tilt: Reset View" → Resets camera and clears all modes

## 6. Designer experience

Designer has a complex page with 200+ layers selected. Plugin builds the 3D view—rendering is smooth even with many surfaces. Designer presses "1" to jump to top view, seeing the layout as if looking down at the canvas. Designer presses "3" for isometric view, getting a clear spatial perspective.

Designer toggles isolation mode with "I" key—instant response, no lag. Designer presses "T" for transparency—surfaces fade smoothly over a brief moment, not jarring.

Designer right-clicks in Figma and selects "3D Tilt: Analyze Structure" from the command menu. Plugin opens with insights panel already visible, showing detected issues immediately.

Designer encounters an empty selection. Plugin shows friendly message: "Select a frame, group, or page to view its 3D structure." Designer selects a massive component with 800 layers. Plugin warns: "This selection has 800 layers. Rendering may be slow. Continue?" Designer can proceed or cancel.

Designer presses "H" to see keyboard shortcuts. Compact panel lists all shortcuts with icons. Designer quickly learns the most useful ones and becomes efficient.

This is the polished experience: fast, intuitive, integrated, helpful.

## 7. Three.js tweak points

**Frustum culling enabled**: Whether to use frustum culling (default: yes for selections > 50 nodes)

**Culling update frequency**: How often to recalculate visible nodes (default: every frame, can reduce to every 3 frames if needed)

**LOD distance thresholds**: Distances to switch between detail levels if LOD implemented (default: not implemented in MVP, note as future optimization)

**Instancing threshold**: Node count above which to consider instancing (default: 200+ identical-sized nodes)

**Transition duration**: Length of material fade transitions (default: 200ms)

**Transition easing**: Easing function for transitions (default: ease-in-out)

**View preset distances**: Camera distance multiplier for presets (default: 1.5× scene diagonal)

**View preset animation**: Whether camera animates to preset or jumps instantly (default: instant, can add smooth animation)

**Performance warning threshold**: Node count that triggers performance warning (default: 500 nodes)

**Max node limit**: Hard limit for safety (default: 1000 nodes, refuse to render above this)

**FPS display**: Debug overlay showing current frame rate (default: off, enable for testing)

**Render stats**: Memory and geometry stats (default: off, enable for profiling)

## 8. Plan options

**Option A: Basic frustum culling only**
- Approach: Implement frustum culling to skip off-screen surfaces, leave all other rendering as-is from earlier phases
- Trade-offs: Simple to implement, moderate performance gain (30-50% reduction in rendered nodes), doesn't help with very large on-screen selections
- When to choose: If typical selections are under 200 nodes and culling provides sufficient performance

**Option B: Full optimization suite (culling + LOD + instancing)**
- Approach: Implement frustum culling plus level-of-detail system plus geometry instancing for repeated shapes
- Trade-offs: Complex to implement, significant performance gain for large selections, may introduce visual artifacts, harder to maintain
- When to choose: If plugin must handle 500+ node selections smoothly and we have time for thorough optimization

**Selected: Option A (basic frustum culling only)**

Rationale: Follows "predictable performance" and "prefer simple geometry first" principles. Frustum culling provides significant benefit with minimal complexity. LOD and instancing are premature optimization for MVP—most real-world selections will be under 200 nodes. If profiling shows need for more optimization after real-world use, can add in future update. Ship working product first, optimize based on actual usage data.

## 9. Risks and mitigations

**Risk: Frustum culling calculation itself becomes bottleneck with many nodes**
- Mitigation: Use Three.js built-in frustum culling (mesh.frustumCulled = true). Let engine optimize. Only implement custom logic if profiling shows need.

**Risk: Smooth transitions cause frame rate drops during mode toggles**
- Mitigation: Keep transitions short (200ms). Use requestAnimationFrame. Test with large selections. If needed, skip transitions for selections > 200 nodes.

**Risk: View presets position camera incorrectly for certain scene shapes (very wide or very tall)**
- Mitigation: Calculate distance based on scene diagonal and camera FOV. Add margin factor (1.5×). Test with various aspect ratios. Allow manual zoom adjustment after preset.

**Risk: Keyboard shortcuts conflict with Figma's native shortcuts**
- Mitigation: Only bind shortcuts when plugin UI has focus. Use uncommon keys (I, T, S) that Figma doesn't use. Document any conflicts. Test thoroughly.

**Risk: Plugin commands don't appear in Figma's quick actions menu**
- Mitigation: Verify manifest.json includes menu items. Test in development mode. Follow Figma's plugin documentation exactly. Provide fallback (open plugin from plugins menu).

**Risk: Documentation is too long and designers don't read it**
- Mitigation: Keep documentation concise (1 page max). Use bullet points. Show keyboard shortcuts in-app (H key). Provide visual examples. Focus on value, not technical details.

**Risk: Large selections crash plugin or Figma**
- Mitigation: Set hard limit (1000 nodes). Warn at 500 nodes. Test with extreme cases. Add try-catch around rendering. Fail gracefully with clear error message.

**Risk: Performance varies dramatically across different machines**
- Mitigation: Test on various hardware (M1 Mac, Intel Mac, older machines if possible). Document minimum requirements. Provide option to reduce quality if needed.

## 10. Validation and success metrics

**What we will test:**
- Select 50 nodes, verify frame rate stays above 30 fps during orbit and zoom
- Select 100 nodes, verify frame rate stays above 30 fps
- Select 500 nodes, verify frame rate above 20 fps (acceptable) and warning is shown
- Press 1-4 keys, verify camera moves to correct preset positions instantly
- Press I, T, S keys, verify modes toggle correctly
- Add plugin commands to Figma, verify they appear in quick actions and work correctly
- Test frustum culling by rotating camera with many nodes, verify only visible nodes render
- Toggle modes with 200 nodes, verify transitions are smooth
- Test empty selection, verify helpful message appears
- Test with 1000+ nodes, verify warning and option to cancel
- Read documentation, verify it's clear and covers all features

**How we know it works:**
- Frame rate counter shows 30+ fps in typical use (use stats.js or similar)
- Subjective feel: interactions feel responsive, not laggy
- View presets position camera usefully showing entire scene
- Keyboard shortcuts respond instantly
- Plugin commands work from Figma's quick actions menu
- No crashes or errors with large selections
- Documentation enables new user to use plugin in under 2 minutes

**Smallest proof:**

Select a frame with 150 layers. Verify smooth 30+ fps during orbit. Press "1" for top view—camera instantly repositions. Press "I" to toggle isolation—mode changes immediately. Check frustum culling: rotate view so half of scene is off-screen, verify performance improves. Open Figma quick actions (Cmd+/), type "3D Tilt", verify commands appear. Select plugin, verify it opens correctly. Press "H", verify shortcuts panel appears. Read documentation in under 1 minute, understand what plugin does.

## 11. Review checklist

- [ ] Frustum culling implemented (or Three.js built-in enabled)
- [ ] Performance tested with 50, 100, 200, 500 node selections
- [ ] Frame rates documented for each test case
- [ ] View presets implemented: Top, Side, Isometric, Default
- [ ] Camera distance calculation based on scene bounds
- [ ] Keyboard shortcuts bound: I, T, S, 1-4, R, H, Esc
- [ ] Shortcuts only active when plugin has focus
- [ ] Smooth transitions implemented for mode toggles (200ms fade)
- [ ] Plugin commands registered in manifest.json
- [ ] Commands tested in Figma quick actions menu
- [ ] Documentation written covering: purpose, usage, modes, insights, shortcuts
- [ ] Help panel component created showing shortcuts
- [ ] Empty selection handled with friendly message
- [ ] Large selection warning implemented (500+ nodes)
- [ ] Hard limit enforced (1000 nodes max)
- [ ] Error handling for all edge cases with clear messages
- [ ] All components follow architecture standards
- [ ] TypeScript compiles with zero errors
- [ ] Run cleanup-protocol.mdc and verify all items pass

## 12. Handoff notes

**What happens after this phase:**

Plugin is production-ready for distribution. Next steps:
- Package plugin for Figma Community or private distribution
- Create marketing materials (screenshots, demo video, description)
- Gather user feedback from real designers using the plugin
- Monitor performance issues in real-world files
- Iterate based on feedback: additional insight types, new view modes, improved performance
- Consider advanced features: export views, annotations, comparison mode

**How to maintain:**

Code is clean, documented, and follows workspace rules. Each component is self-contained. Future developers can:
- Add new insight types by extending detection logic in insights.ts
- Add new view presets by adding camera positions to presets system
- Add new keyboard shortcuts by extending keydown handler
- Optimize further by profiling and targeting bottlenecks
- Reference phase plans to understand original intent and architecture decisions

---

## Next Actions Checklist

1. Enable Three.js built-in frustum culling on all meshes: `mesh.frustumCulled = true`
2. Implement performance testing utility that measures FPS with various node counts (50, 100, 200, 500)
3. Calculate scene bounds utility: `getSceneBounds(nodeModel)` returning min/max x, y, z and center point
4. Create view preset camera positions based on scene bounds: top, side, isometric, default
5. Implement keyboard shortcut handler with event listener for I, T, S, 1-4, R, H, Esc keys (only when plugin focused)
6. Add smooth transition utility for material opacity changes: `transitionMaterial(mesh, targetOpacity, duration)`
7. Register plugin commands in manifest.json: "Open 3D Tilt View", "Analyze Structure", "Reset View"
8. Create help panel component showing keyboard shortcuts (toggle with H key)
9. Add error handling: empty selection message, large selection warning (500+ nodes), hard limit (1000 nodes)
10. Write concise documentation in README.md covering plugin purpose, usage flow, modes, insights explanations, and keyboard shortcuts in under 1 page

