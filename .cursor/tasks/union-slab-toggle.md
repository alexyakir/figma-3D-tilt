# Animated Union Slab Expansion Toggle

## Goal

Add a Switch + Label control in the ActionBar that toggles whether UNION boolean operation slabs are expanded or collapsed. **The expansion/collapse must animate smoothly**, providing the same tactile feedback as the slab spacing slider.

## Current State

- The ActionBar already has a slider that controls `slabSpacingScale`
- When the slider moves, the topography animates smoothly (slabs move in z-space)
- `FigmaLayer` objects have a `booleanOperation` field that can be `'UNION'`

## Desired Behavior

**Default (collapsed):** UNION slabs sit at their parent's depth level (flattened into parent)

**Expanded:** UNION slabs show at their original computed depth, causing the topography to adjust and potentially add more elevation layers to accommodate them

**Critical requirement:** The transition between collapsed and expanded states must **animate** the z-positions of affected slabs. When the user toggles the switch:

1. The UNION slabs should smoothly move from parent depth → original depth (or vice versa)
2. The rest of the topography should gracefully adjust to accommodate the new positions
3. Camera angle, position, and rotation must remain unchanged during the transition
4. The animation should feel similar to dragging the slab spacing slider

## UX Reference

Think of it like the slider interaction: when you move the slider, slabs don't teleport - they smoothly spread apart or compress. The union expansion toggle should have that same animated quality.

## Constraints

- Switch is only visible when visualizing (same as the slider)
- Reset to collapsed state when clearing or receiving new layer data
- Follow existing component patterns and styling conventions
