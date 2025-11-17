import { useEffect } from "react"
import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  WebGLRenderer,
} from "three"
import type { MutableRefObject } from "react"
import type { SceneSettings } from "../../utils/3d-visualization-styling"
import type { ProjectorUniforms } from "./tilt-viewer.types"

export const EMPTY_PROJECTOR_TEXTURE = new Texture()

interface UseFrontProjectionOptions {
  projectorImageUrl: string | null
  settings: SceneSettings
  rendererRef: MutableRefObject<WebGLRenderer | null>
  projectorUniformsRef: MutableRefObject<ProjectorUniforms>
  projectorTextureLoaderRef: MutableRefObject<TextureLoader>
  projectorTextureRef: MutableRefObject<Texture | null>
}

export function useFrontProjectionTexture({
  projectorImageUrl,
  settings,
  rendererRef,
  projectorUniformsRef,
  projectorTextureLoaderRef,
  projectorTextureRef,
}: UseFrontProjectionOptions) {
  useEffect(() => {
    const loader = projectorTextureLoaderRef.current
    const renderer = rendererRef.current
    let cancelled = false

    const disposeCurrent = () => {
      if (projectorTextureRef.current) {
        projectorTextureRef.current.dispose()
        projectorTextureRef.current = null
      }
    }

    if (!projectorImageUrl) {
      disposeCurrent()
      projectorUniformsRef.current.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
      projectorUniformsRef.current.uProjectorEnabled.value = false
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

        projectorTextureRef.current = texture
        projectorUniformsRef.current.uProjectorTexture.value = texture
        projectorUniformsRef.current.uProjectorEnabled.value = settings.projectorEnabled
      },
      undefined,
      (error) => {
        console.error("Failed to load projector texture:", error)
        disposeCurrent()
        projectorUniformsRef.current.uProjectorTexture.value = EMPTY_PROJECTOR_TEXTURE
        projectorUniformsRef.current.uProjectorEnabled.value = false
      }
    )

    return () => {
      cancelled = true
    }
  }, [projectorImageUrl, settings.projectorEnabled, projectorTextureLoaderRef, projectorTextureRef, rendererRef, projectorUniformsRef])
}

