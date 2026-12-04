// Real-scale 3D monuments, built procedurally (no extra assets shipped):
//  - Elizabeth Tower (Big Ben), 96 m: Anston limestone with Gothic panelling,
//    four opal-glass clock dials in cast-iron tracery, belfry arcade, cast-iron
//    roof with two tiers of lucarnes, corner pinnacles, gilded spire.
//  - Tour Eiffel, 330 m with antenna: real exponential profile, four lattice
//    legs with two levels of bracing merging at the second floor, base arches,
//    pierced friezes, platforms, summit cabin, lantern and masts.
// Each monument is merged into one mesh per material, and gets its own
// aerial-perspective haze (the scene fog is tuned for the river's near field).
import * as THREE from './vendor/three.module.js';
import { parallax } from './relief-parallax.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- geometry kit
export class Kit {
  constructor() { this.parts = new Map(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); }
  bucket(key) { if (!this.parts.has(key)) this.parts.set(key, { p: [], n: [], u: [] }); return this.parts.get(key); }
  // Quad p0..p3 with uvs; winding fixed so the normal points along `out`.
  quad(key, p0, p1, p2, p3, uv = [[0, 0], [1, 0], [1, 1], [0, 1]], out = null) {
    const n = this._a.subVectors(p1, p0).cross(this._b.subVectors(p3, p0)).normalize();
    let P = [p0, p1, p2, p3], U = uv;
    if (out && n.dot(out) < 0) { P = [p0, p3, p2, p1]; U = [uv[0], uv[3], uv[2], uv[1]]; n.negate(); }
    const b = this.bucket(key);
    for (const i of [0, 1, 2, 0, 2, 3]) { b.p.push(P[i].x, P[i].y, P[i].z); b.n.push(n.x, n.y, n.z); b.u.push(U[i][0], U[i][1]); }
  }
  // Axis-aligned box; uvFn(point, normal) -> [u, v]. Faces can be skipped.
  box(key, x0, y0, z0, x1, y1, z1, uvFn = metreUV(1, 1), skip = '') {
    const c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const faces = {
      px: [V(x1, y0, z0), V(x1, y0, z1), V(x1, y1, z1), V(x1, y1, z0), V(1, 0, 0)],
      nx: [V(x0, y0, z1), V(x0, y0, z0), V(x0, y1, z0), V(x0, y1, z1), V(-1, 0, 0)],
      pz: [V(x1, y0, z1), V(x0, y0, z1), V(x0, y1, z1), V(x1, y1, z1), V(0, 0, 1)],
      nz: [V(x0, y0, z0), V(x1, y0, z0), V(x1, y1, z0), V(x0, y1, z0), V(0, 0, -1)],
      py: [V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), V(x0, y1, z1), V(0, 1, 0)],
      ny: [V(x0, y0, z1), V(x1, y0, z1), V(x1, y0, z0), V(x0, y0, z0), V(0, -1, 0)],
    };
    for (const [name, [a, b, cc, d, n]] of Object.entries(faces)) {
      if (skip.includes(name)) continue;
      this.quad(key, a, b, cc, d, [a, b, cc, d].map(p => uvFn(p, n)), n);
    }
    return c;
  }
  // Square frustum (4 sloped sides), centred on (cx, cz).
  frustum(key, cx, cz, y0, y1, h0, h1, uvFn = metreUV(1, 1), cap = false) {
    const ring = (y, h) => [V(cx - h, y, cz - h), V(cx + h, y, cz - h), V(cx + h, y, cz + h), V(cx - h, y, cz + h)];
    const A = ring(y0, h0), B = ring(y1, h1);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, mid = A[i].clone().add(A[j]).multiplyScalar(.5);
      const out = V(mid.x - cx, 0, mid.z - cz);
      const n = out.clone().normalize();
      this.quad(key, A[i], A[j], B[j], B[i], [A[i], A[j], B[j], B[i]].map(p => uvFn(p, n)), out);
    }
    if (cap) this.quad(key, B[0], B[1], B[2], B[3], [[0, 0], [1, 0], [1, 1], [0, 1]], V(0, 1, 0));
  }
  // Square-section beam between a and b (four sides, no end caps).
  beam(key, a, b, t) {
    const d = this._a.subVectors(b, a); const len = d.length(); if (len < 1e-4) return;
    const dir = d.clone().divideScalar(len);
    const ref = Math.abs(dir.y) < .9 ? V(0, 1, 0) : V(1, 0, 0);
    const s1 = new THREE.Vector3().crossVectors(dir, ref).normalize().multiplyScalar(t / 2);
    const s2 = new THREE.Vector3().crossVectors(dir, s1).normalize().multiplyScalar(t / 2);
    const corners = [s1.clone().add(s2), s1.clone().sub(s2), s1.clone().negate().sub(s2), s1.clone().negate().add(s2)];
    for (let i = 0; i < 4; i++) {
      const c0 = corners[i], c1 = corners[(i + 1) % 4];
      const out = c0.clone().add(c1);
      this.quad(key, a.clone().add(c0), a.clone().add(c1), b.clone().add(c1), b.clone().add(c0), [[0, 0], [1, 0], [1, len], [0, len]], out);
    }
  }
  // Any three.js geometry, transformed.
  geometry(key, geo, matrix) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
    const b = this.bucket(key), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { b.p.push(P.getX(i), P.getY(i), P.getZ(i)); b.n.push(N.getX(i), N.getY(i), N.getZ(i)); b.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
    g.dispose();
  }
  // Plane facing outward normal n, centred at c, uv 0..1 not mirrored for a viewer outside.
  facePlane(key, c, n, w, h) {
    const up = V(0, 1, 0), right = new THREE.Vector3().crossVectors(n.clone().negate(), up).normalize();
    const r = right.multiplyScalar(w / 2), u = up.multiplyScalar(h / 2);
    this.quad(key, c.clone().sub(r).sub(u), c.clone().add(r).sub(u), c.clone().add(r).add(u), c.clone().sub(r).add(u), [[0, 0], [1, 0], [1, 1], [0, 1]], n);
  }
  build(materials, name) {
    const group = new THREE.Group(); group.name = name;
    for (const [key, b] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, materials[key]); m.name = name + ' · ' + key; m.frustumCulled = true;
      group.add(m);
    }
    return group;
  }
}
// Planar UVs in metres on the dominant axis of the face normal.
export function metreUV(su, sv, ox = 0, oy = 0) {
  return (p, n) => {
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    if (ay >= ax && ay >= az) return [(p.x + ox) / su, (p.z + oy) / sv];
    if (ax >= az) return [(p.z * Math.sign(n.x) + ox) / su, (p.y + oy) / sv];
    return [(-p.x * Math.sign(n.z) + ox) / su, (p.y + oy) / sv];
  };
}

// ------------------------------------------------------------ texture helpers
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normalFrom(heightCanvas, strength = 2, wrap = true) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, x] = canvas(w, h); const img = x.createImageData(w, h); const d = img.data;
  const H = (i, j) => { if (wrap) { i = (i + w) % w; j = (j + h) % h; } else { i = Math.max(0, Math.min(w - 1, i)); j = Math.max(0, Math.min(h - 1, j)); } return src[(j * w + i) * 4] / 255; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j - 1) - H(i, j + 1)) * strength; // canvas y down -> v up
    const l = 1 / Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    d[k] = (-dx * l * .5 + .5) * 255; d[k + 1] = (-dy * l * .5 + .5) * 255; d[k + 2] = (l * .5 + .5) * 255; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c;
}
function grain(ctx, w, h, amount, seed) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data, r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const g = (r() - .5) * amount; d[i] += g; d[i + 1] += g; d[i + 2] += g * .9; }
  ctx.putImageData(img, 0, 0);
}
function tex(c, { srgb = false, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// Aerial perspective for distant structures, replacing the near-field scene fog.
// Also adds what a flat overcast HDR misses on big vertical masses: the side
// facing the bright part of the sky reads lighter, contact with the ground is
// occluded, and (optionally) a vertical colour gradient such as the Eiffel
// Tower's three graded shades of paint, darker at the bottom.
function haze(material, color, distance, { gradient = null, ground = 6 } = {}) {
  material.fog = false;
  const hazeColor = new THREE.Color(color);
  const g = gradient ? `{ float t=smoothstep(${gradient.y0.toFixed(1)},${gradient.y1.toFixed(1)},mLocal.y); diffuseColor.rgb*=mix(vec3(${gradient.c0.map(v => v.toFixed(3))}),vec3(${gradient.c1.map(v => v.toFixed(3))}),t); }` : '';
  material.onBeforeCompile = sh => {
    sh.uniforms.hazeColor = { value: hazeColor };
    sh.vertexShader = 'varying vec3 mLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmLocal=position;');
    sh.fragmentShader = 'uniform vec3 hazeColor;\nvarying vec3 mLocal;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${g}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 keyView=normalize((viewMatrix*vec4(-.62,.25,-.74,0.)).xyz);
        vec3 upView=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        float key=dot(normal,keyView)*.5+.5;
        float occ=(.66+.42*key)*(.92+.1*max(0.,dot(normal,upView)))*(.55+.45*smoothstep(0.,${ground.toFixed(1)},mLocal.y));
        reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=mix(1.,occ,.6);reflectedLight.directDiffuse*=mix(1.,occ,.5);
      }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
      { float hz=1.-exp(-length(vViewPosition)/${distance.toFixed(1)}); gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeColor,hz); }`);
  };
  material.customProgramCacheKey = () => 'monument-haze2-' + distance + '-' + g.length + '-' + ground;
  return material;
}

// ======================================================== ELIZABETH TOWER ====
const LIME = [201, 167, 112]; // Anston limestone, weathered honey
function limestoneBlocks(x, hctx, w, h, pxPerM, seed, tint = 1) {
  const r = rng(seed), course = .32 * pxPerM, block = .95 * pxPerM;
  for (let y = 0, row = 0; y < h; y += course, row++) {
    const off = (row % 2) * block * .5;
    for (let bx = -off; bx < w; bx += block * (.8 + r() * .4)) {
      const v = (.92 + r() * .14) * tint, warm = (r() - .5) * 10;
      x.fillStyle = `rgb(${LIME[0] * v + warm | 0},${LIME[1] * v | 0},${LIME[2] * v - warm | 0})`;
      x.fillRect(bx, y, block * 1.3, course);
      hctx.fillStyle = `rgb(${200 + r() * 20 | 0},0,0)`; hctx.fillRect(bx, y, block * 1.3, course);
      x.fillStyle = 'rgba(232,218,190,.55)'; x.fillRect(bx, y, 1.2, course); hctx.fillStyle = '#8c0000'; hctx.fillRect(bx, y, 1.2, course);
    }
    x.fillStyle = 'rgba(232,218,190,.6)'; x.fillRect(0, y, w, 1.2); hctx.fillStyle = '#8c0000'; hctx.fillRect(0, y, w, 1.2);
  }
}
function soot(x, w, h, seed, strength = .18) {
  const r = rng(seed);
  for (let i = 0; i < 70; i++) {
    const sx = r() * w, sw = 4 + r() * 22, sh = h * (.2 + r() * .8), sy = r() * h * .4;
    const g = x.createLinearGradient(0, sy, 0, sy + sh);
    g.addColorStop(0, `rgba(60,52,40,${strength * r()})`); g.addColorStop(1, 'rgba(60,52,40,0)');
    x.fillStyle = g; x.fillRect(sx, sy, sw, sh);
  }
}
function pointedArch(ctx, x0, x1, yTop, ySpring, yBottom) {
  const w = x1 - x0, cx = (x0 + x1) / 2, r = w * .82;
  ctx.beginPath(); ctx.moveTo(x0, yBottom); ctx.lineTo(x0, ySpring);
  ctx.arc(x0 + r, ySpring, r, Math.PI, Math.PI + Math.acos((r - w / 2) / r), false);
  ctx.lineTo(cx, yTop);
  ctx.arc(x1 - r, ySpring, r, -Math.acos((r - w / 2) / r), 0, false);
  ctx.lineTo(x1, yBottom); ctx.closePath();
}
// One face-width (11.6 m) by 7.2 m of Gothic panelling: two tiers, eight bays.
function towerPanelTexture() {
  const W = 1024, H = 640, ppm = W / 11.6;
  const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  limestoneBlocks(x, h, W, H, ppm, 11);
  const bay = W / 8;
  for (let tier = 0; tier < 2; tier++) {
    const yT = tier * H / 2;
    for (let b = 0; b < 8; b++) {
      const x0 = b * bay + bay * .14, x1 = (b + 1) * bay - bay * .14, window = tier === 1 && b % 2 === 1;
      pointedArch(x, x0, x1, yT + 26, yT + 26 + (x1 - x0) * .55, yT + H / 2 - 22);
      x.fillStyle = window ? '#262829' : 'rgba(118,94,60,.55)'; x.fill();
      pointedArch(h, x0, x1, yT + 26, yT + 26 + (x1 - x0) * .55, yT + H / 2 - 22); h.fillStyle = window ? '#000' : '#5a0000'; h.fill();
      if (window) { // leaded lights
        x.save(); pointedArch(x, x0, x1, yT + 26, yT + 26 + (x1 - x0) * .55, yT + H / 2 - 22); x.clip();
        x.strokeStyle = 'rgba(80,82,78,.9)'; x.lineWidth = 1.4;
        for (let k = -20; k < 40; k++) { x.beginPath(); x.moveTo(x0 + k * 9, yT); x.lineTo(x0 + k * 9 + 160, yT + 160 * 1.6); x.stroke(); x.beginPath(); x.moveTo(x1 - k * 9, yT); x.lineTo(x1 - k * 9 - 160, yT + 160 * 1.6); x.stroke(); }
        const g = x.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(160,170,175,.25)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(x0, yT, x1 - x0, H / 2); x.restore();
      }
      // Mullion and cusped head.
      const cx = (x0 + x1) / 2;
      x.fillStyle = '#c9a670'; x.fillRect(cx - 3, yT + 70, 6, H / 2 - 92); h.fillStyle = '#d20000'; h.fillRect(cx - 3, yT + 70, 6, H / 2 - 92);
      for (const side of [-1, 1]) {
        const ax0 = side < 0 ? x0 + 5 : cx + 4, ax1 = side < 0 ? cx - 4 : x1 - 5;
        pointedArch(x, ax0, ax1, yT + 62, yT + 62 + (ax1 - ax0) * .5, yT + 96); x.strokeStyle = '#cdaa74'; x.lineWidth = 3; x.stroke();
        pointedArch(h, ax0, ax1, yT + 62, yT + 62 + (ax1 - ax0) * .5, yT + 96); h.strokeStyle = '#d20000'; h.lineWidth = 3; h.stroke();
      }
      x.beginPath(); x.arc(cx, yT + 50, (x1 - x0) * .16, 0, Math.PI * 2); x.strokeStyle = '#cdaa74'; x.lineWidth = 3; x.stroke();
      h.beginPath(); h.arc(cx, yT + 50, (x1 - x0) * .16, 0, Math.PI * 2); h.strokeStyle = '#d20000'; h.lineWidth = 3; h.stroke();
      // Recess shadow on the upper/left edge.
      x.save(); pointedArch(x, x0, x1, yT + 26, yT + 26 + (x1 - x0) * .55, yT + H / 2 - 22); x.clip();
      const sg = x.createLinearGradient(x0, yT, x0 + 14, yT + 14); sg.addColorStop(0, 'rgba(40,30,20,.55)'); sg.addColorStop(1, 'rgba(40,30,20,0)'); x.fillStyle = sg; x.fillRect(x0, yT, x1 - x0, H / 2); x.restore();
    }
    // Shafts between bays and a transom.
    for (let b = 0; b <= 8; b++) { x.fillStyle = '#d0ad78'; x.fillRect(b * bay - 5, yT, 10, H / 2); h.fillStyle = '#e60000'; h.fillRect(b * bay - 5, yT, 10, H / 2); }
    x.fillStyle = '#cfac76'; x.fillRect(0, yT + H / 2 - 14, W, 12); h.fillStyle = '#e60000'; h.fillRect(0, yT + H / 2 - 14, W, 12);
  }
  soot(x, W, H, 5); grain(x, W, H, 14, 6);
  const out = { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 3)) };
  Object.defineProperty(out, 'heightMap', { value: tex(hc) });
  return out;
}
function ashlarTexture(tint = 1, seed = 3) {
  const W = 512, H = 512, ppm = W / 4;
  const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  limestoneBlocks(x, h, W, H, ppm, seed, tint); soot(x, W, H, seed + 1, .14); grain(x, W, H, 12, seed + 2);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2.2)) };
}
// The clock stage face, 12.8 m wide by 16 m (55 -> 71 m).
function clockFaceTexture() {
  const W = 1024, H = 1280, ppm = 80;
  const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  limestoneBlocks(x, h, W, H, ppm, 21);
  const cx = W / 2, cy = (71 - 62.5) * ppm, half = 4.6 * ppm, R = 3.5 * ppm;
  const gold = (a = 1) => `rgba(214,174,82,${a})`, prussian = '#1b2a44';
  // Gilded square surround with tracery spandrels.
  { const gg = x.createLinearGradient(cx - half, cy - half, cx + half, cy + half); gg.addColorStop(0, '#b8934e'); gg.addColorStop(.5, '#d2ad62'); gg.addColorStop(1, '#a07c3e'); x.fillStyle = gg; x.fillRect(cx - half, cy - half, 2 * half, 2 * half); x.fillStyle = 'rgba(28,32,38,.85)'; for (let i = 0; i < 2 * half; i += 18) for (let j = 0; j < 2 * half; j += 18) { x.beginPath(); x.arc(cx - half + i + 9, cy - half + j + 9, 5, 0, Math.PI * 2); x.fill(); } } h.fillStyle = '#b40000'; h.fillRect(cx - half, cy - half, 2 * half, 2 * half);
  x.strokeStyle = gold(); x.lineWidth = 10; x.strokeRect(cx - half + 6, cy - half + 6, 2 * half - 12, 2 * half - 12);
  h.strokeStyle = '#ff0000'; h.lineWidth = 10; h.strokeRect(cx - half + 6, cy - half + 6, 2 * half - 12, 2 * half - 12);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const qx = cx + sx * half * .78, qy = cy + sy * half * .78;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; x.beginPath(); x.arc(qx + Math.cos(a) * 16, qy + Math.sin(a) * 16, 15, 0, Math.PI * 2); x.strokeStyle = gold(); x.lineWidth = 4; x.stroke(); }
    x.beginPath(); x.arc(qx, qy, 40, 0, Math.PI * 2); x.lineWidth = 3; x.stroke();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; x.beginPath(); x.moveTo(qx + Math.cos(a) * 42, qy + Math.sin(a) * 42); x.lineTo(qx + Math.cos(a) * 66, qy + Math.sin(a) * 66); x.stroke(); }
  }
  // Opal glass dial in a cast-iron frame.
  const glass = x.createRadialGradient(cx, cy, 10, cx, cy, R); glass.addColorStop(0, '#f1ede2'); glass.addColorStop(1, '#ddd8ca');
  x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fillStyle = glass; x.fill();
  h.beginPath(); h.arc(cx, cy, R, 0, Math.PI * 2); h.fillStyle = '#960000'; h.fill();
  x.strokeStyle = 'rgba(40,46,56,.85)'; x.lineWidth = 2.2;
  for (const f of [.2, .36, .52, .66]) { x.beginPath(); x.arc(cx, cy, R * f, 0, Math.PI * 2); x.stroke(); }
  for (let k = 0; k < 60; k++) { const a = k * Math.PI / 30; x.beginPath(); x.moveTo(cx + Math.cos(a) * R * .2, cy + Math.sin(a) * R * .2); x.lineTo(cx + Math.cos(a) * R * .7, cy + Math.sin(a) * R * .7); x.lineWidth = k % 5 ? 1.2 : 2.4; x.stroke(); }
  for (let k = 0; k < 24; k++) { const a = (k + .5) * Math.PI / 12; x.beginPath(); x.arc(cx + Math.cos(a) * R * .44, cy + Math.sin(a) * R * .44, R * .07, 0, Math.PI * 2); x.lineWidth = 1.5; x.stroke(); }
  // Chapter ring: Prussian blue with gilded numerals and minute marks.
  x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.arc(cx, cy, R * .72, 0, Math.PI * 2, true); x.fillStyle = prussian; x.fill();
  x.beginPath(); x.arc(cx, cy, R * .985, 0, Math.PI * 2); x.strokeStyle = gold(); x.lineWidth = 6; x.stroke();
  x.beginPath(); x.arc(cx, cy, R * .73, 0, Math.PI * 2); x.lineWidth = 4; x.stroke();
  for (let k = 0; k < 60; k++) { const a = k * Math.PI / 30, r0 = R * (k % 5 ? .93 : .9); x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * R * .97, cy + Math.sin(a) * R * .97); x.lineWidth = k % 5 ? 2 : 5; x.strokeStyle = gold(); x.stroke(); }
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  x.fillStyle = gold(); x.font = `bold ${R * .13 | 0}px Georgia, 'Times New Roman', serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  numerals.forEach((t, k) => { const a = k * Math.PI / 6 - Math.PI / 2; x.save(); x.translate(cx + Math.cos(a) * R * .81, cy + Math.sin(a) * R * .81); x.rotate(a + Math.PI / 2); x.fillText(t, 0, 0); x.restore(); });
  // Hands (about ten past ten), blued iron with gilded edges.
  const hand = (angle, len, width) => { x.save(); x.translate(cx, cy); x.rotate(angle); x.beginPath(); x.moveTo(-width, R * .08); x.lineTo(-width * .55, -len * .8); x.lineTo(0, -len); x.lineTo(width * .55, -len * .8); x.lineTo(width, R * .08); x.closePath(); x.fillStyle = '#16202f'; x.fill(); x.strokeStyle = gold(.9); x.lineWidth = 2; x.stroke(); x.restore(); };
  hand(-Math.PI / 3, R * .58, 9); hand(Math.PI / 3, R * .86, 6);
  x.beginPath(); x.arc(cx, cy, 12, 0, Math.PI * 2); x.fillStyle = gold(); x.fill();
  // Gable above the dial and the Latin inscription band below it.
  x.beginPath(); x.moveTo(cx - half, cy - half); x.lineTo(cx, cy - half - 170); x.lineTo(cx + half, cy - half); x.strokeStyle = gold(); x.lineWidth = 8; x.stroke();
  h.beginPath(); h.moveTo(cx - half, cy - half); h.lineTo(cx, cy - half - 170); h.lineTo(cx + half, cy - half); h.strokeStyle = '#ff0000'; h.lineWidth = 8; h.stroke();
  for (let k = -3; k <= 3; k++) { x.beginPath(); x.arc(cx + k * 46, cy - half - 50 + Math.abs(k) * 0, 15, 0, Math.PI * 2); x.strokeStyle = gold(.9); x.lineWidth = 3; x.stroke(); }
  const by = (71 - 57.4) * ppm;
  x.fillStyle = prussian; x.fillRect(cx - half, by - 22, 2 * half, 44); h.fillStyle = '#c80000'; h.fillRect(cx - half, by - 22, 2 * half, 44);
  x.fillStyle = gold(); x.font = `bold 24px Georgia, 'Times New Roman', serif`; x.fillText('DOMINE SALVAM FAC REGINAM NOSTRAM VICTORIAM PRIMAM', cx, by + 1, 2 * half - 20);
  // Buttress shafts at the face edges.
  for (const ex of [0, W - 46]) { x.fillStyle = '#cfac76'; x.fillRect(ex, 0, 46, H); h.fillStyle = '#ff0000'; h.fillRect(ex, 0, 46, H); }
  soot(x, W, H, 23, .12); grain(x, W, H, 10, 24);
  return { map: tex(c, { srgb: true, repeat: false }), normalMap: tex(normalFrom(hc, 2.5, false), { repeat: false }) };
}
// Belfry arcade (11.6 x 7 m) and pierced parapet: alpha-tested stone tracery.
function arcadeTexture() {
  const W = 512, H = 320, ppm = W / 11.6;
  const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  limestoneBlocks(x, h, W, H, ppm, 31);
  x.globalCompositeOperation = 'destination-out'; h.globalCompositeOperation = 'destination-out';
  const bay = W / 3;
  for (let b = 0; b < 3; b++) {
    const x0 = b * bay + 24, x1 = (b + 1) * bay - 24;
    pointedArch(x, x0, x1, 22, 22 + (x1 - x0) * .52, H - 28); x.fill();
  }
  x.globalCompositeOperation = 'source-over'; h.globalCompositeOperation = 'source-over';
  for (let b = 0; b < 3; b++) { // mullions and tracery left in the openings
    const x0 = b * bay + 24, x1 = (b + 1) * bay - 24, cx = (x0 + x1) / 2;
    x.fillStyle = '#c9a670'; x.fillRect(cx - 4, 60, 8, H - 88); h.fillStyle = '#d20000'; h.fillRect(cx - 4, 60, 8, H - 88);
    x.strokeStyle = '#c9a670'; x.lineWidth = 6; x.beginPath(); x.arc(cx, 58, (x1 - x0) * .2, 0, Math.PI * 2); x.stroke();
    for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * (x1 - x0) * .24, 100, (x1 - x0) * .2, Math.PI, 0); x.stroke(); }
    // louvre boards behind the tracery (dark but not black)
    x.fillStyle = 'rgba(46,42,38,.92)'; for (let y = 120; y < H - 30; y += 12) x.fillRect(x0 + 6, y, x1 - x0 - 12, 6);
  }
  soot(x, W, H, 32, .16); grain(x, W, H, 10, 33);
  return { map: tex(c, { srgb: true, repeat: false }), normalMap: tex(normalFrom(hc, 2, false), { repeat: false }) };
}
function parapetTexture() {
  const W = 512, H = 64; const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  limestoneBlocks(x, h, W, H, 44, 41);
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 12; k++) { const cx = (k + .5) * W / 12, cy = H / 2; for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; x.beginPath(); x.arc(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, 8, 0, Math.PI * 2); x.fill(); } }
  x.globalCompositeOperation = 'source-over'; grain(x, W, H, 10, 42);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2)) };
}
function castIronRoofTexture() {
  const W = 256, H = 512; const [c, x] = canvas(W, H), [hc, h] = canvas(W, H);
  x.fillStyle = '#383a38'; x.fillRect(0, 0, W, H); h.fillStyle = '#800000'; h.fillRect(0, 0, W, H);
  const r = rng(51);
  for (let i = 0; i < W; i += 16) { x.fillStyle = 'rgba(120,130,140,.35)'; x.fillRect(i, 0, 3, H); h.fillStyle = '#ff0000'; h.fillRect(i, 0, 3, H); }
  for (let j = 0; j < H; j += 40) { x.fillStyle = 'rgba(20,24,30,.5)'; x.fillRect(0, j, W, 2); }
  for (let i = 0; i < 40; i++) { const g = x.createLinearGradient(0, r() * H, 0, H); g.addColorStop(0, 'rgba(110,100,85,.18)'); g.addColorStop(1, 'rgba(110,100,85,0)'); x.fillStyle = g; x.fillRect(r() * W, r() * H * .5, 3 + r() * 8, H); }
  grain(x, W, H, 10, 52);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.5)) };
}

export function makeElizabethTower({ hazeColor = 0xa9b0b1, hazeDistance = 1600, palace = true } = {}) {
  const panel = towerPanelTexture(), plain = ashlarTexture(1, 3), granite = ashlarTexture(.78, 9), dial = clockFaceTexture(), arcade = arcadeTexture(), parapet = parapetTexture(), roofT = castIronRoofTexture();
  const M = {
    panel: new THREE.MeshStandardMaterial({ ...panel, roughness: .88, normalScale: new THREE.Vector2(1.1, 1.1) }),
    stone: new THREE.MeshStandardMaterial({ ...plain, roughness: .9, normalScale: new THREE.Vector2(.9, .9) }),
    granite: new THREE.MeshStandardMaterial({ ...granite, roughness: .92, color: 0xc8c0b4 }),
    dial: new THREE.MeshStandardMaterial({ ...dial, roughness: .45, metalness: .15, normalScale: new THREE.Vector2(.8, .8) }),
    arcade: new THREE.MeshStandardMaterial({ ...arcade, roughness: .9, alphaTest: .5, side: THREE.DoubleSide }),
    parapet: new THREE.MeshStandardMaterial({ ...parapet, roughness: .9, alphaTest: .5, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x26231f, roughness: .95 }),
    iron: new THREE.MeshStandardMaterial({ ...roofT, roughness: .6, metalness: .35, color: 0xe6e6e0 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd7ad52, roughness: .3, metalness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: .15, metalness: .6 }),
  };
  for (const m of Object.values(M)) haze(m, hazeColor, hazeDistance);
  // Carved depth of the Gothic panelling: window reveals and recessed panels.
  parallax(M.panel, panel.heightMap, { scale: .04 });
  const k = new Kit(), panelUV = metreUV(11.6, 7.2, 5.8, 0), ash = metreUV(4, 4);

  // Plinth and shaft (3 -> 55 m) with corner buttresses and string courses.
  k.box('granite', -6.9, -1, -6.9, 6.9, 3, 6.9, ash, 'ny');
  k.box('panel', -5.8, 3, -5.8, 5.8, 55, 5.8, panelUV, 'nypy');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.box('stone', sx * 5.8 - .7, 3, sz * 5.8 - .7, sx * 5.8 + .7, 55, sz * 5.8 + .7, ash, 'ny');
    for (const y of [12, 24, 36, 48]) k.box('stone', sx * 5.8 - .85, y, sz * 5.8 - .85, sx * 5.8 + .85, y + .7, sz * 5.8 + .85, ash, 'ny'); // set-offs
  }
  for (const y of [3, 7.2, 14.4, 21.6, 28.8, 36, 43.2, 50.4]) k.box('stone', -6.15, y - .1, -6.15, 6.15, y + .35, 6.15, ash, 'ny');
  // Relief: projecting shafts at every bay division and transoms between tiers, so the
  // panelling throws real shadow lines instead of reading as a printed surface.
  for (let y = 3.6; y < 55; y += 7.2) { if (y > 4) k.box('stone', -5.98, y - .14, -5.98, 5.98, y + .1, 5.98, ash, 'ny'); }
  for (let b = -3; b <= 3; b++) { const a = b * 1.45;
    for (const s of [-1, 1]) {
      k.box('stone', s * 5.8 - (s > 0 ? 0 : .16), 3.4, a - .07, s * 5.8 + (s > 0 ? .16 : 0), 54.6, a + .07, ash, 'nypy');
      k.box('stone', a - .07, 3.4, s * 5.8 - (s > 0 ? 0 : .16), a + .07, 54.6, s * 5.8 + (s > 0 ? .16 : 0), ash, 'nypy');
    } }
  // Clock stage (55 -> 71 m): corbelled out, dials on all four faces.
  k.box('stone', -6.6, 54.4, -6.6, 6.6, 55.6, 6.6, ash);
  k.box('stone', -6.4, 55.6, -6.4, 6.4, 71, 6.4, ash, 'ny');
  for (const n of [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) k.facePlane('dial', n.clone().multiplyScalar(6.42).add(V(0, 63, 0)), n, 12.8, 16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('stone', sx * 6.4 - .8, 55.6, sz * 6.4 - .8, sx * 6.4 + .8, 71.6, sz * 6.4 + .8, ash);
  // Cornice, pierced parapet, belfry arcade.
  k.box('stone', -7.0, 71, -7.0, 7.0, 71.8, 7.0, ash);
  for (const n of [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) {
    k.facePlane('parapet', n.clone().multiplyScalar(6.85).add(V(0, 72.5, 0)), n, 13.7, 1.4);
    k.facePlane('arcade', n.clone().multiplyScalar(5.85).add(V(0, 76.3, 0)), n, 11.7, 7);
  }
  k.box('stone', -7.0, 73.2, -7.0, 7.0, 73.45, 7.0, ash, 'ny');
  k.box('dark', -5.1, 71.8, -5.1, 5.1, 79.8, 5.1, ash);
  k.box('stone', -6.2, 79.6, -6.2, 6.2, 80.3, 6.2, ash);
  // Corner pinnacles with gilded finials.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * 6.2, pz = sz * 6.2;
    k.box('stone', px - .55, 71.8, pz - .55, px + .55, 82, pz + .55, ash);
    k.frustum('stone', px, pz, 82, 87.5, .6, .05, ash);
    for (let y = 83; y < 87; y += 1.1) { const r = .6 * (1 - (y - 82) / 5.5) + .12; for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) k.geometry('gold', new THREE.SphereGeometry(.12, 6, 4), new THREE.Matrix4().makeTranslation(px + dx, y, pz + dz)); }
    k.geometry('gold', new THREE.SphereGeometry(.22, 10, 6), new THREE.Matrix4().makeTranslation(px, 87.7, pz));
  }
  // Cast-iron pyramid roof with two tiers of lucarnes and gilded hips.
  const roofUV = (p, n) => [(p.x + p.z) / 5.5, p.y / 5.5];
  k.frustum('iron', 0, 0, 80.3, 90, 5.9, 1.7, roofUV);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.beam('gold', V(sx * 5.9, 80.3, sz * 5.9), V(sx * 1.7, 90, sz * 1.7), .14);
  const slope = (y) => 5.9 + (1.7 - 5.9) * (y - 80.3) / (90 - 80.3);
  for (const n of [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) {
    const side = new THREE.Vector3().crossVectors(n, V(0, 1, 0));
    for (const [y, offsets, s] of [[82.4, [-2.6, 0, 2.6], 1], [86.2, [-1.1, 1.1], .75]]) for (const o of offsets) {
      const base = n.clone().multiplyScalar(slope(y) + .55 * s).add(side.clone().multiplyScalar(o)).add(V(0, y, 0));
      const w = .9 * s, hgt = 1.5 * s, d = 1.1 * s;
      const back = base.clone().sub(n.clone().multiplyScalar(d));
      const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => base.clone().add(side.clone().multiplyScalar(a * w / 2)).add(V(0, b * hgt, 0)));
      k.quad('iron', ...corners, undefined, n);
      k.facePlane('glass', base.clone().add(n.clone().multiplyScalar(.02)).add(V(0, hgt * .45, 0)), n, w * .5, hgt * .62);
      for (const a of [-1, 1]) { const e = side.clone().multiplyScalar(a * w / 2); k.quad('iron', base.clone().add(e), back.clone().add(e), back.clone().add(e).add(V(0, hgt, 0)), base.clone().add(e).add(V(0, hgt, 0)), undefined, side.clone().multiplyScalar(a)); }
      const apex = base.clone().add(V(0, hgt + .75 * s, 0)), apexB = back.clone().add(V(0, hgt + .75 * s, 0));
      for (const a of [-1, 1]) { const e = side.clone().multiplyScalar(a * w / 2 * 1.08); k.quad('iron', base.clone().add(e).add(V(0, hgt, 0)), back.clone().add(e).add(V(0, hgt, 0)), apexB, apex, undefined, side.clone().multiplyScalar(a).add(V(0, 1, 0))); }
      k.quad('iron', base.clone().add(side.clone().multiplyScalar(-w / 2)).add(V(0, hgt, 0)), base.clone().add(side.clone().multiplyScalar(w / 2)).add(V(0, hgt, 0)), apex, apex.clone().add(V(0, 0, 0)).lerp(apex, 1), undefined, n);
      k.geometry('gold', new THREE.SphereGeometry(.1 * s + .04, 6, 4), new THREE.Matrix4().makeTranslation(apex.x, apex.y + .12, apex.z));
    }
  }
  // Spire, gallery, orb and cross.
  k.box('gold', -1.95, 90, -1.95, 1.95, 90.35, 1.95, ash);
  k.frustum('iron', 0, 0, 90.35, 95.2, 1.55, .3, roofUV);
  for (const y of [91.6, 93.1, 94.4]) { const hw = 1.55 + (.3 - 1.55) * (y - 90.35) / 4.85 + .05; k.box('gold', -hw, y, -hw, hw, y + .14, hw, ash, 'ny'); }
  k.geometry('gold', new THREE.SphereGeometry(.42, 16, 10), new THREE.Matrix4().makeTranslation(0, 95.6, 0));
  k.beam('gold', V(0, 95.9, 0), V(0, 96.9, 0), .12); k.beam('gold', V(-.32, 96.5, 0), V(.32, 96.5, 0), .1);
  if (palace) {
    // The north end of the Palace of Westminster, running along the river from the tower.
    const x0 = -6.4, x1 = 15, z0 = 7, z1 = 70, top = 24, ridge = 31, mid = (x0 + x1) / 2;
    k.box('panel', x0, 0, z0, x1, top, z1, panelUV, 'ny');
    k.box('granite', x0 - .4, -1, z0, x1 + .4, 2.2, z1 + .4, ash, 'nynz');
    for (const y of [7.2, 14.4, 21.6]) k.box('stone', x0 - .25, y - .1, z0, x1 + .25, y + .35, z1 + .25, ash, 'nynz');
    for (let z = z0 + 1.45; z < z1 - .5; z += 1.45) k.box('stone', x0 - .16, 2.2, z - .07, x0, top, z + .07, ash, 'nypy');
    k.box('stone', x0 - .5, top, z0, x1 + .5, top + .7, z1 + .5, ash);
    // Steep slate roof with gabled end.
    const R = [V(x0, top + .7, z0), V(mid, ridge, z0), V(x1, top + .7, z0), V(x0, top + .7, z1), V(mid, ridge, z1), V(x1, top + .7, z1)];
    k.quad('iron', R[0], R[3], R[4], R[1], [[0, 0], [z1 / 5.5, 0], [z1 / 5.5, 1.4], [0, 1.4]], V(-1, 1, 0));
    k.quad('iron', R[2], R[1], R[4], R[5], [[0, 0], [0, 1.4], [z1 / 5.5, 1.4], [z1 / 5.5, 0]], V(1, 1, 0));
    k.quad('stone', R[3], R[5], R[4], R[4].clone(), [[0, 0], [5, 0], [2.5, 1.6], [2.5, 1.6]], V(0, 0, 1));
    k.beam('iron', R[1], R[4], .25);
    // Pierced parapet and a rhythm of pinnacles along the river front, turrets at the ends.
    k.facePlane('parapet', V(x0 - .45, top + 1.4, (z0 + z1) / 2), V(-1, 0, 0), z1 - z0, 1.4);
    for (let z = z0 + 2.9; z < z1; z += 5.8) { k.box('stone', x0 - .55, top, z - .3, x0 + .05, top + 2.6, z + .3, ash); k.frustum('stone', x0 - .25, z, top + 2.6, top + 4.4, .32, .03, ash); }
    for (const z of [z0 + 18, z0 + 42]) for (let r = 0; r < 3; r++) { const tx = mid; k.box('stone', tx - 2.2, top, z - 2.2, tx + 2.2, ridge + 2.5, z + 2.2, ash); k.frustum('iron', tx, z, ridge + 2.5, ridge + 7.5, 2.4, .2, roofUV); k.geometry('gold', new THREE.SphereGeometry(.18, 8, 5), new THREE.Matrix4().makeTranslation(tx, ridge + 7.7, z)); break; }
  }
  const group = k.build(M, 'Elizabeth Tower');
  group.userData.dispose = () => { panel.heightMap.dispose(); for (const m of Object.values(M)) { for (const key of ['map', 'normalMap']) m[key]?.dispose(); m.dispose(); } group.traverse(o => o.geometry?.dispose()); };
  return group;
}

// ============================================================ TOUR EIFFEL ===
// Half-width of the outline (m) from the real profile: 125 m base, 70 m at the
// first floor (57.6 m), 40 m at the second (115.7 m), tapering to the summit.
const eiffelHalf = h => h <= 115.7 ? 62.5 * Math.exp(-h / 98.6) : 19.5 * Math.exp(-(h - 115.7) / 140);
const legThickness = h => 25 + (eiffelHalf(115.7) - 25) * Math.min(1, h / 115.7);

function friezeTexture() {
  const W = 1024, H = 128; const [c, x] = canvas(W, H);
  x.fillStyle = '#6a5642'; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-out';
  const n = 16;
  for (let k = 0; k < n; k++) { const x0 = k * W / n + 7, x1 = (k + 1) * W / n - 7; pointedArch(x, x0, x1, 18, 18 + (x1 - x0) * .2, H - 16); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  x.strokeStyle = '#6a5642'; x.lineWidth = 2.5;
  for (let k = 0; k < n; k++) { const x0 = k * W / n + 7, x1 = (k + 1) * W / n - 7; for (let j = 0; j < 4; j++) { x.beginPath(); x.moveTo(x0, 30 + j * 22); x.lineTo(x1, 52 + j * 22); x.moveTo(x1, 30 + j * 22); x.lineTo(x0, 52 + j * 22); x.stroke(); } }
  x.fillStyle = '#7a644c'; x.fillRect(0, 0, W, 10); x.fillRect(0, H - 10, W, 10);
  grain(x, W, H, 10, 61);
  return tex(c, { srgb: true });
}

export function makeEiffelTower({ hazeColor = 0xb6b0a7, hazeDistance = 1500 } = {}) {
  const frieze = friezeTexture();
  const M = {
    // "Eiffel Tower brown" paint, slightly lighter on the lattice than in the shade.
    iron: new THREE.MeshStandardMaterial({ color: 0x77624b, roughness: .62, metalness: .35, side: THREE.DoubleSide }),
    deck: new THREE.MeshStandardMaterial({ color: 0x5e4d3b, roughness: .75, metalness: .25 }),
    frieze: new THREE.MeshStandardMaterial({ map: frieze, roughness: .65, metalness: .3, alphaTest: .5, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: 0x40484f, roughness: .12, metalness: .7 }),
    mast: new THREE.MeshStandardMaterial({ color: 0xb9bcbd, roughness: .5, metalness: .5 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x9b8f7c, roughness: .9 }),
  };
  const graded = { y0: 20, y1: 290, c0: [.84, .82, .8], c1: [1.14, 1.12, 1.08] };
  for (const [name, m] of Object.entries(M)) haze(m, hazeColor, hazeDistance, { gradient: name === 'mast' || name === 'glass' ? null : graded, ground: 4 });
  const k = new Kit();
  const chord = h => Math.max(.55, 1.5 * legThickness(Math.min(h, 115.7)) / 25);

  // Face lattice: main X, top tie, plus a 3x2 grid of secondary X bracing.
  function face(A0, B0, A1, B1, t) {
    k.beam('iron', A0, B1, t * .62); k.beam('iron', B0, A1, t * .62); k.beam('iron', A1, B1, t * .7);
    const Q = (u, v) => A0.clone().lerp(B0, u).lerp(A1.clone().lerp(B1, u), v);
    const cols = 3, rows = 2;
    for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
      const u0 = a / cols, u1 = (a + 1) / cols, v0 = b / rows, v1 = (b + 1) / rows;
      k.beam('iron', Q(u0, v0), Q(u1, v1), t * .22); k.beam('iron', Q(u1, v0), Q(u0, v1), t * .22);
      if (b === 0) k.beam('iron', Q(u0, .5), Q(u1, .5), t * .2);
      if (a > 0) k.beam('iron', Q(u0, v0), Q(u0, v1), t * .2);
    }
  }
  // Four legs, 0 -> 115.7 m.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const corner = (i, j, h) => { const wo = eiffelHalf(h), wi = Math.max(0, wo - legThickness(h)); return V(sx * (i ? wo : wi), h, sz * (j ? wo : wi)); };
    const ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
    let h0 = 0;
    while (h0 < 115.7 - .1) {
      const h1 = Math.min(115.7, h0 + Math.max(4, Math.min(11, legThickness(h0) * .42)));
      for (let c = 0; c < 4; c++) {
        const [i, j] = ring[c], [i2, j2] = ring[(c + 1) % 4];
        k.beam('iron', corner(i, j, h0), corner(i, j, h1), chord(h0));
        face(corner(i, j, h0), corner(i2, j2, h0), corner(i, j, h1), corner(i2, j2, h1), chord(h0));
      }
      h0 = h1;
    }
    // Masonry foot of each leg.
    const wo = eiffelHalf(0), wi = wo - legThickness(0);
    k.box('stone', Math.min(sx * wi, sx * wo) - 1, -2, Math.min(sz * wi, sz * wo) - 1, Math.max(sx * wi, sx * wo) + 1, 1.2, Math.max(sz * wi, sz * wo) + 1);
  }
  // Decorative base arches on the four faces, as curved lattice girders.
  for (let f = 0; f < 4; f++) {
    const rot = new THREE.Matrix4().makeRotationY(f * Math.PI / 2);
    const P = (theta, depth) => { const y = 39 * Math.sin(theta) - depth; const inner = Math.max(1, eiffelHalf(y) - legThickness(y)); return V(-Math.cos(theta) * (inner + .5), y, eiffelHalf(y) - 1.2).applyMatrix4(rot); };
    const steps = 28; let prevO = null, prevI = null;
    for (let s = 0; s <= steps; s++) {
      const th = .12 + (Math.PI - .24) * s / steps, o = P(th, 0), i = P(th, 2.6 + 1.6 * Math.sin(th));
      if (prevO) { k.beam('iron', prevO, o, .8); k.beam('iron', prevI, i, .6); k.beam('iron', prevO, i, .32); }
      k.beam('iron', o, i, .35); prevO = o; prevI = i;
    }
  }
  // First floor (57.6 m): deck, pierced frieze band, cornice and railing.
  const w1 = eiffelHalf(57.6) + 1.5;
  k.box('deck', -w1, 56.8, -w1, w1, 57.8, w1);
  for (let f = 0; f < 4; f++) {
    const n = [V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0), V(0, 0, -1)][f];
    k.facePlane('frieze', n.clone().multiplyScalar(w1).add(V(0, 61, 0)), n, 2 * w1, 6.4);
    k.facePlane('frieze', n.clone().multiplyScalar(w1 - 3).add(V(0, 61, 0)), n, 2 * w1 - 6, 6.4);
  }
  k.box('deck', -w1 - .4, 64.2, -w1 - .4, w1 + .4, 64.9, w1 + .4);
  for (const s of [-1, 1]) { k.beam('iron', V(-w1, 66, s * w1), V(w1, 66, s * w1), .15); k.beam('iron', V(s * w1, 66, -w1), V(s * w1, 66, w1), .15); }
  // Second floor (115.7 m).
  const w2 = eiffelHalf(115.7) + 1.2;
  k.box('deck', -w2, 115.2, -w2, w2, 116.2, w2);
  for (let f = 0; f < 4; f++) { const n = [V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0), V(0, 0, -1)][f]; k.facePlane('frieze', n.clone().multiplyScalar(w2).add(V(0, 118, 0)), n, 2 * w2, 3.6); }
  k.box('deck', -w2 - .3, 119.7, -w2 - .3, w2 + .3, 120.2, w2 + .3);
  // Upper shaft, 116 -> 276 m: one square lattice column.
  {
    let h0 = 116.2;
    while (h0 < 276 - .1) {
      const w = eiffelHalf(h0), h1 = Math.min(276, h0 + Math.max(3.5, Math.min(10, w * .75)));
      const c = (sx, sz, h) => V(sx * eiffelHalf(h), h, sz * eiffelHalf(h));
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]], t = Math.max(.35, w * .07);
      for (let i = 0; i < 4; i++) {
        const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % 4];
        k.beam('iron', c(ax, az, h0), c(ax, az, h1), t * 1.4);
        face(c(ax, az, h0), c(bx, bz, h0), c(ax, az, h1), c(bx, bz, h1), t);
      }
      h0 = h1;
    }
    const wi = eiffelHalf(196) + .8; k.box('deck', -wi, 195.6, -wi, wi, 196.2, wi); // intermediate platform
  }
  // Summit: third-floor gallery and cabin, upper cabin, lantern, masts.
  k.box('deck', -8.6, 275.4, -8.6, 8.6, 276.3, 8.6);
  k.box('glass', -7.4, 276.3, -7.4, 7.4, 281.5, 7.4, metreUV(1, 1), 'ny');
  for (let i = -7; i <= 7; i += 1.85) for (const s of [-1, 1]) { k.box('iron', i - .12, 276.3, s * 7.4 - .12, i + .12, 281.5, s * 7.4 + .12); k.box('iron', s * 7.4 - .12, 276.3, i - .12, s * 7.4 + .12, 281.5, i + .12); }
  k.box('deck', -8, 281.5, -8, 8, 282.3, 8);
  for (const s of [-1, 1]) { k.beam('iron', V(-8.5, 277.4, s * 8.5), V(8.5, 277.4, s * 8.5), .12); k.beam('iron', V(s * 8.5, 277.4, -8.5), V(s * 8.5, 277.4, 8.5), .12); }
  k.box('iron', -5.4, 282.3, -5.4, 5.4, 287.6, 5.4);
  k.box('glass', -5.45, 283.6, -5.45, 5.45, 286.6, 5.45, metreUV(1, 1), 'nypy');
  k.box('deck', -5.9, 287.6, -5.9, 5.9, 288.3, 5.9);
  k.geometry('iron', new THREE.CylinderGeometry(2.6, 3.1, 4, 16), new THREE.Matrix4().makeTranslation(0, 290.3, 0));
  k.geometry('glass', new THREE.CylinderGeometry(2.65, 2.65, 1.6, 16, 1, true), new THREE.Matrix4().makeTranslation(0, 290.6, 0));
  k.geometry('iron', new THREE.SphereGeometry(2.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 292.3, 0));
  k.geometry('mast', new THREE.CylinderGeometry(.75, .95, 18, 10), new THREE.Matrix4().makeTranslation(0, 303, 0));
  k.geometry('mast', new THREE.CylinderGeometry(.3, .55, 18, 8), new THREE.Matrix4().makeTranslation(0, 321, 0));
  for (const [y, s] of [[298, 1.6], [306, 1.2], [314, .9]]) for (let a = 0; a < 4; a++) {
    const m = new THREE.Matrix4().makeRotationY(a * Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(1.1, y, 0));
    k.geometry('mast', new THREE.BoxGeometry(.35, s, s), m);
  }
  const group = k.build(M, 'Tour Eiffel');
  group.userData.dispose = () => { frieze.dispose(); for (const m of Object.values(M)) m.dispose(); group.traverse(o => o.geometry?.dispose()); };
  return group;
}

// ============================================================ CAST SHADOWS ==
// The sun's shadow map only covers the boat, so monuments project their own
// shadow along the sun direction onto the river surface and the quay wall.
// Overlapping lattice members must not darken twice: the stencil keeps each
// pixel to one shadow layer. Shadows live on layer 1, which the water's mirror
// camera does not render, so they are not reflected back into the river.
let stencilId = 1;
export function addCastShadow(monument, { toLight, opacity = .35, waterY = .06, wallX = 43.66, quayLevel = 3.78, fade = 900 }) {
  const geos = [];
  monument.traverse(o => { if (o.isMesh && o.geometry) { const g = new THREE.BufferGeometry(); g.setAttribute('position', o.geometry.attributes.position); geos.push(g); } });
  const L = new THREE.Vector3().copy(toLight).normalize().negate();
  const ref = stencilId++ % 255 + 1;
  const planes = [
    { n: V(0, 1, 0), c: waterY, region: `step(abs(vWorld.x),${wallX.toFixed(2)})` },
    { n: V(1, 0, 0), c: wallX, region: `step(${waterY.toFixed(2)},vWorld.y)*step(vWorld.y,${quayLevel.toFixed(2)})` },
  ];
  const meshes = [];
  for (const plane of planes) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { L: { value: L }, opacity: { value: opacity } },
      transparent: true, depthWrite: false, depthTest: true,
      stencilWrite: true, stencilRef: ref, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp,
      vertexShader: `uniform vec3 L;varying vec3 vWorld;varying float vT;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 n=vec3(${plane.n.toArray()});
          float t=max(0.,(${plane.c.toFixed(3)}-dot(n,w.xyz))/dot(n,L));vec3 p=w.xyz+t*L;vWorld=p;vT=t;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `uniform float opacity;varying vec3 vWorld;varying float vT;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        void main(){
          #include <logdepthbuf_fragment>
          float inside=${plane.region};if(inside<.5)discard;
          // Penumbra widens with distance from the caster: far shadow parts are lighter.
          float a=opacity*(1.-.35*smoothstep(0.,420.,vT))*exp(-distance(cameraPosition,vWorld)/${fade.toFixed(1)});
          gl_FragColor=vec4(vec3(0.),a);
        }`,
    });
    for (const g of geos) {
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 2; m.name = monument.name + ' · ombra';
      meshes.push(m);
    }
  }
  // Shadows are children of the monument so they move with the river world; their
  // world-space projection undoes the parent transform in the shader.
  for (const m of meshes) monument.add(m);
  const prev = monument.userData.dispose;
  monument.userData.dispose = () => { prev?.(); for (const m of meshes) m.material.dispose(); };
  return meshes;
}
export { haze, canvas, rng, normalFrom, grain, tex, limestoneBlocks, soot, pointedArch, V };
