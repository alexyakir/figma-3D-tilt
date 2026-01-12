---
trigger: always_on
---

# Figma Tilt: Project Vision

A Figma plugin that transforms flat design hierarchies into explorable 3D scenes.

## Core Purpose
Think of this as an **X-ray for design files**. It's diagnostic, not decorative. We show how a Figma design is built, revealing nesting depth, redundant wrappers, and stacking logic.

## 3D Representation Terminology
- **Slab**: A 3D box representing one Figma node. Uniform thickness, varying Z-position.
- **Skin**: A textured fragment on a slab's front face showing its actual appearance. Skins are fragmented to only show visible pixels.
- **Topography**: The stepped 3D terrain we build. Slabs sit at discrete elevation levels like plateaus. Overlapping nodes rise to separate levels; non-overlapping nodes share the same plateau.

## Depth Assignment Algorithm
1. **Physical Overlap**: If nodes overlap in 2D, they MUST separate in 3D.
2. **Permeability**: Flow-positioned nodes ignore floating absolute subtrees to prevent "staircase effects".
3. **Absolute Barrier**: Absolute nodes float above grounded flow siblings.

---

# Coding Standards & Standards

## Naming (Non-Negotiable)
- **Two Worlds**: Figma-world and Plugin-world are conceptually separate. Actions and objects from one world shouldn't bleed into the other's naming. Figma has *selections*, the plugin has *focus*. Figma has *layers*, the plugin has *slabs*.
- **Disambiguate Shared Vocabulary**: Terms like "layer", "node", "selection" exist in both worlds. Always prefix to clarify origin: `figmaLayer`, `slabNode`, `uiSelection`.

## Styling (compKey Pattern)
- **compKey Format**: `${compKey}-element-modifier` (single dashes only).
- **Idiomatic First**: When using a framework, follow its standard patterns. Don't force a framework solution when plain code is simpler.
- **Semantic Names**: Name by PURPOSE, not by element type.
- **CSS Ownership**: AI provides semantic class names (empty selectors if needed). Never write styles unless explicitly asked.

## Code Philosophy
- **Functional First**: Prefer pure functions, immutability, and declarative patterns over imperative code.
- **Earn Your Abstraction**: Inline logic is fine. Extract into helpers only with proven reuse or genuine complexity.
- **YAGNI**: Build for current requirements. Don't engineer for hypothetical futures.
- **Memoization**: Only for expensive computations or stable references—never by default.

---

# Technical Architecture

## Dual-Context Environment
Plugin (Platform) and UI run in separate environments with no shared memory.
- **Platform (Figma Sandbox)**: Uses Figma API, no DOM. Handles logic, geometry calculation, and Figma events.
- **UI (Iframe)**: Uses React/DOM, no Figma API. Handles rendering, user interaction, and state visualization.
- **Communication**: PostMessage only. Messages must be serializable (no class instances or live nodes).

## Component Design
1. **Self-Contained**: Co-locate implementation, types, and styles in a component folder.
2. **Smart/Dumb Pattern**:
- **Smart (Orchestrators)**: Manage "what" to see (loading states, view switching, data fetching).
- **Dumb (Views)**: Manage "how" it looks (3D scene, UI chrome, animations).
3. **Stateless Default**: Push state up. Keep local state only for immediate UX feedback (e.g., hover/drag).
4. **Flat DOM**: Avoid wrappers. Pass `className` to components instead of wrapping. Prefer style overrides over adding wrapper elements for behavior changes.
5. **Internal Determination**: Never pass props or logic from outside if they can be reliably derived from existing internal data. Keep component APIs minimal and self-sufficient.

## Utilities vs Hooks
- **Feature Hooks**: Business logic specific to a component (e.g., `useSlabSpacing`) MUST be co-located with that component.
- **Shared Hooks**: Generic React logic (e.g., `useWindowSize`) belongs in `ui/utils/`. Flatten where possible—avoid single-file folders like `ui/hooks/`.
