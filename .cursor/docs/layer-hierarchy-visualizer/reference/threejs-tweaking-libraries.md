# Three.js Tweaking Libraries Research

## Purpose

For Phase 2 (MVP View), we need a GUI library to expose **tweakable settings** for rapid experimentation with:
- Materials (color, opacity, metalness, roughness)
- Lighting (position, intensity, color)
- Depth/spacing between layers
- Camera (FOV, position, limits)
- Controls (orbit speed, zoom limits, damping)
- Geometry (surface thickness, bevel)

## Recommended Libraries

### 1. **lil-gui** (Recommended for Production)

**What it is:** Lightweight, modern successor to dat.GUI

**Pros:**
- ✅ Tiny bundle size (~17KB minified)
- ✅ TypeScript support out of the box
- ✅ Modern API, actively maintained
- ✅ No dependencies
- ✅ Clean, minimal UI
- ✅ Easy to hide in production (add/remove programmatically)

**Cons:**
- ⚠️ Vanilla JS (requires manual React integration)

**Installation:**
```bash
pnpm add lil-gui
```

**Usage Example:**
```typescript
import GUI from 'lil-gui'

const gui = new GUI()
const settings = {
  surfaceColor: '#cccccc',
  depthScale: 10,
  ambientLightIntensity: 0.6,
  cameraFOV: 50
}

gui.addColor(settings, 'surfaceColor').onChange((value) => {
  // Update all surface materials
})

gui.add(settings, 'depthScale', 1, 50).onChange((value) => {
  // Recalculate layer depths
})

gui.add(settings, 'ambientLightIntensity', 0, 2, 0.1)
gui.add(settings, 'cameraFOV', 20, 120)

// Hide in production
if (import.meta.env.PROD) {
  gui.hide()
}
```

**Best for:** Final production with optional dev tools

---

### 2. **Leva** (Recommended for React/Development)

**What it is:** React-first GUI panel built by Poimandres (creators of react-three-fiber)

**Pros:**
- ✅ Perfect React integration (hooks-based)
- ✅ Beautiful, modern design
- ✅ TypeScript support
- ✅ Plugins ecosystem
- ✅ Built for React Three Fiber workflow
- ✅ Responsive, mobile-friendly
- ✅ Easy conditional rendering

**Cons:**
- ⚠️ Larger bundle size (~60KB)
- ⚠️ React-specific (not usable with vanilla Three.js easily)

**Installation:**
```bash
pnpm add leva
```

**Usage Example:**
```typescript
import { useControls } from 'leva'

function TiltViewer() {
  const { 
    surfaceColor, 
    depthScale, 
    ambientLightIntensity,
    cameraFOV 
  } = useControls({
    surfaceColor: { value: '#cccccc', label: 'Surface Color' },
    depthScale: { value: 10, min: 1, max: 50, step: 1, label: 'Depth Scale' },
    ambientLightIntensity: { value: 0.6, min: 0, max: 2, step: 0.1 },
    cameraFOV: { value: 50, min: 20, max: 120, step: 5 }
  })
  
  // Values update automatically when controls change
  return (
    <Canvas>
      <ambientLight intensity={ambientLightIntensity} />
      {/* Use other values for materials, camera, etc. */}
    </Canvas>
  )
}
```

**Best for:** Development with React Three Fiber

---

### 3. **dat.GUI** (Legacy, Not Recommended)

**What it is:** Original Three.js GUI library, now deprecated

**Status:** ⚠️ No longer maintained, superseded by lil-gui

**Why mention it:** You'll see it in older Three.js examples, but don't use it for new projects.

---

## Recommendation for Figma 3D Tilt

### Phase 2 (Development)

**Use: lil-gui**

**Rationale:**
1. **We're using vanilla Three.js** (not react-three-fiber), so Leva's React-specific features aren't needed
2. **Lightweight** - Won't bloat the plugin bundle
3. **TypeScript support** - Matches our TypeScript setup
4. **Easy to hide** - Can add during development, hide or remove for production
5. **No framework lock-in** - Works with any Three.js setup

### Implementation Strategy

**Create Development Settings Panel:**
```typescript
// app/src/ui/utils/dev-settings.ts (only in development)

import GUI from 'lil-gui'
import type { Layer } from '../../shared/types/layer'

export interface SceneSettings {
  // Materials
  surfaceColor: string
  surfaceOpacity: number
  surfaceMetalness: number
  surfaceRoughness: number
  focusedLayerColor: string
  
  // Depth & Spacing
  depthScale: number
  surfaceThickness: number
  
  // Lighting
  ambientLightIntensity: number
  ambientLightColor: string
  directionalLightIntensity: number
  directionalLightColor: string
  directionalLightX: number
  directionalLightY: number
  directionalLightZ: number
  
  // Camera
  cameraFOV: number
  cameraInitialDistance: number
  
  // Controls
  orbitSpeed: number
  orbitDamping: number
  zoomSpeed: number
  minZoom: number
  maxZoom: number
  panEnabled: boolean
  
  // Background
  backgroundColor: string
  fogEnabled: boolean
  fogColor: string
  fogNear: number
  fogFar: number
}

export const DEFAULT_SETTINGS: SceneSettings = {
  // Materials
  surfaceColor: '#CCCCCC',
  surfaceOpacity: 1.0,
  surfaceMetalness: 0.0,
  surfaceRoughness: 0.7,
  focusedLayerColor: '#4A90E2',
  
  // Depth & Spacing
  depthScale: 10,
  surfaceThickness: 0.5,
  
  // Lighting
  ambientLightIntensity: 0.6,
  ambientLightColor: '#FFFFFF',
  directionalLightIntensity: 0.8,
  directionalLightColor: '#FFFFFF',
  directionalLightX: 100,
  directionalLightY: 200,
  directionalLightZ: 100,
  
  // Camera
  cameraFOV: 50,
  cameraInitialDistance: 1.5, // multiplier of scene diagonal
  
  // Controls
  orbitSpeed: 1.0,
  orbitDamping: 0.1,
  zoomSpeed: 1.0,
  minZoom: 0.5,
  maxZoom: 5.0,
  panEnabled: false,
  
  // Background
  backgroundColor: '#2C2C2C',
  fogEnabled: false,
  fogColor: '#000000',
  fogNear: 10,
  fogFar: 1000,
}

export function createDevSettingsGUI(
  settings: SceneSettings,
  onChange: (settings: SceneSettings) => void
): GUI | null {
  // Only in development
  if (import.meta.env.PROD) return null
  
  const gui = new GUI({ title: '3D Tilt Settings' })
  
  // Materials folder
  const materials = gui.addFolder('Materials')
  materials.addColor(settings, 'surfaceColor').onChange(() => onChange(settings))
  materials.add(settings, 'surfaceOpacity', 0, 1, 0.1).onChange(() => onChange(settings))
  materials.add(settings, 'surfaceMetalness', 0, 1, 0.1).onChange(() => onChange(settings))
  materials.add(settings, 'surfaceRoughness', 0, 1, 0.1).onChange(() => onChange(settings))
  materials.addColor(settings, 'focusedLayerColor').onChange(() => onChange(settings))
  
  // Depth folder
  const depth = gui.addFolder('Depth & Spacing')
  depth.add(settings, 'depthScale', 1, 50, 1).onChange(() => onChange(settings))
  depth.add(settings, 'surfaceThickness', 0.1, 5, 0.1).onChange(() => onChange(settings))
  
  // Lighting folder
  const lighting = gui.addFolder('Lighting')
  lighting.add(settings, 'ambientLightIntensity', 0, 2, 0.1).onChange(() => onChange(settings))
  lighting.addColor(settings, 'ambientLightColor').onChange(() => onChange(settings))
  lighting.add(settings, 'directionalLightIntensity', 0, 2, 0.1).onChange(() => onChange(settings))
  lighting.addColor(settings, 'directionalLightColor').onChange(() => onChange(settings))
  lighting.add(settings, 'directionalLightX', -500, 500, 10).onChange(() => onChange(settings))
  lighting.add(settings, 'directionalLightY', -500, 500, 10).onChange(() => onChange(settings))
  lighting.add(settings, 'directionalLightZ', -500, 500, 10).onChange(() => onChange(settings))
  
  // Camera folder
  const camera = gui.addFolder('Camera')
  camera.add(settings, 'cameraFOV', 20, 120, 5).onChange(() => onChange(settings))
  camera.add(settings, 'cameraInitialDistance', 0.5, 5, 0.1).onChange(() => onChange(settings))
  
  // Controls folder
  const controls = gui.addFolder('Controls')
  controls.add(settings, 'orbitSpeed', 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, 'orbitDamping', 0, 0.5, 0.05).onChange(() => onChange(settings))
  controls.add(settings, 'zoomSpeed', 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, 'minZoom', 0.1, 2, 0.1).onChange(() => onChange(settings))
  controls.add(settings, 'maxZoom', 2, 10, 0.5).onChange(() => onChange(settings))
  controls.add(settings, 'panEnabled').onChange(() => onChange(settings))
  
  // Background folder
  const background = gui.addFolder('Background')
  background.addColor(settings, 'backgroundColor').onChange(() => onChange(settings))
  background.add(settings, 'fogEnabled').onChange(() => onChange(settings))
  background.addColor(settings, 'fogColor').onChange(() => onChange(settings))
  background.add(settings, 'fogNear', 1, 500, 10).onChange(() => onChange(settings))
  background.add(settings, 'fogFar', 100, 2000, 50).onChange(() => onChange(settings))
  
  // Collapse all folders by default
  materials.close()
  depth.close()
  lighting.close()
  camera.close()
  controls.close()
  background.close()
  
  return gui
}
```

---

## Usage in TiltViewer

```typescript
// app/src/ui/components/TiltViewer/tilt-viewer.tsx

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { createDevSettingsGUI, DEFAULT_SETTINGS, type SceneSettings } from '../../utils/dev-settings'

export function TiltViewer({ figmaLayers }: TiltViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [settings, setSettings] = useState<SceneSettings>(DEFAULT_SETTINGS)
  
  useEffect(() => {
    // Create dev GUI (only in development)
    const gui = createDevSettingsGUI(settings, (newSettings) => {
      setSettings({ ...newSettings })
    })
    
    return () => {
      gui?.destroy()
    }
  }, [])
  
  useEffect(() => {
    // Initialize Three.js scene with current settings
    // Update scene when settings change
    
    // Apply materials
    materials.color.set(settings.surfaceColor)
    materials.opacity = settings.surfaceOpacity
    materials.metalness = settings.surfaceMetalness
    materials.roughness = settings.surfaceRoughness
    
    // Apply lighting
    ambientLight.intensity = settings.ambientLightIntensity
    ambientLight.color.set(settings.ambientLightColor)
    
    // Apply camera
    camera.fov = settings.cameraFOV
    camera.updateProjectionMatrix()
    
    // Apply controls
    controls.rotateSpeed = settings.orbitSpeed
    controls.dampingFactor = settings.orbitDamping
    controls.zoomSpeed = settings.zoomSpeed
    controls.minDistance = settings.minZoom * sceneSize
    controls.maxDistance = settings.maxZoom * sceneSize
    controls.enablePan = settings.panEnabled
    
    // Apply background/fog
    scene.background = new THREE.Color(settings.backgroundColor)
    if (settings.fogEnabled) {
      scene.fog = new THREE.Fog(
        settings.fogColor,
        settings.fogNear,
        settings.fogFar
      )
    } else {
      scene.fog = null
    }
    
  }, [settings, figmaLayers])
  
  return <canvas ref={canvasRef} />
}
```

---

## Benefits

✅ **Rapid Experimentation** - Tweak values in real-time without code changes  
✅ **Visual Feedback** - Immediately see how settings affect the 3D view  
✅ **Find Sweet Spots** - Discover optimal values for lighting, spacing, etc.  
✅ **Document Decisions** - Settings become self-documenting  
✅ **Easy to Remove** - Can hide or strip from production builds  
✅ **Share Settings** - Export values to share with team or document  

---

## Production Strategy

For production, either:
1. **Hide the GUI** but keep the code (in case you need it later)
2. **Remove the GUI** and hard-code optimal settings found during development
3. **Create user preferences** exposing only the most important settings (not all dev tweaks)

**Recommended:** Option 1 for Phase 2, Option 3 for Phase 5 (user-facing settings)

