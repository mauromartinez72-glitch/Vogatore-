// Materials for the composite touring scull, generated once at start-up.
//  - Deck: varnished mahogany veneer, strip-planked along the hull lines with
//    glue seams and a holly centre inlay; grain relief under a clear coat with
//    orange-peel and slight wear.
//  - Hull: ivory gelcoat with orange-peel, fine scuffs and a waterline film.
//  - Seat and footboard: moulded polymer with a "haircell" texture.
//  - Riggers and slides: brushed aluminium with anisotropic highlights.
// All maps are tileable data textures, so nothing extra ships in the APK.
import * as THREE from './vendor/three.module.js';

// ---------- small deterministic noise toolkit ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Periodic value noise: `cells` lattice cells across the tile, wraps exactly.
function periodicNoise(w, h, cellsX, cellsY, seed) {
  const r = rng(seed), lattice = new Float32Array(cellsX * cellsY).map(() => r());
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / h * cellsY, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cellsY) * cellsX, r1 = ((y0 + 1) % cellsY) * cellsX;
    for (let x = 0; x < w; x++) {
      const fx = x / w * cellsX, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cellsX, c1 = (x0 + 1) % cellsX;
      const a = lattice[r0 + c0] + (lattice[r0 + c1] - lattice[r0 + c0]) * sx;
      const b = lattice[r1 + c0] + (lattice[r1 + c1] - lattice[r1 + c0]) * sx;
      out[y * w + x] = a + (b - a) * sy;
    }
  }
  return out;
}
function fbm(w, h, baseX, baseY, octaves, seed, gain = .5) {
  const out = new Float32Array(w * h); let amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = periodicNoise(w, h, baseX << o, baseY << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    norm += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

function dataTexture(data, w, h, { srgb = false, repeat = [1, 1] } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.repeat.set(...repeat); t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
// Tangent-space normal map (OpenGL convention, as three.js expects) from a height field.
function normalFromHeight(hgt, w, h, strength) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xl = (x - 1 + w) % w, xr = (x + 1) % w, yd = (y - 1 + h) % h, yu = (y + 1) % h;
    const dx = (hgt[y * w + xr] - hgt[y * w + xl]) * strength, dy = (hgt[yu * w + x] - hgt[yd * w + x]) * strength;
    const inv = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx * inv * .5 + .5) * 255; d[i + 1] = (-dy * inv * .5 + .5) * 255; d[i + 2] = (inv * .5 + .5) * 255; d[i + 3] = 255;
  }
  return d;
}
// Grey map in the green channel (roughness / clearcoat roughness read G).
function greyMap(values, w, h) {
  const d = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = Math.max(0, Math.min(255, values[i] * 255)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  return d;
}

// ---------- mahogany strip-planked deck ----------
function mahoganyDeck(woodImage) {
  const W = 1024, H = 2048, S = 1024; // texture spans the full deck width and 2.1 m of length
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(woodImage, 0, 0, S, S);
  const src = cx.getImageData(0, 0, S, S).data;
  const lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = (.2126 * src[i * 4] + .7152 * src[i * 4 + 1] + .0722 * src[i * 4 + 2]) / 255;
  let lo = 1, hi = 0; for (const v of lum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }

  const r = rng(9137), strips = 15, color = new Uint8Array(W * H * 4), height = new Float32Array(W * H), rough = new Float32Array(W * H);
  const edges = [0]; for (let i = 1; i < strips; i++) edges.push(i / strips + (r() - .5) * .012); edges.push(1);
  const mottle = fbm(W, H, 4, 8, 3, 77), ribbon = periodicNoise(W, H, 6, 40, 311);
  // Mahogany palette (sRGB): deep heartwood to lighter ribbon figure.
  const dark = [72, 30, 18], mid = [138, 62, 34], light = [178, 96, 56];
  const stripData = Array.from({ length: strips }, () => ({ ox: (r() * S) | 0, oy: (r() * S) | 0, tone: .9 + r() * .2, warm: (r() - .5) * .08, flip: r() < .5, scale: .8 + r() * .35 }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W; let k = 0; while (k < strips - 1 && u >= edges[k + 1]) k++;
    const s = stripData[k], px = (x - edges[k] * W) * s.scale;
    const sx = ((s.flip ? -px : px) + s.ox + S * 4 | 0) % S, sy = ((y / 2) * s.scale + s.oy | 0) % S; // 2 grain tiles along the length
    let g = (lum[sy * S + sx] - lo) / (hi - lo + 1e-6);
    g = Math.pow(g, 1.25);
    const i = y * W + x;
    const fig = .5 + .5 * Math.sin((ribbon[i] * 6 + y / H * 90 + k * 1.7)); // quarter-sawn ribbon stripe
    let t = Math.min(1, Math.max(0, g * .85 + fig * .12 + (mottle[i] - .5) * .25));
    const lo2 = t < .5 ? dark : mid, hi2 = t < .5 ? mid : light, f = t < .5 ? t * 2 : (t - .5) * 2;
    // Seam and inlay: distance to nearest strip edge (in px).
    const de = Math.min((u - edges[k]) * W, (edges[k + 1] - u) * W);
    const seam = Math.exp(-de * de / 1.4);
    const holly = Math.abs(u - .5) * W < 3.2 ? 1 : 0;
    let c0 = (lo2[0] + (hi2[0] - lo2[0]) * f) * s.tone * (1 + s.warm), c1 = (lo2[1] + (hi2[1] - lo2[1]) * f) * s.tone, c2 = (lo2[2] + (hi2[2] - lo2[2]) * f) * s.tone * (1 - s.warm);
    c0 = c0 * (1 - .75 * seam); c1 = c1 * (1 - .78 * seam); c2 = c2 * (1 - .78 * seam);
    if (holly) { c0 = 192; c1 = 166; c2 = 126; }
    color[i * 4] = c0; color[i * 4 + 1] = c1; color[i * 4 + 2] = c2; color[i * 4 + 3] = 255;
    height[i] = g * .55 - seam * 1.6 + (holly ? .1 : 0);
    rough[i] = .34 + .1 * (1 - g) + .35 * seam;
  }
  // Clear coat: smooth but not perfect - orange-peel and soft wear patches.
  const peel = fbm(512, 512, 48, 48, 2, 4242), wear = fbm(256, 512, 3, 6, 3, 5151);
  return {
    map: dataTexture(color, W, H, { srgb: true }),
    normalMap: dataTexture(normalFromHeight(height, W, H, 1.6), W, H),
    roughnessMap: dataTexture(greyMap(rough, W, H), W, H),
    clearcoatNormalMap: dataTexture(normalFromHeight(peel, 512, 512, 2.2), 512, 512),
    clearcoatRoughnessMap: dataTexture(greyMap(wear.map(v => .04 + Math.pow(v, 2.2) * .22), 256, 512), 256, 512)
  };
}

// ---------- ivory gelcoat ----------
function gelcoat() {
  const N = 512, peel = fbm(N, N, 32, 32, 2, 9001, .45), broad = fbm(N, N, 2, 2, 3, 9002);
  const height = new Float32Array(N * N), rough = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { height[i] = peel[i] * .35; rough[i] = .16 + .08 * broad[i]; }
  // Fine handling and dock scuffs: short shallow strokes, mostly along the hull.
  const r = rng(2468);
  for (let n = 0; n < 70; n++) {
    let x = r() * N, y = r() * N; const a = (r() - .5) * .6 + (r() < .8 ? Math.PI / 2 : 0), len = 4 + r() * 35, depth = .25 + r() * .5;
    for (let s = 0; s < len; s++) {
      const xi = ((x | 0) % N + N) % N, yi = ((y | 0) % N + N) % N, i = yi * N + xi;
      height[i] -= depth * .5; rough[i] = Math.min(.6, rough[i] + .22 * depth);
      x += Math.cos(a); y += Math.sin(a);
    }
  }
  return { normalMap: dataTexture(normalFromHeight(height, N, N, 1.4), N, N), roughnessMap: dataTexture(greyMap(rough, N, N), N, N) };
}

// ---------- moulded seat polymer ("haircell") ----------
function haircell() {
  const N = 512, cells = fbm(N, N, 96, 96, 1, 31337), fine = fbm(N, N, 32, 32, 3, 31338);
  const height = new Float32Array(N * N), rough = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { const c = Math.pow(Math.max(0, cells[i] - .35) / .65, .7); height[i] = c * .9 + fine[i] * .25; rough[i] = .5 + .15 * (1 - c) + .08 * fine[i]; }
  return { normalMap: dataTexture(normalFromHeight(height, N, N, 1.8), N, N), roughnessMap: dataTexture(greyMap(rough, N, N), N, N) };
}

// ---------- brushed aluminium ----------
function brushed() {
  const W = 512, H = 256, r = rng(777), cols = new Float32Array(W);
  for (let x = 0; x < W; x++) cols[x] = r();
  const along = fbm(W, H, 2, 1, 2, 778);
  const height = new Float32Array(W * H), rough = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = (cols[x] * .6 + cols[(x + 1) % W] * .25 + cols[(x + W - 1) % W] * .15);
    height[i] = c * .5; rough[i] = .2 + .16 * c + .06 * along[i];
  }
  return { normalMap: dataTexture(normalFromHeight(height, W, H, .9), W, H), roughnessMap: dataTexture(greyMap(rough, W, H), W, H) };
}

// Dirty waterline film and slight yellowing of the gelcoat close to the water.
function waterlineFilm(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 hullWorld;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhullWorld=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = 'varying vec3 hullWorld;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float film=1.-smoothstep(.0,.055,hullWorld.y);
        float tide=smoothstep(.022,.03,hullWorld.y)*(1.-smoothstep(.03,.05,hullWorld.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.78,.66),film*.55);
        diffuseColor.rgb*=1.-.08*tide;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.08,1.-smoothstep(-.005,.02,hullWorld.y));`);
  };
  mat.customProgramCacheKey = () => 'sport-gelcoat-waterline-1';
}

export function makeSportMaterials(woodImage) {
  const deckMaps = mahoganyDeck(woodImage);
  const deck = new THREE.MeshPhysicalMaterial({
    ...deckMaps, color: 0xffffff, roughness: 1, normalScale: new THREE.Vector2(.55, .55),
    clearcoat: 1, clearcoatRoughness: 1, clearcoatNormalScale: new THREE.Vector2(.08, .08),
    ior: 1.5, specularIntensity: .6, side: THREE.DoubleSide
  });
  // Deck UVs: u across the full width, v = metres along the boat.
  for (const t of Object.values(deckMaps)) t.repeat.set(1, 1 / 2.1);
  deckMaps.clearcoatNormalMap.repeat.set(3, 1 / .45);
  deckMaps.clearcoatRoughnessMap.repeat.set(1, 1 / 2.1);

  // Gunwales: solid mahogany, same stock, wrapped around the rail.
  const railMaps = Object.fromEntries(Object.entries(deckMaps).map(([k, t]) => [k, t.clone()]));
  for (const t of Object.values(railMaps)) { t.needsUpdate = true; t.repeat.set(.12, 1.5); t.offset.set(.31, 0); }
  railMaps.clearcoatNormalMap.repeat.set(1, 4);
  const gunwale = new THREE.MeshPhysicalMaterial({ ...railMaps, color: 0xe6d6cc, roughness: 1, normalScale: new THREE.Vector2(.4, .4), clearcoat: 1, clearcoatRoughness: 1, clearcoatNormalScale: new THREE.Vector2(.06, .06) });

  const gel = gelcoat();
  gel.normalMap.repeat.set(8.8, 1 / .25); gel.roughnessMap.repeat.set(8.8, 1 / .25);
  const hull = new THREE.MeshPhysicalMaterial({
    color: 0xe9e3d3, ...gel, normalScale: new THREE.Vector2(.18, .18), roughness: 1,
    clearcoat: .35, clearcoatRoughness: .12, sheen: .15, sheenRoughness: .6, sheenColor: new THREE.Color(0xfff6e6), side: THREE.DoubleSide
  });
  waterlineFilm(hull);

  const hc = haircell();
  hc.normalMap.repeat.set(9, 9); hc.roughnessMap.repeat.set(9, 9);
  const seat = new THREE.MeshPhysicalMaterial({ color: 0x272b30, ...hc, normalScale: new THREE.Vector2(.5, .5), roughness: 1, clearcoat: .18, clearcoatRoughness: .5, specularIntensity: .85, envMapIntensity: 1.2 });

  const br = brushed();
  br.normalMap.repeat.set(1, .5); br.roughnessMap.repeat.set(1, .5);
  const alu = new THREE.MeshPhysicalMaterial({ color: 0x8c9298, metalness: 1, roughness: 1.35, ...br, normalScale: new THREE.Vector2(.12, .12), anisotropy: .55, envMapIntensity: .9 });

  return { deck, gunwale, hull, seat, alu };
}
