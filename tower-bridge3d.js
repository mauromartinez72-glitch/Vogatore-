// Tower Bridge, modelled: two Victorian Gothic towers (granite body with
// Portland-stone dressings) with octagonal corner turrets, machicolated and
// crenellated parapets, steep slate roofs with lucarnes and gilded finials;
// the two enclosed high-level walkways (white chords, blue lattice) on
// cantilever brackets; bascule leaves with blue plate girders and lamp
// standards; side spans hung from curved lattice chains.
// Local frame of the crossing: x along the bridge, y up, z across (river axis).
import * as THREE from './vendor/three.module.js';
import { Kit } from './monuments3d.js';
import * as Weathering from './weathering.js';
import { parallax } from './relief-parallax.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function normalFrom(hc, strength) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, x] = canvas(w, h), img = x.createImageData(w, h), d = img.data;
  const H = (i, j) => src[(Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j - 1) - H(i, j + 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    d[k] = (-dx * l * .5 + .5) * 255; d[k + 1] = (-dy * l * .5 + .5) * 255; d[k + 2] = (l * .5 + .5) * 255; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c;
}
function tex(c, srgb, repeat = false) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------------------------------------------------------------- textures
const TOP = 30.2, BASE = 3.53; // facade texture spans BASE..TOP
const STOREYS = [6.6, 12.6, 18.5, 24.2, 29.3];
function stoneCourses(x, h, W, H, ppm, seed, granite) {
  const r = rng(seed), course = .45 * ppm;
  for (let y = 0, row = 0; y < H; y += course, row++) {
    const off = (row % 2) * .6 * ppm;
    for (let bx = -off; bx < W; bx += ppm * (.9 + r() * .7)) {
      const v = .9 + r() * .16, base = granite ? [164, 156, 143] : [186, 176, 157];
      x.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v * (.98 + r() * .04) | 0})`; x.fillRect(bx, y, ppm * 1.7, course);
      h.fillStyle = `rgb(${190 + r() * 25 | 0},0,0)`; h.fillRect(bx, y, ppm * 1.7, course);
      x.fillStyle = 'rgba(80,74,66,.3)'; x.fillRect(bx, y, 1.5, course); h.fillStyle = '#700000'; h.fillRect(bx, y, 1.5, course);
    }
    x.fillStyle = 'rgba(80,74,66,.3)'; x.fillRect(0, y, W, 1.5); h.fillStyle = '#700000'; h.fillRect(0, y, W, 1.5);
  }
}
function pointed(ctx, x0, x1, yTop, ySpring, yBottom, flat = .45) {
  const cx = (x0 + x1) / 2;
  ctx.beginPath(); ctx.moveTo(x0, yBottom); ctx.lineTo(x0, ySpring);
  ctx.quadraticCurveTo(x0, yTop + (ySpring - yTop) * flat, cx, yTop);
  ctx.quadraticCurveTo(x1, yTop + (ySpring - yTop) * flat, x1, ySpring);
  ctx.lineTo(x1, yBottom); ctx.closePath();
}
// A dressed Portland-stone window: n lights, transom, pointed heads, hood mould.
function gothicWindow(x, h, cx, yTop, w, hgt, lights, ppm) {
  const pad = .16 * ppm, x0 = cx - w / 2, x1 = cx + w / 2;
  x.fillStyle = '#dcd8cd'; x.fillRect(x0 - pad, yTop - pad, w + 2 * pad, hgt + 2 * pad);
  h.fillStyle = '#e6e6e6'; h.fillRect(x0 - pad, yTop - pad, w + 2 * pad, hgt + 2 * pad);
  // Hood mould with label stops.
  x.fillStyle = '#e4e0d5'; x.fillRect(x0 - pad * 1.8, yTop - pad * 1.9, w + pad * 3.6, pad * .7); x.fillRect(x0 - pad * 1.8, yTop - pad * 1.9, pad * .7, pad * 2.2); x.fillRect(x1 + pad * 1.1, yTop - pad * 1.9, pad * .7, pad * 2.2);
  h.fillStyle = '#ffffff'; h.fillRect(x0 - pad * 1.8, yTop - pad * 1.9, w + pad * 3.6, pad * .7);
  const lw = w / lights, mull = .1 * ppm, tr = yTop + hgt * .62;
  for (let i = 0; i < lights; i++) {
    const a = x0 + i * lw + mull / 2, b = x0 + (i + 1) * lw - mull / 2;
    for (const [ya, yb] of [[yTop, tr - mull / 2], [tr + mull / 2, yTop + hgt]]) {
      if (ya === yTop) pointed(x, a, b, ya, ya + (b - a) * .55, yb); else { x.beginPath(); x.rect(a, ya, b - a, yb - ya); }
      const g = x.createLinearGradient(0, ya, 0, yb); g.addColorStop(0, '#5d6870'); g.addColorStop(.35, '#2a3036'); g.addColorStop(1, '#1d2125'); x.fillStyle = g; x.fill();
      if (ya === yTop) pointed(h, a, b, ya, ya + (b - a) * .55, yb); else { h.beginPath(); h.rect(a, ya, b - a, yb - ya); }
      h.fillStyle = '#303030'; h.fill();
      // leaded glazing bars
      x.fillStyle = 'rgba(160,165,165,.35)'; for (let y = ya + 6; y < yb; y += 9) x.fillRect(a, y, b - a, 1);
    }
  }
  // Sill.
  x.fillStyle = '#e2ded3'; x.fillRect(x0 - pad * 1.5, yTop + hgt + pad * .6, w + pad * 3, pad * .8); h.fillStyle = '#ffffff'; h.fillRect(x0 - pad * 1.5, yTop + hgt + pad * .6, w + pad * 3, pad * .8);
}
function facadeTexture(widthM, portal) {
  const ppm = 52, W = Math.round(widthM * ppm), Hh = Math.round((TOP - BASE) * ppm);
  const [c, x] = canvas(W, Hh), [hc, h] = canvas(W, Hh);
  const Y = y => (TOP - y) * ppm, cx = W / 2;
  stoneCourses(x, h, W, Hh, ppm, portal ? 7 : 3, false);
  // Rusticated granite plinth.
  x.save(); x.beginPath(); x.rect(0, Y(STOREYS[0]), W, Hh - Y(STOREYS[0])); x.clip(); stoneCourses(x, h, W, Hh, ppm * 1.4, 9, true); x.restore();
  // String courses (also geometry; here their shadow and wash).
  for (const s of STOREYS) { x.fillStyle = '#d6d1c4'; x.fillRect(0, Y(s) - .18 * ppm, W, .3 * ppm); x.fillStyle = 'rgba(40,36,30,.35)'; x.fillRect(0, Y(s) + .12 * ppm, W, .12 * ppm); h.fillStyle = '#ffffff'; h.fillRect(0, Y(s) - .18 * ppm, W, .3 * ppm); }
  const win = (cxM, yTop, wM, hM, n) => gothicWindow(x, h, cx + cxM * ppm, Y(yTop), wM * ppm, hM * ppm, n, ppm);
  if (portal) { // road arch through the tower, on the faces along the bridge
    const pw = 7.2 * ppm, x0 = cx - pw / 2;
    x.fillStyle = '#d8d3c6'; pointed(x, x0 - 14, x0 + pw + 14, Y(13.2) - 14, Y(10.4), Y(BASE)); x.fill();
    pointed(x, x0, x0 + pw, Y(13.2), Y(10.4), Y(BASE)); const g = x.createLinearGradient(0, Y(13), 0, Y(BASE)); g.addColorStop(0, '#15181b'); g.addColorStop(1, '#2b2c2b'); x.fillStyle = g; x.fill();
    pointed(h, x0, x0 + pw, Y(13.2), Y(10.4), Y(BASE)); h.fillStyle = '#000'; h.fill();
    win(0, 17.6, 3.0, 3.2, 3); for (const s of [-1, 1]) win(s * 3.8, 17.4, 1.1, 2.6, 1);
  } else {
    for (const s of [-1, 1]) win(s * 1.9, 11.6, 1.3, 3.8, 2);
    win(0, 17.8, 3.2, 4.0, 3); for (const s of [-1, 1]) win(s * 3.4, 17.2, .9, 2.8, 1);
  }
  for (const s of [-1, 0, 1]) win(s * (widthM > 10 ? 3.6 : 2.7), 23.4, 1.5, 3.6, 2);
  win(0, 28.4, 3.0, 3.0, 3); for (const s of [-1, 1]) win(s * (widthM > 10 ? 4.2 : 3.3), 28.0, .9, 2.4, 1);
  // Soot and rain streaks.
  const r = rng(widthM * 10 | 0);
  for (let i = 0; i < 80; i++) { const sx = r() * W, sl = Hh * (.1 + r() * .4), sy = r() * Hh * .7, g = x.createLinearGradient(0, sy, 0, sy + sl); g.addColorStop(0, `rgba(50,46,40,${.08 + r() * .14})`); g.addColorStop(1, 'rgba(50,46,40,0)'); x.fillStyle = g; x.fillRect(sx, sy, 2 + r() * 10, sl); }
  const out = { map: tex(c, true), normalMap: tex(normalFrom(hc, 2.4), false) };
  Object.defineProperty(out, 'heightMap', { value: tex(hc, false) });
  return out;
}
function turretTexture() {
  const ppm = 64, W = 512, Hh = Math.round((33.5 - BASE) * ppm / 2);
  const [c, x] = canvas(W, Hh), [hc, h] = canvas(W, Hh);
  stoneCourses(x, h, W, Hh, ppm / 2, 13, false);
  const Y = y => (33.5 - y) * ppm / 2;
  for (const s of [...STOREYS, 31.3]) { x.fillStyle = '#d6d1c4'; x.fillRect(0, Y(s) - 5, W, 8); h.fillStyle = '#fff'; h.fillRect(0, Y(s) - 5, W, 8); }
  for (let f = 0; f < 8; f++) if (f % 2 === 0) for (const y of [10.5, 16.2, 22, 27.5]) {
    const cx = (f + .5) * W / 8, w = 14, top = Y(y + 1.6);
    x.fillStyle = '#dcd8cd'; x.fillRect(cx - w / 2 - 4, top - 4, w + 8, (1.6 * ppm / 2) + 8);
    pointed(x, cx - w / 2, cx + w / 2, top, top + 8, top + 1.6 * ppm / 2); x.fillStyle = '#23272b'; x.fill();
    pointed(h, cx - w / 2, cx + w / 2, top, top + 8, top + 1.6 * ppm / 2); h.fillStyle = '#202020'; h.fill();
  }
  const out = { map: tex(c, true), normalMap: tex(normalFrom(hc, 2), false) };
  Object.defineProperty(out, 'heightMap', { value: tex(hc, false) });
  return out;
}
function slateTexture() {
  const W = 256, Hh = 256, [c, x] = canvas(W, Hh), [hc, h] = canvas(W, Hh), r = rng(21);
  x.fillStyle = '#3f464d'; x.fillRect(0, 0, W, Hh); h.fillStyle = '#000'; h.fillRect(0, 0, W, Hh);
  for (let row = 0; row < 16; row++) for (let i = -1; i < 9; i++) {
    const cx = i * 32 + (row % 2) * 16 + 16, y = row * 16;
    const v = .85 + r() * .3; x.fillStyle = `rgb(${62 * v | 0},${69 * v | 0},${77 * v | 0})`;
    x.beginPath(); x.moveTo(cx - 16, y); x.lineTo(cx + 16, y); x.lineTo(cx + 16, y + 10); x.quadraticCurveTo(cx, y + 22, cx - 16, y + 10); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(20,24,28,.7)'; x.lineWidth = 1.2; x.stroke();
    const g = h.createLinearGradient(0, y, 0, y + 18); g.addColorStop(0, '#202020'); g.addColorStop(1, '#d0d0d0'); h.fillStyle = g;
    h.beginPath(); h.moveTo(cx - 16, y); h.lineTo(cx + 16, y); h.lineTo(cx + 16, y + 10); h.quadraticCurveTo(cx, y + 22, cx - 16, y + 10); h.closePath(); h.fill();
  }
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(120,130,110,${.05 + r() * .08})`; x.fillRect(r() * W, r() * Hh, 8 + r() * 30, 3 + r() * 8); } // lichen
  return { map: tex(c, true, true), normalMap: tex(normalFrom(hc, 1.6), false, true) };
}

// ------------------------------------------------------------------- model
export function makeTowerBridge({ towers = [-24, 24], halfX = 4.65, halfZ = 6.4, deckY = 7.2, shoreX = 52 } = {}) {
  const fz = facadeTexture(2 * halfX, false), fx = facadeTexture(2 * halfZ, true), tt = turretTexture(), sl = slateTexture();
  const M = {
    faceZ: new THREE.MeshStandardMaterial({ ...fz, roughness: .88, normalScale: new THREE.Vector2(1.1, 1.1) }),
    faceX: new THREE.MeshStandardMaterial({ ...fx, roughness: .88, normalScale: new THREE.Vector2(1.1, 1.1) }),
    turret: new THREE.MeshStandardMaterial({ ...tt, roughness: .88 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xd8d0bf, roughness: .85 }),
    granite: new THREE.MeshStandardMaterial({ color: 0x8f8b84, roughness: .9 }),
    slate: new THREE.MeshStandardMaterial({ ...sl, roughness: .62, metalness: .05, normalScale: new THREE.Vector2(.9, .9) }),
    blue: new THREE.MeshPhysicalMaterial({ color: 0x5f97c4, roughness: .45, metalness: .25, clearcoat: .3, clearcoatRoughness: .4 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xe9ecea, roughness: .42, metalness: .15, clearcoat: .3 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8ae55, roughness: .28, metalness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x56626b, roughness: .7, metalness: .35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: .15, metalness: .5 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xf3e6c4, emissive: 0xffd08a, emissiveIntensity: .25, roughness: .4 }),
  };
  for (const key of ['faceZ', 'faceX', 'turret', 'stone']) Weathering.stone(M[key], { streaks: .8, key: 'tb-' + key });
  Weathering.stone(M.granite, { waterline: true, key: 'tb-granite' });
  // Deep Gothic window reveals and mouldings on the granite-and-Portland towers.
  parallax(M.faceZ, fz.heightMap, { scale: .55 / (2 * halfX) }); parallax(M.faceX, fx.heightMap, { scale: .3 / (2 * halfZ) }); parallax(M.turret, tt.heightMap, { scale: .035 });
  const k = new Kit();
  const facade = (key, a, b, c, d, out) => k.quad(key, a, b, c, d, [[0, 0], [1, 0], [1, 1], [0, 1]], out);

  for (const tx of towers) {
    const x0 = tx - halfX, x1 = tx + halfX;
    // Body faces (dressed facades), from the pier top to the machicolation.
    for (const s of [-1, 1]) {
      facade('faceZ', V(x0, BASE, s * halfZ), V(x1, BASE, s * halfZ), V(x1, TOP, s * halfZ), V(x0, TOP, s * halfZ), V(0, 0, s));
      facade('faceX', V(tx + s * halfX, BASE, -halfZ), V(tx + s * halfX, BASE, halfZ), V(tx + s * halfX, TOP, halfZ), V(tx + s * halfX, TOP, -halfZ), V(s, 0, 0));
    }
    // String courses as real projecting mouldings.
    for (const y of STOREYS) k.box('stone', x0 - .14, y - .14, -halfZ - .14, x1 + .14, y + .16, halfZ + .14);
    k.box('granite', x0 - .35, BASE, -halfZ - .35, x1 + .35, BASE + .7, halfZ + .35, undefined, 'ny');
    // Machicolation: corbel table, projecting parapet, crenellations.
    k.box('stone', x0 - .45, TOP - .1, -halfZ - .45, x1 + .45, TOP + .9, halfZ + .45);
    for (const s of [-1, 1]) for (let u = -halfX + .4; u < halfX; u += .62) k.box('stone', tx + u - .13, TOP - .9, s * halfZ - (s > 0 ? 0 : .42), tx + u + .13, TOP - .1, s * halfZ + (s > 0 ? .42 : 0));
    for (const s of [-1, 1]) for (let u = -halfZ + .4; u < halfZ; u += .62) k.box('stone', tx + s * halfX - (s > 0 ? 0 : .42), TOP - .9, u - .13, tx + s * halfX + (s > 0 ? .42 : 0), TOP - .1, u + .13);
    const crenel = (ax, az, bx, bz) => { const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 1.05); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + .55) / n; const p = (t) => [ax + (bx - ax) * t, az + (bz - az) * t]; const [px0, pz0] = p(t0), [px1, pz1] = p(t1); k.box('stone', Math.min(px0, px1) - .18, TOP + .9, Math.min(pz0, pz1) - .18, Math.max(px0, px1) + .18, TOP + 1.65, Math.max(pz0, pz1) + .18); } };
    crenel(x0 - .3, -halfZ - .3, x1 + .3, -halfZ - .3); crenel(x0 - .3, halfZ + .3, x1 + .3, halfZ + .3); crenel(x0 - .3, -halfZ - .3, x0 - .3, halfZ + .3); crenel(x1 + .3, -halfZ - .3, x1 + .3, halfZ + .3);
    // Octagonal corner turrets with slate spirelets and gilded finials.
    const tr = 1.35;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = tx + sx * halfX, cz = sz * halfZ;
      const shaft = new THREE.CylinderGeometry(tr, tr, 33.5 - BASE, 8, 1, true, Math.PI / 8);
      k.geometry('turret', shaft, new THREE.Matrix4().makeTranslation(cx, (33.5 + BASE) / 2, cz)); shaft.dispose();
      for (const y of [...STOREYS, 31.3]) { const ring = new THREE.CylinderGeometry(tr + .14, tr + .14, .3, 8, 1, false, Math.PI / 8); k.geometry('stone', ring, new THREE.Matrix4().makeTranslation(cx, y, cz)); ring.dispose(); }
      const cap = new THREE.CylinderGeometry(tr + .3, tr + .12, .8, 8, 1, false, Math.PI / 8); k.geometry('stone', cap, new THREE.Matrix4().makeTranslation(cx, 33.9, cz)); cap.dispose();
      const spire = new THREE.ConeGeometry(tr + .15, 6.4, 8, 1, false, Math.PI / 8); k.geometry('slate', spire, new THREE.Matrix4().makeTranslation(cx, 34.3 + 3.2, cz)); spire.dispose();
      for (const y of [35.6, 37.2]) { const band = new THREE.CylinderGeometry((tr + .15) * (1 - (y - 34.3) / 6.4) + .03, (tr + .15) * (1 - (y - 34.3) / 6.4) + .05, .12, 8, 1, false, Math.PI / 8); k.geometry('gold', band, new THREE.Matrix4().makeTranslation(cx, y, cz)); band.dispose(); }
      const ball = new THREE.SphereGeometry(.16, 10, 6); k.geometry('gold', ball, new THREE.Matrix4().makeTranslation(cx, 40.85, cz)); ball.dispose();
      k.beam('gold', V(cx, 40.6, cz), V(cx, 41.9, cz), .07);
    }
    // Main roof: steep slate pyramid, gilded hips, lucarnes, lantern and finial.
    const rb = TOP + 1.65, rt = 40.2, bx = halfX - .2, bz = halfZ - .2, tx2 = .55, tz2 = .9;
    const R0 = [V(tx - bx, rb, -bz), V(tx + bx, rb, -bz), V(tx + bx, rb, bz), V(tx - bx, rb, bz)], R1 = [V(tx - tx2, rt, -tz2), V(tx + tx2, rt, -tz2), V(tx + tx2, rt, tz2), V(tx - tx2, rt, tz2)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, mid = R0[i].clone().add(R0[j]).multiplyScalar(.5).sub(V(tx, 0, 0)); const w = R0[i].distanceTo(R0[j]) / 3; k.quad('slate', R0[i], R0[j], R1[j], R1[i], [[0, 0], [w, 0], [w * .2, 3], [0, 3]], V(mid.x, 0, mid.z)); k.beam('gold', R0[i], R1[i], .1); }
    k.box('slate', tx - tx2, rt, -tz2, tx + tx2, rt + .05, tz2);
    const lantern = new THREE.CylinderGeometry(.55, .7, 1.6, 8, 1, false, Math.PI / 8); k.geometry('iron', lantern, new THREE.Matrix4().makeTranslation(tx, rt + .8, 0)); lantern.dispose();
    const lcap = new THREE.ConeGeometry(.75, 1.4, 8, 1, false, Math.PI / 8); k.geometry('slate', lcap, new THREE.Matrix4().makeTranslation(tx, rt + 2.3, 0)); lcap.dispose();
    k.beam('gold', V(tx, rt + 2.9, 0), V(tx, rt + 4.6, 0), .09);
    for (const y of [rt + 3.4, rt + 3.9]) { const orb = new THREE.SphereGeometry(.18, 10, 6); k.geometry('gold', orb, new THREE.Matrix4().makeTranslation(tx, y, 0)); orb.dispose(); }
    // Lucarnes (two on each long face, one on each short face).
    const slopeZ = y => bz + (tz2 - bz) * (y - rb) / (rt - rb), slopeX = y => bx + (tx2 - bx) * (y - rb) / (rt - rb);
    const lucarne = (base, n, side, w, hgt) => {
      const back = base.clone().sub(n.clone().multiplyScalar(1.3)), up = V(0, hgt, 0), sd = side.clone().multiplyScalar(w / 2);
      k.quad('stone', base.clone().sub(sd), base.clone().add(sd), base.clone().add(sd).add(up), base.clone().sub(sd).add(up), undefined, n);
      k.quad('glass', base.clone().sub(sd.clone().multiplyScalar(.6)).add(V(0, .25, 0)).add(n.clone().multiplyScalar(.02)), base.clone().add(sd.clone().multiplyScalar(.6)).add(V(0, .25, 0)).add(n.clone().multiplyScalar(.02)), base.clone().add(sd.clone().multiplyScalar(.6)).add(up.clone().multiplyScalar(.85)).add(n.clone().multiplyScalar(.02)), base.clone().sub(sd.clone().multiplyScalar(.6)).add(up.clone().multiplyScalar(.85)).add(n.clone().multiplyScalar(.02)), undefined, n);
      const apex = base.clone().add(up).add(V(0, w * .7, 0)), apexB = back.clone().add(up).add(V(0, w * .7, 0));
      k.quad('stone', base.clone().sub(sd).add(up), base.clone().add(sd).add(up), apex, apex.clone(), undefined, n);
      for (const a of [-1, 1]) { const e = sd.clone().multiplyScalar(a * 1.1); k.quad('slate', base.clone().add(e).add(up), back.clone().add(e).add(up), apexB, apex, undefined, side.clone().multiplyScalar(a).add(V(0, 1, 0))); k.quad('stone', base.clone().add(sd.clone().multiplyScalar(a)), back.clone().add(sd.clone().multiplyScalar(a)), back.clone().add(sd.clone().multiplyScalar(a)).add(up), base.clone().add(sd.clone().multiplyScalar(a)).add(up), undefined, side.clone().multiplyScalar(a)); }
      k.beam('gold', apex, apex.clone().add(V(0, .7, 0)), .06);
    };
    const y0 = rb + 1.2;
    for (const s of [-1, 1]) { for (const o of [-1.6, 1.6]) lucarne(V(tx + o, y0, s * (slopeZ(y0) + .5)), V(0, 0, s), V(1, 0, 0), 1.1, 1.5); lucarne(V(tx + s * (slopeX(y0) + .5), y0, 0), V(s, 0, 0), V(0, 0, 1), 1.0, 1.4); }
  }

  // High-level walkways between the towers, on cantilever brackets.
  const wx0 = towers[0] + halfX, wx1 = towers[1] - halfX, wb = 25.8, wt = 28.5;
  for (const zc of [-4.1, 4.1]) {
    for (const zf of [zc - 1.2, zc + 1.2]) {
      k.box('white', wx0, wb, zf - .2, wx1, wb + .45, zf + .2); k.box('white', wx0, wt - .4, zf - .2, wx1, wt, zf + .2);
      const n = 16, step = (wx1 - wx0) / n;
      for (let i = 0; i <= n; i++) { const x = wx0 + i * step; k.box('blue', x - .12, wb + .45, zf - .12, x + .12, wt - .4, zf + .12); }
      for (let i = 0; i < n; i++) { const a = wx0 + i * step, b = a + step; k.beam('blue', V(a, wb + .45, zf), V(b, wt - .4, zf), .13); k.beam('blue', V(b, wb + .45, zf), V(a, wt - .4, zf), .13); k.beam('blue', V(a + step / 2, wb + .45, zf), V(a + step / 2, wt - .4, zf), .06); }
    }
    k.box('blue', wx0, wb - .05, zc - 1.2, wx1, wb + .2, zc + 1.2); // floor
    const roofG = new THREE.CylinderGeometry(1.35, 1.35, wx1 - wx0, 12, 1, true, -Math.PI / 2 * .55, Math.PI * .55); roofG.rotateZ(Math.PI / 2);
    k.geometry('white', roofG, new THREE.Matrix4().makeTranslation((wx0 + wx1) / 2, wt - 1.0, zc).multiply(new THREE.Matrix4().makeScale(1, 1, 1))); roofG.dispose();
    // Cantilever brackets, curved, from the tower faces.
    for (const [xa, dir] of [[wx0, 1], [wx1, -1]]) for (const zf of [zc - 1.2, zc + 1.2]) {
      let prev = null;
      for (let i = 0; i <= 10; i++) { const t = i / 10, x = xa + dir * 6.5 * t, y = 20.2 + (wb - 20.2) * Math.sin(t * Math.PI / 2); const p = V(x, y, zf); if (prev) k.beam('blue', prev, p, .3); k.beam('blue', p, V(x, wb, zf), .1); prev = p; }
    }
  }

  // Bascule leaves and side spans: decks, plate girders, railings, lamps.
  const deckSpans = [[wx0, wx1], [-shoreX, towers[0] - halfX], [towers[1] + halfX, shoreX]];
  for (const [a, b] of deckSpans) {
    k.box('iron', a, deckY - .7, -4.6, b, deckY, 4.6);
    k.box('stone', a, deckY, -4.4, b, deckY + .06, 4.4);
    for (const s of [-1, 1]) {
      const z = s * 4.95;
      k.box('blue', a, deckY - 1.1, z - .25, b, deckY + .55, z + .25);
      k.box('white', a, deckY + .55, z - .3, b, deckY + .7, z + .3);
      k.box('white', a, deckY - 1.25, z - .3, b, deckY - 1.1, z + .3);
      for (let x = a + 1; x < b; x += 1.6) k.box('white', x - .05, deckY - 1.05, z + s * .25, x + .05, deckY + .5, z + s * .3); // stiffeners
      k.box('white', a, deckY + 1.75, z - .06, b, deckY + 1.85, z + .06);
      for (let x = a + .4; x < b; x += .8) k.box('white', x - .04, deckY + .7, z - .04, x + .04, deckY + 1.75, z + .04);
      for (let x = a + 4; x < b - 2; x += 8) { k.beam('blue', V(x, deckY + .7, z), V(x, deckY + 4.6, z), .14); k.beam('blue', V(x, deckY + 4.6, z), V(x - s * 0, deckY + 4.6, z - s * .5), .08); const g = new THREE.SphereGeometry(.24, 10, 8); k.geometry('lamp', g, new THREE.Matrix4().makeTranslation(x, deckY + 4.85, z - s * .5)); g.dispose(); }
    }
    for (let x = a + .9; x < b; x += 1.8) k.box('blue', x - .1, deckY - .95, -4.6, x + .1, deckY - .7, 4.6);
  }
  // Seam between the two bascule leaves.
  k.box('iron', -.03, deckY - .72, -4.7, .03, deckY + .08, 4.7);
  // Side-span chains: curved lattice girders from walkway level to the shore.
  for (const sign of [-1, 1]) for (const z of [-5.55, 5.55]) {
    const xs = towers[sign > 0 ? 1 : 0] + sign * halfX, xe = sign * shoreX, n = 18;
    const P = (t, off = 0) => V(xs + (xe - xs) * t, deckY + 2.2 + (wb - 1.5 - deckY - 2.2) * Math.pow(1 - t, 1.7) + off, z);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      k.beam('blue', P(t0), P(t1), .34); k.beam('blue', P(t0, 1.1), P(t1, 1.1), .34);
      k.beam('white', P(t0, -.2), P(t1, -.2), .08);
      k.beam('blue', P(t0), P(t1, 1.1), .1); k.beam('blue', P(t0, 1.1), P(t1), .1); k.beam('blue', P(t0), P(t0, 1.1), .12);
      if (P(t0).y > deckY + 2.4) k.beam('white', P(t0), V(P(t0).x, deckY + .7, z), .1); // hangers
    }
  }
  const g = k.build(M, 'Tower Bridge');
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.dispose = () => { for (const t of [fz, fx, tt]) t.heightMap.dispose(); for (const m of Object.values(M)) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } g.traverse(o => o.geometry?.dispose()); };
  return g;
}
