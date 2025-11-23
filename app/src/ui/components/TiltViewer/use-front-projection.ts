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

interface UseFrontProjectionOptions {
  projectorImageUrl: string | null
  settings: SceneSettings
  rendererRef: RefObject<WebGLRenderer | null>
  layerIdToMeshMap: RefObject<Map<string, LayerMeshPair>>
  projectorTextureLoaderRef: RefObject<TextureLoader>
  projectorTextureRef: RefObject<Texture | null>
}

export function useFrontProjectionTexture({
  projectorImageUrl,
  settings,
  rendererRef,
  layerIdToMeshMap,
  projectorTextureLoaderRef,
  projectorTextureRef,
}: UseFrontProjectionOptions) {
  useEffect(() => {
    const loader = projectorTextureLoaderRef.current
    const renderer = rendererRef.current
    let cancelled = false

    const applyTextureToPlanes = (texture: Texture | null, visible: boolean) => {
      layerIdToMeshMap.current.forEach(({ plane }) => {
        const material = plane.material as MeshBasicMaterial
        material.map = texture
        material.needsUpdate = true
        plane.visible = Boolean(texture) && visible
      })
    }

    const disposeCurrent = () => {
      if (projectorTextureRef.current) {
        projectorTextureRef.current.dispose()
        projectorTextureRef.current = null
      }
      applyTextureToPlanes(null, false)
    }

    if (!projectorImageUrl) {
      disposeCurrent()
      return
    }

    const existingTexture = projectorTextureRef.current
    const existingSource =
      (existingTexture?.userData as { sourceUrl?: string } | undefined)?.sourceUrl
    if (existingTexture && existingSource === projectorImageUrl) {
      applyTextureToPlanes(existingTexture, settings.projectorEnabled)
      return
    }

    loader.load(
      projectorImageUrl,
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
        texture.userData = { ...(texture.userData ?? {}), sourceUrl: projectorImageUrl }

        projectorTextureRef.current = texture
        applyTextureToPlanes(texture, settings.projectorEnabled)
      },
      undefined,
      (error) => {
        console.error("Failed to load projector texture:", error)
        disposeCurrent()
      }
    )

    return () => {
      cancelled = true
    }
  }, [
    projectorImageUrl,
    settings.projectorEnabled,
    projectorTextureLoaderRef,
    projectorTextureRef,
    rendererRef,
    layerIdToMeshMap,
  ])
}

