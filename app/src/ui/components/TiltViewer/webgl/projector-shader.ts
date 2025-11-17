import { Matrix4, Texture, Vector3 } from "three"
import type { ProjectorMaterial } from "../tilt-viewer.types"

export type ProjectorUniformHandles = {
  uProjectorTexture: { value: Texture }
  uProjectorDepthTexture: { value: Texture }
  uProjectorEnabled: { value: boolean }
  uProjectorIntensity: { value: number }
  uProjectorFlipY: { value: boolean }
  uProjectorViewProjection: { value: Matrix4 }
  uProjectorForwardWorld: { value: Vector3 }
  uProjectorFacingMinDot: { value: number }
  uProjectorFacingSmooth: { value: number }
  uProjectorDepthBias: { value: number }
}

export function applyProjectorShaderPatch(
  material: ProjectorMaterial,
  uniforms: ProjectorUniformHandles
): void {
  const patchedMaterial = material
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uProjectorTexture = uniforms.uProjectorTexture
    shader.uniforms.uProjectorDepthTexture = uniforms.uProjectorDepthTexture
    shader.uniforms.uProjectorEnabled = uniforms.uProjectorEnabled
    shader.uniforms.uProjectorIntensity = uniforms.uProjectorIntensity
    shader.uniforms.uProjectorFlipY = uniforms.uProjectorFlipY
    shader.uniforms.uProjectorViewProjection = uniforms.uProjectorViewProjection
    shader.uniforms.uProjectorForwardWorld = uniforms.uProjectorForwardWorld
    shader.uniforms.uProjectorFacingMinDot = uniforms.uProjectorFacingMinDot
    shader.uniforms.uProjectorFacingSmooth = uniforms.uProjectorFacingSmooth
    shader.uniforms.uProjectorDepthBias = uniforms.uProjectorDepthBias
    const baseColorUniform = { value: material.color.clone() }
    const baseOpacityUniform = { value: 1 }
    shader.uniforms.uBaseColor = baseColorUniform
    shader.uniforms.uBaseOpacity = baseOpacityUniform
    patchedMaterial.userData.projectorPerMeshUniforms = {
      baseColor: baseColorUniform,
      baseOpacity: baseOpacityUniform,
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `
        #include <common>
        varying vec3 vWorldPosition;
        varying vec3 vWorldNormal;
      `
      )
      .replace(
        "#include <normal_vertex>",
        `
        #include <normal_vertex>
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
      `
      )
      .replace(
        "#include <worldpos_vertex>",
        `
        #include <worldpos_vertex>
        vWorldPosition = worldPosition.xyz;
      `
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `
        #include <common>
        uniform sampler2D uProjectorTexture;
        uniform sampler2D uProjectorDepthTexture;
        uniform bool uProjectorEnabled;
        uniform float uProjectorIntensity;
        uniform bool uProjectorFlipY;
        uniform float uProjectorFacingMinDot;
        uniform float uProjectorFacingSmooth;
        uniform mat4 uProjectorViewProjection;
        uniform vec3 uProjectorForwardWorld;
        uniform float uProjectorDepthBias;
        uniform vec3 uBaseColor;
        uniform float uBaseOpacity;
        varying vec3 vWorldPosition;
        varying vec3 vWorldNormal;
      `
      )
      .replace(
        "#include <map_fragment>",
        `
        #include <map_fragment>
        diffuseColor.rgb = uBaseColor;
        diffuseColor.a *= uBaseOpacity;
        if (uProjectorEnabled) {
          vec4 projectorClip = uProjectorViewProjection * vec4(vWorldPosition, 1.0);
          vec3 projectorNdc = projectorClip.xyz / projectorClip.w;
          vec2 projectorUV = projectorNdc.xy * 0.5 + 0.5;
          if (uProjectorFlipY) {
            projectorUV.y = 1.0 - projectorUV.y;
          }

          float inBounds =
            step(0.0, projectorUV.x) * step(projectorUV.x, 1.0) *
            step(0.0, projectorUV.y) * step(projectorUV.y, 1.0);
          float inDepth =
            step(-1.0, projectorNdc.z) * step(projectorNdc.z, 1.0);

          float NdF = dot(normalize(vWorldNormal), -normalize(uProjectorForwardWorld));
          float facing = smoothstep(
            uProjectorFacingMinDot - uProjectorFacingSmooth,
            uProjectorFacingMinDot + uProjectorFacingSmooth,
            NdF
          );

          float projectorDepth = projectorNdc.z * 0.5 + 0.5;
          float sampledDepth = texture2D(uProjectorDepthTexture, projectorUV).x;
          float depthVisible = step(projectorDepth - uProjectorDepthBias, sampledDepth);

          vec4 projectorSample = texture2D(uProjectorTexture, projectorUV);
          float projectorMask = inBounds * inDepth * facing * depthVisible;

          diffuseColor.rgb = mix(
            diffuseColor.rgb,
            projectorSample.rgb,
            projectorSample.a * uProjectorIntensity * projectorMask
          );
        }
      `
      )
  }

  material.needsUpdate = true
}

