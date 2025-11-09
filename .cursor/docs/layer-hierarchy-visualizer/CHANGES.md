# Documentation Organization - Changes Log

## 2024 - Documentation Restructure

### What Changed

**1. Folder Structure Reorganization**

**Before:**
```
.cursor/docs/
  ├── 00-naming-conventions.md
  ├── 00-phase1-fixes-applied.md
  ├── 01-foundations-plan.md
  ├── 01-foundations-test.md
  ├── 02-mvp-view-plan.md
  ├── 03-usability-plan.md
  ├── 04-insights-plan.md
  └── 05-performance-and-packaging-plan.md
```

**After:**
```
.cursor/docs/layer-hierarchy-visualizer/
  ├── README.md (navigation guide)
  ├── CHANGES.md (this file)
  ├── reference/
  │   ├── 00-naming-conventions.md
  │   └── threejs-tweaking-libraries.md
  ├── completed/
  │   ├── 01-foundations-plan.md
  │   ├── 01-foundations-test.md
  │   └── 00-phase1-fixes-applied.md
  └── upcoming/
      ├── 02-mvp-view-plan.md
      ├── 03-usability-plan.md
      ├── 04-insights-plan.md
      └── 05-performance-and-packaging-plan.md
```

**Why:**
- **Clear separation** between completed and upcoming work
- **Reference materials** easily accessible
- **Project-focused naming** ("layer-hierarchy-visualizer" not "figma-3d-tilt")
- **Cleaner upcoming folder** - only shows what's left to do

---

### 2. Naming Clarification

**Plugin Name vs Project Name:**
- **Plugin Name** (user-facing): "Figma 3D Tilt"
- **Project Name** (internal): "Layer Hierarchy Visualizer"

**Rationale:**
- "3D Tilt" is catchy for users
- "Layer Hierarchy Visualizer" accurately describes what we're building technically
- Repository remains `figma-3D-tilt` (matches plugin name)
- Documentation uses project name (more descriptive)

---

### 3. Phase 2 Enhancements

**Added comprehensive tweakable settings section:**

- **7 categories** of settings (60+ individual parameters)
  - Materials (appearance, colors, metalness, roughness)
  - Depth & Spacing (z-axis layout)
  - Lighting (ambient, directional, position)
  - Camera (FOV, distance, presets)
  - Controls (orbit, zoom, pan, damping)
  - Background & Atmosphere (color, fog)
  - Grid & Helpers (development aids)

- **Development GUI recommendation: lil-gui**
  - Lightweight (17KB)
  - TypeScript support
  - Easy to hide in production
  - Full implementation example provided

- **Benefits:**
  - Rapid iteration without code rebuilds
  - Real-time visual feedback
  - Find optimal values for all parameters
  - Document decisions as code

**Reference documents created:**
- `reference/threejs-tweaking-libraries.md` - Full research on GUI options
- Includes code examples for implementation
- Comparison of lil-gui vs Leva vs dat.GUI

---

### 4. New Reference Materials

**Created:**
- `README.md` - Navigation and quick links
- `threejs-tweaking-libraries.md` - GUI library research and recommendations
- `CHANGES.md` - This file, tracking documentation evolution

**Purpose:**
- Make documentation self-explanatory
- Provide clear entry point for new contributors
- Document decisions and rationale

---

## How to Navigate

- **Start here**: `README.md` for overview and navigation
- **Reference materials**: `reference/` for architecture and tools
- **Completed phases**: `completed/` for implementation history
- **Next steps**: `upcoming/` for phases ready to implement

---

## Current Status

**✅ Completed**: Phase 1 - Foundations  
**📋 Next**: Phase 2 - MVP View (ready to start, enhanced with comprehensive settings)

---

## Future Organization

As phases complete:
1. Move plan from `upcoming/` to `completed/`
2. Add testing documentation
3. Add fixes/improvements documentation
4. Update README.md current status

Keep `upcoming/` clean and focused on **what's not done yet**.

