import { useEffect } from "react"
import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  WebGLRenderer,
} from "three"
import type { RefObject } from "react"
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import type { LayerMeshPair } from "./tilt-viewer.types"

interface UseSkinTextureOptions {
  skinImageUrl: string | null
  settings: SceneSettings
  rendererRef: RefObject<WebGLRenderer | null>
  figmaLayerIdToSlabMeshMap: RefObject<Map<string, LayerMeshPair>>
  skinTextureLoaderRef: RefObject<TextureLoader>
  skinTextureRef: RefObject<Texture | null>
}

export function useSkinTexture({
  skinImageUrl,
  settings,
  rendererRef,
  figmaLayerIdToSlabMeshMap,
  skinTextureLoaderRef,
  skinTextureRef,
}: UseSkinTextureOptions) {
  useEffect(() => {
    const loader = skinTextureLoaderRef.current
    const renderer = rendererRef.current
    let cancelled = false

    const applyTextureToSkinMeshes = (texture: Texture | null, visible: boolean) => {
      figmaLayerIdToSlabMeshMap.current.forEach(({ plane }) => {
        const material = plane.material as MeshBasicMaterial
        material.map = texture
        material.needsUpdate = true
        plane.visible = Boolean(texture) && visible
      })
    }

    const disposeCurrent = () => {
      if (skinTextureRef.current) {
        skinTextureRef.current.dispose()
        skinTextureRef.current = null
      }
      applyTextureToSkinMeshes(null, false)
    }

    if (!skinImageUrl) {
      disposeCurrent()
      return
    }

    const existingTexture = skinTextureRef.current
    const existingSource =
      (existingTexture?.userData as { sourceUrl?: string } | undefined)?.sourceUrl
    if (existingTexture && existingSource === skinImageUrl) {
      applyTextureToSkinMeshes(existingTexture, settings.skinEnabled)
      return
    }

    loader.load(
      skinImageUrl,
      (texture) => {
        if (cancelled) {
          texture.dispose()
          return
        }
        disposeCurrent()
        texture.wrapS = ClampToEdgeWrapping
        texture.wrapT = ClampToEdgeWrapping
        texture.generateMipmaps = true
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.anisotropy = renderer?.capabilities.getMaxAnisotropy?.() ?? 1
        texture.colorSpace = SRGBColorSpace
        texture.userData = { ...(texture.userData ?? {}), sourceUrl: skinImageUrl }

        skinTextureRef.current = texture
        applyTextureToSkinMeshes(texture, settings.skinEnabled)
      },
      undefined,
      (error) => {
        console.error("Failed to load skin texture:", error)
        disposeCurrent()
      }
    )

    return () => {
      cancelled = true
    }
  }, [
    skinImageUrl,
    settings.skinEnabled,
    skinTextureLoaderRef,
    skinTextureRef,
    rendererRef,
    figmaLayerIdToSlabMeshMap,
  ])
}

