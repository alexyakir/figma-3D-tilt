# Critical Lessons Learned - Phase 2 Implementation

**Last Updated:** November 10, 2025  
**Status:** Active - Apply to ALL future phases

---

## Purpose

This document captures mistakes made during Phase 2 implementation and the patterns that prevent them. **Read this before implementing any phase.**

---

## 🎯 Quick Reference Checklist

Before writing code, verify:

- [ ] Using `FigmaCanvasLayerSnapshot` terminology (not `Layer` or `Node`)
- [ ] Smart logic in App.tsx, dumb rendering in components
- [ ] Classnames describe PURPOSE (what it does), not TYPE (what element it is)
- [ ] No useMemo/useCallback for trivial operations
- [ ] Components accept `className` props when appropriate
- [ ] Canvas stays mounted (overlays for empty states, not conditional rendering)
- [ ] Camera coordinates match mesh coordinates (both at origin or both in Figma space)
- [ ] No redundant wrapper divs

---

## 🐛 Bug #1: Camera in Wrong Coordinate Space

**Symptom:** Canvas renders but shows nothing (blank screen with correct data flowing).

**Root cause:** Meshes centered at origin `(0, 0, 0)`, camera positioned at Figma coordinates `(-12320, -962, 1013)`.

**Why it happened:** Coordinate conversion function `convertFigmaCanvasCoordinatesToThreeJSSpace()` centers meshes at origin by subtracting scene center. Camera positioning function added scene center again, putting camera thousands of units away.

**Fix:**
```typescript
// When meshes are centered at origin
camera.position.set(
  distance * Math.cos(angle),  // Not: sceneCenter.x + distance * ...
  distance * Math.sin(angle),
  distance
)
controls.target.set(0, 0, 0)  // Not: controls.target.copy(sceneCenter)
```

**Prevention:** When coordinate conversion centers geometry, camera must work in same centered space. Document this in function comments.

---

## 🐛 Bug #2: Canvas Conditional Rendering

**Symptom:** 3D works on first load, blank on subsequent selections after deselect.

**Root cause:** 
```typescript
if (noData) return <EmptyState />
return <><canvas /></>  // Canvas element destroyed and recreated
```

Three.js initialization useEffect `[]` only runs on component mount. New canvas = no re-run = no Three.js setup.

**Fix:** Canvas always in DOM, overlay empty state.

```typescript
// ✅ CORRECT
return (
  <div>
    <canvas ref={canvasRef} />  {/* Always mounted */}
    {noData && <EmptyStateOverlay />}
  </div>
)
```

**Prevention:** Never conditionally render elements used by imperative libraries (Three.js, D3, Canvas APIs). Keep mounted, toggle visibility/overlays instead.

---

## 🐛 Bug #3: Smart/Dumb Separation Violated

**Symptom:** TiltViewer has 500+ lines, contains buttons, empty states, flow control.

**Root cause:** Didn't enforce separation of concerns. TiltViewer was doing too much.

**Fix:** Created `smart-dumb-pattern.mdc` and refactored:

**App.tsx (Smart):**
- Manages all state
- Decides what to render based on state
- Handles user actions
- Shows loading, empty states, buttons

**TiltViewer (Dumb):**
- Only visualizes
- Always renders when mounted
- No empty states
- No flow control

**Prevention:** Before adding code to a component, ask:
- "Is this deciding WHEN to show something?" → App.tsx
- "Is this deciding HOW to show something?" → Component

Created `.cursor/rules/smart-dumb-pattern.mdc` to enforce this.

---

## 🐛 Bug #4: Overengineering with useMemo

**Symptom:** Code cluttered with useMemo for trivial operations.

**Examples:**
```typescript
// ❌ WRONG
const className = useMemo(() => condition ? "a" : "b", [deps])
const summary = useMemo(() => `${count} items`, [count])
```

**Fix:** Inline or use simple variables/functions.

```typescript
// ✅ CORRECT  
const className = condition ? "a" : "b"
const getSummary = () => `${count} items`
```

**Prevention:** Only use useMemo/useCallback when:
- Expensive computations (array transforms, calculations)
- Preventing child re-renders (stable reference needed)
- Measured performance problem

**Not for:** String concatenation, conditionals, simple object creation.

---

## 🐛 Bug #5: Naming by Element Type

**Symptom:** Classes don't reveal purpose: `-canvas`, `-container`, `-text`, `-div`

**Why wrong:** DevTools shows HTML tag already. Classname should reveal what it DOES, not what it IS.

**Examples:**
```typescript
// ❌ WRONG - describes HTML tag
<canvas className={`${compKey}-canvas`} />
<div className={`${compKey}-container`} />
<span className={`${compKey}-text`} />

// ✅ CORRECT - describes responsibility
<canvas className={`${compKey}-3d-viewport`} />        // 3D interaction area
<div className={`${compKey}-selection-info`} />        // Shows selection state
<span className={`${compKey}-selection-info-label`} /> // Label within info
```

**Question to ask:** "What is this element's job in the product?" not "What HTML tag is it?"

**Prevention:** Updated `styling.mdc` with this rule. Every className must describe business purpose.

---

## 🐛 Bug #6: Missing className Props

**Symptom:** Parent components forced to wrap children just for styling.

**Example:**
```typescript
// ❌ WRONG - forces wrapper
<div className="app-container">
  <TiltViewer />  // No className prop
</div>

// ✅ CORRECT - composable
<TiltViewer className="app-container" />
```

**Fix:** Components accept optional `className` props.

**Exception:** Components with strong identity (their own compKey) don't always need className (TiltViewer uses `compKey="tilt-viewer"`).

**Prevention:** Updated `component-architecture.mdc` with examples.

---

## 🐛 Bug #7: Root className at Wrong Level

**Symptom:** Root container class passed down through component tree as prop.

**Fix:** Apply at mount point:

```typescript
// ✅ CORRECT - index.tsx
createRoot(document.getElementById('root')!).render(
  <App className="figma-3d-tilt" />
)
```

**Prevention:** Root styles = root mount, not component concern.

---

## 🐛 Bug #8: Shadcn Import Paths

**Symptom:** `npx shadcn add` generated wrong imports: `@/app/ui/utils` instead of `@/ui/utils`

**Fix:** Updated `components.json` aliases to match tsconfig.

**Prevention:** After adding ANY shadcn component:
1. Check imports in generated file
2. Fix if needed to use `@/ui/utils` pattern
3. Test build

---

## 📚 Documentation Created

To prevent these issues in future phases, created:

1. **`.cursor/rules/smart-dumb-pattern.mdc`**
   - Enforces separation of concerns
   - Decision tree for where code belongs
   - Anti-patterns to avoid

2. **Updated `styling.mdc`**
   - Name by PURPOSE, not element type
   - Critical rule with examples

3. **Updated `component-architecture.mdc`**
   - className props for composability
   - No forced wrappers

---

## 🎓 Principles Extracted

### 1. Simplicity Over Cleverness
- Inline trivial calculations
- Don't extract variables for single-use values
- No premature optimization

### 2. Descriptive Over Generic
- Names reveal business purpose
- Context is always clear (Figma vs ThreeJS vs UI state)
- No ambiguous shortcuts

### 3. Separation of Concerns
- Smart components orchestrate
- Dumb components render
- Never mix the two

### 4. Imperative Library Patterns
- Keep rendering elements mounted
- Use overlays for state changes
- Coordinate spaces must align

---

## ✅ When to Reference This Document

- **Starting any new phase** - Review checklist
- **Adding new components** - Check separation pattern
- **Naming anything** - Verify it's purposeful
- **Debugging blank screens** - Check coordinate spaces
- **Seeing overengineered code** - Simplify it

---

## 🔄 This Document is Living

Add new lessons as they're learned. Keep it actionable. Each entry should have:
- Clear symptom
- Root cause explanation  
- Fix with code example
- Prevention strategy

