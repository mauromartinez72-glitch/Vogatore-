// Sun shadows for the city: a second, wide shadow map that only the city
// (bridges, quays, houses, monuments, trees) renders into, combined in the
// shader with the sharp boat shadow map of the sun. The extra light has no
// intensity: it only supplies its shadow to the real sun (light 0).
// Materials that carry daylight in their emissive term ("photo lighting":
// stone, facades) opt in with the SHADOW_EMISSIVE define so that part is
// shadowed too.
import * as THREE from './vendor/three.module.js';

export const CITY_SHADOW_LAYER = 2;
let patched = false;
function patchChunks() {
  if (patched) return; patched = true;
  const C = THREE.ShaderChunk;
  const line = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  if (!C.lights_fragment_begin.includes(line)) { console.warn('city shadows: chunk not patched'); return; }
  C.lights_fragment_begin = 'float sunShadowK = 1.0;\n' + C.lights_fragment_begin.replace(line, `{ float dirSh = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#if NUM_DIR_LIGHT_SHADOWS > 1
		if ( UNROLLED_LOOP_INDEX == 0 && receiveShadow ) {
			vec4 fc = vDirectionalShadowCoord[ 1 ];
			vec3 fn = fc.xyz / fc.w;
			float fw = smoothstep( 0.0, 0.06, min( min( fn.x, 1.0 - fn.x ), min( fn.y, 1.0 - fn.y ) ) );
			float farSh = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, fc );
			// Inside the sharp boat map that one decides (it also sees nearby bridges); elsewhere the city map.
			vec3 nn = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			float nearIn = smoothstep( 0.0, 0.05, min( min( nn.x, 1.0 - nn.x ), min( nn.y, 1.0 - nn.y ) ) );
			dirSh = mix( mix( 1.0, farSh, fw ), dirSh, nearIn );
		}
		#endif
		if ( UNROLLED_LOOP_INDEX == 0 ) sunShadowK = dirSh;
		directLight.color *= dirSh; }`);
  C.lights_fragment_end = C.lights_fragment_end + `
#ifdef SHADOW_EMISSIVE
	totalEmissiveRadiance *= mix( SHADOW_EMISSIVE, 1.0, sunShadowK );
#endif`;
}
// Opt a material's emissive daylight into the sun shadow (floor = light left in full shade).
export function shadowEmissive(material, floor = .5) {
  material.defines = Object.assign(material.defines || {}, { SHADOW_EMISSIVE: floor.toFixed(3) });
  material.needsUpdate = true;
  return material;
}

export function makeCityShadow(scene, sun, { size = 2048, extent = 85, center = new THREE.Vector3(0, 0, 50) } = {}) {
  patchChunks();
  const light = new THREE.DirectionalLight(0x000000, 0);
  light.castShadow = false;
  light.shadow.mapSize.set(size, size);
  Object.assign(light.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 700 });
  light.shadow.bias = -.0006; light.shadow.normalBias = .04; light.shadow.radius = 2;
  light.target.position.copy(center);
  scene.add(light, light.target);
  return {
    light,
    // The camera stays near the origin (the river world scrolls), so the frustum is static.
    setEnabled(on, intensity = .82) {
      light.castShadow = on;
      light.shadow.intensity = intensity;
      light.position.copy(sun.position).normalize().multiplyScalar(320).add(center);
      light.updateMatrixWorld(); light.target.updateMatrixWorld();
      light.shadow.needsUpdate = true;
    },
  };
}
// Mark a city object tree: casts into the city map, receives sun shadow.
export function enableCityShadows(root, { skip = () => false } = {}) {
  root.traverse(o => {
    if (!o.isMesh || skip(o)) return;
    o.castShadow = true; o.receiveShadow = true;
  });
}
