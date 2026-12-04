// Parallax occlusion mapping for carved stone facades: the painted height field
// (red channel: 1 = face of the wall, 0 = back of a window reveal) shifts the
// texture lookup along the view ray, so reveals, niches and mouldings keep their
// depth when the facade is seen at an angle from the river. Tangent frame from
// screen-space derivatives (no tangent attribute needed).
import * as THREE from './vendor/three.module.js';

export function parallax(material, heightMap, { scale = .03, steps = 12 } = {}) {
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.reliefHeight = { value: heightMap };
    sh.uniforms.reliefScale = { value: scale };
    sh.fragmentShader = 'uniform sampler2D reliefHeight;\nuniform float reliefScale;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec2 pUv = vMapUv;
      {
        vec3 rp = -vViewPosition, dp1 = dFdx(rp), dp2 = dFdy(rp);
        vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
        vec3 rN = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 p2 = cross(dp2, rN), p1 = cross(rN, dp1);
        vec3 rT = p2 * du1.x + p1 * du2.x, rB = p2 * du1.y + p1 * du2.y;
        float inv = inversesqrt(max(max(dot(rT, rT), dot(rB, rB)), 1e-12));
        vec3 V = normalize(vViewPosition);
        vec3 Vt = vec3(dot(V, rT * inv), dot(V, rB * inv), dot(V, rN));
        // Fade out at grazing angles and far away (mip-level detail no longer resolves).
        float fade = smoothstep(.15, .45, Vt.z) * (1.0 - smoothstep(60.0, 160.0, length(vViewPosition)));
        if (fade > .01) {
          vec2 delta = Vt.xy / max(Vt.z, .2) * reliefScale * fade / ${steps.toFixed(1)};
          float layer = 0.0, depth = 1.0 - texture2D(reliefHeight, pUv).r, prevDepth = depth;
          vec2 uv = pUv;
          for (int i = 0; i < ${steps}; i++) {
            if (layer >= depth) break;
            prevDepth = depth - layer;
            uv -= delta; layer += 1.0 / ${steps.toFixed(1)};
            depth = 1.0 - texture2D(reliefHeight, uv).r;
          }
          float after = depth - layer, w = after / (after - prevDepth + 1e-5);
          pUv = mix(uv, uv + delta, clamp(w, 0.0, 1.0));
        }
      }
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, pUv );
        diffuseColor *= sampledDiffuseColor;
      #endif`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, pUv )'));
  };
  material.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|parallax' + steps;
  material.needsUpdate = true;
  return material;
}
