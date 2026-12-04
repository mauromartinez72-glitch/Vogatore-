// Modelled river boats (replacing the photo-textured cabins):
//  - Seine: bateau-mouche with a long panoramic saloon (glass walls and arched
//    glass roof on white ribs), forward wheelhouse, open bow deck; a smaller
//    vedette with a glazed cabin;
//  - Thames: two-deck river cruiser with an enclosed lower saloon, open upper
//    deck with benches and railings, wheelhouse and mast; a smaller launch.
// Hull origin is the waterline (y = 0), bow toward +z. One mesh per material.
import * as THREE from './vendor/three.module.js';
import { makeSeatedCrowd } from './people3d.js';
import { Kit, metreUV } from './monuments3d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Hull side: livery above, black antifouling at the waterline, a white boot-top
// stripe, streaks of grime and rust under the scuppers.
function hullTexture(livery) {
  return canvasTexture(1024, 128, (x, w, h) => {
    const c = new THREE.Color(livery);
    x.fillStyle = '#' + c.getHexString(); x.fillRect(0, 0, w, h);
    x.fillStyle = '#16181a'; x.fillRect(0, h * .62, w, h * .38);
    x.fillStyle = '#e9e8e2'; x.fillRect(0, h * .55, w, h * .055);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, w, h * .05);
    for (let i = 0; i < 60; i++) {
      const sx = Math.random() * w, sl = h * (.12 + Math.random() * .35), g = x.createLinearGradient(0, h * .06, 0, h * .06 + sl);
      g.addColorStop(0, `rgba(${Math.random() < .3 ? '110,62,32' : '30,30,30'},${.08 + Math.random() * .12})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(sx, h * .06, 1.5 + Math.random() * 3, sl);
    }
    for (let i = 0; i < w; i += 64) { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(i, 0, 1, h * .55); } // plate seams
  });
}
function deckTexture() {
  return canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#8f8a80'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.05)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let j = 0; j < h; j += 16) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, j, w, 1); }
  });
}
function flagTexture(kind) {
  return canvasTexture(96, 64, (x, w, h) => {
    if (kind === 'fr') { ['#1f3f8f', '#f4f4f0', '#d1283a'].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * w / 3, 0, w / 3, h); }); }
    else { // red ensign
      x.fillStyle = '#c4202b'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1d2f6b'; x.fillRect(0, 0, w / 2, h / 2);
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.moveTo(0, 0); x.lineTo(w / 2, h / 2); x.moveTo(w / 2, 0); x.lineTo(0, h / 2); x.stroke();
      x.strokeStyle = '#c4202b'; x.lineWidth = 2; x.stroke();
      x.fillStyle = '#fff'; x.fillRect(w / 4 - 5, 0, 10, h / 2); x.fillRect(0, h / 4 - 5, w / 2, 10);
      x.fillStyle = '#c4202b'; x.fillRect(w / 4 - 3, 0, 6, h / 2); x.fillRect(0, h / 4 - 3, w / 2, 6);
    }
  });
}

// Deck-plan outline: plumb-sided barge hull with a rounded bow and a square, softened stern.
function outline(L, W, bowStart = .78, n = 22) {
  const right = [];
  const hw = t => {
    let k = 1;
    if (t > bowStart) { const u = (t - bowStart) / (1 - bowStart); k = Math.pow(Math.max(0, 1 - Math.pow(u, 2.2)), .62); }
    if (t < .05) { const u = (.05 - t) / .05; k *= Math.sqrt(Math.max(0, 1 - u * u * .55)); }
    return W / 2 * k;
  };
  for (let i = 0; i <= n; i++) { const t = i / n; const tt = t < .5 ? t : t; right.push([hw(tt), -L / 2 + tt * L]); }
  // refine the bow
  const extra = []; for (let i = 1; i <= 10; i++) { const t = bowStart + (1 - bowStart) * i / 10.5; extra.push([hw(t), -L / 2 + t * L]); }
  const pts = [...right.filter(([, z]) => z < -L / 2 + bowStart * L), [hw(bowStart), -L / 2 + bowStart * L], ...extra, [0, L / 2]];
  return pts; // starboard half, stern -> bow tip
}

function buildHull(k, L, W, H, { bowStart = .78, sheerRise = .35 } = {}) {
  const half = outline(L, W, bowStart);
  const ring = [...half, ...half.slice(0, -1).reverse().map(([x, z]) => [-x, z])]; // closed loop (starboard then port)
  const sheer = z => H + sheerRise * Math.pow(Math.max(0, (z / (L / 2) - .4) / .6), 2);
  const draft = -.55;
  let s = 0; const perim = [0];
  for (let i = 1; i < ring.length; i++) { s += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]); perim.push(s); }
  const N = ring.length;
  for (let i = 0; i < N; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % N];
    const u0 = perim[i] / 12, u1 = (i + 1 < N ? perim[i + 1] : s + Math.hypot(x1 - x0, z1 - z0)) / 12;
    const top0 = sheer(z0), top1 = sheer(z1);
    const a = V(x0, top0, z0), b = V(x1, top1, z1), c = V(x1 * .86, draft, z1 * .97), d = V(x0 * .86, draft, z0 * .97);
    const out = V((x0 + x1) / 2, 0, ((z0 + z1) / 2) * (Math.abs(z0) > L * .4 ? 1 : .05));
    // v: 0 at the top (livery), 1 at the bottom (antifouling) - match the texture rows.
    const vTop = 0, vB = 1, vw = (H - draft);
    k.quad('hull', d, c, b, a, [[u0, 1 - vB], [u1, 1 - vB], [u1, 1 - vTop], [u0, 1 - vTop]].map(([u, v]) => [u, v]), out);
    // Rubbing strake and gunwale capping.
    k.beam('rub', V(x0 * 1.012, top0 - .32, z0), V(x1 * 1.012, top1 - .32, z1), .12);
    k.beam('trim', V(x0, top0 + .03, z0), V(x1, top1 + .03, z1), .09);
  }
  // Deck: triangulated outline.
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const dg = new THREE.ShapeGeometry(shape); dg.rotateX(-Math.PI / 2);
  const p = dg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, sheer(p.getZ(i)) - .02);
  const uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
  dg.computeVertexNormals();
  k.geometry('deck', dg, new THREE.Matrix4()); dg.dispose();
  return { sheer, halfWidth: z => { let best = 0; for (const [x, zz] of half) if (Math.abs(zz - z) < L / 18) best = Math.max(best, x); return best; } };
}

function railing(k, pts, h, { posts = 1.2, key = 'chrome', rails = 2 } = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
    for (let r = 1; r <= rails; r++) k.beam(key, a.clone().add(V(0, h * r / rails, 0)), b.clone().add(V(0, h * r / rails, 0)), r === rails ? .05 : .03);
    const n = Math.max(1, Math.round(len / posts));
    for (let j = 0; j < n; j++) { const p = a.clone().lerp(b, j / n); k.beam(key, p, p.clone().add(V(0, h, 0)), .035); }
  }
  const last = pts.at(-1); k.beam(key, last, last.clone().add(V(0, h, 0)), .035);
}
function lifebuoy(k, x, y, z, ry) {
  const g = new THREE.TorusGeometry(.3, .07, 6, 16);
  for (let q = 0; q < 4; q++) {
    const part = new THREE.TorusGeometry(.3, .075, 6, 4, Math.PI / 2);
    const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationZ(q * Math.PI / 2));
    k.geometry(q % 2 ? 'white' : 'buoy', part, m); part.dispose();
  }
  g.dispose();
}
function fenders(k, L, sheer, halfWidth) {
  for (const s of [-1, 1]) for (let z = -L * .38; z < L * .3; z += L / 7) {
    const g = new THREE.CylinderGeometry(.09, .09, .4, 10); const x = s * (halfWidth(z) + .14);
    k.geometry('rubber', g, new THREE.Matrix4().makeTranslation(x, sheer(z) - .55, z)); g.dispose();
  }
}
function seatRows(k, z0, z1, xHalf, y, key, pitch = .95) {
  for (let z = z0; z < z1; z += pitch) for (const s of [-1, 1]) {
    const xa = s > 0 ? .5 : -xHalf, xb = s > 0 ? xHalf : -.5;
    k.box(key, xa, y, z, xb, y + .45, z + .5); k.box(key, xa, y + .45, z + .4, xb, y + 1.05, z + .52);
    // Seat places for the passengers (they sit with their back to the backrest, facing -z).
    (k.seats ??= []); for (let x = xa + .32; x < xb - .2; x += .56) k.seats.push({ x, y: y + .45, z: z + .2, facing: -1 });
  }
}
function flag(k, x, y, z, key) {
  k.beam('chrome', V(x, y, z), V(x, y + 1.6, z), .05);
  k.quad(key, V(x, y + 1.0, z), V(x, y + 1.0, z - .9), V(x, y + 1.58, z - .9), V(x, y + 1.58, z), [[0, 0], [1, 0], [1, 1], [0, 1]], V(1, 0, 0));
}

function materials(livery, flagKind) {
  const hullMap = hullTexture(livery), deckMap = deckTexture(), flagMap = flagTexture(flagKind);
  const M = {
    hull: new THREE.MeshPhysicalMaterial({ map: hullMap, roughness: .38, metalness: .05, clearcoat: .55, clearcoatRoughness: .25 }),
    rub: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: .7 }),
    trim: new THREE.MeshPhysicalMaterial({ color: 0xe8e7e1, roughness: .35, clearcoat: .4 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xe4e3dc, roughness: .42, clearcoat: .35, clearcoatRoughness: .3 }),
    deck: new THREE.MeshStandardMaterial({ map: deckMap, roughness: .85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x23323a, roughness: .04, metalness: .1, transparent: true, opacity: .55, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
    tint: new THREE.MeshPhysicalMaterial({ color: 0x1a2328, roughness: .06, metalness: .3, envMapIntensity: 1.5, clearcoat: 1 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: .22, metalness: 1 }),
    seat: new THREE.MeshStandardMaterial({ color: flagKind === 'fr' ? 0x7a2230 : 0x253a6b, roughness: .8 }),
    interior: new THREE.MeshStandardMaterial({ color: 0xb9ac94, roughness: .9, side: THREE.DoubleSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .9 }),
    buoy: new THREE.MeshStandardMaterial({ color: 0xd4462a, roughness: .6 }),
    flag: new THREE.MeshStandardMaterial({ map: flagMap, roughness: .9, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2e31, roughness: .6, metalness: .3 }),
  };
  M.dispose = () => { hullMap.dispose(); deckMap.dispose(); flagMap.dispose(); for (const [n, m] of Object.entries(M)) if (n !== 'dispose') m.dispose(); };
  return M;
}
function finish(k, M, name) {
  const g = k.build(M, name);
  const crowd = k.seats && makeSeatedCrowd(k.seats, { seed: name.length * 7 + k.seats.length, fill: .62 });
  if (crowd) g.add(crowd);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material === M.glass) { o.renderOrder = 3; o.castShadow = false; } } });
  return g;
}

// ------------------------------------------------------------- Seine boats
export function makeBateauMouche({ name = 'Bateau-mouche', livery = 0x24323f, L = 24, W = 4.6, flagKind = 'fr' } = {}) {
  const M = materials(livery, flagKind), k = new Kit();
  const H = 1.05, { sheer, halfWidth } = buildHull(k, L, W, H, { bowStart: .8, sheerRise: .25 });
  const z0 = -L * .44, z1 = L * .26, sw = W * .45, base = H, wall = .55, glassTop = base + wall + 1.45, roofRise = .5;
  // Saloon: white bulwark band, glazing, arched glass roof on white ribs.
  k.box('white', -sw, base, z0, sw, base + wall, z1, metreUV(1, 1));
  for (const s of [-1, 1]) {
    k.quad('glass', V(s * sw, base + wall, z0), V(s * sw, base + wall, z1), V(s * sw * .96, glassTop, z1), V(s * sw * .96, glassTop, z0), undefined, V(s, 0, 0));
    for (let z = z0; z <= z1 + .01; z += 1.4) k.beam('white', V(s * sw, base + wall, z), V(s * sw * .96, glassTop, z), .09);
    k.beam('white', V(s * sw * .98, glassTop - .02, z0), V(s * sw * .98, glassTop - .02, z1), .12);
  }
  const arch = 10, archPt = (i, z) => { const a = Math.PI * i / arch; return V(-Math.cos(a) * sw * .96, glassTop + Math.sin(a) * roofRise, z); };
  for (let i = 0; i < arch; i++) k.quad('glass', archPt(i, z0), archPt(i + 1, z0), archPt(i + 1, z1), archPt(i, z1), undefined, V(-Math.cos(Math.PI * (i + .5) / arch), 1, 0));
  for (let z = z0; z <= z1 + .01; z += 1.4) for (let i = 0; i < arch; i++) k.beam('white', archPt(i, z), archPt(i + 1, z), .08);
  k.beam('white', archPt(arch / 2, z0), archPt(arch / 2, z1), .14);
  // Saloon ends: glazed bulkheads.
  for (const z of [z0, z1]) {
    const pts = [V(-sw, base + wall, z), V(sw, base + wall, z), V(sw * .96, glassTop, z), V(-sw * .96, glassTop, z)];
    k.quad('glass', ...pts, undefined, V(0, 0, Math.sign(z)));
    for (let i = 0; i < arch; i++) k.quad('glass', V(0, glassTop, z), archPt(i, z), archPt(i + 1, z), V(0, glassTop, z), undefined, V(0, 0, Math.sign(z)));
    k.quad('white', V(-sw, base, z), V(sw, base, z), V(sw, base + wall, z), V(-sw, base + wall, z), undefined, V(0, 0, Math.sign(z)));
  }
  // Interior: floor, seat rows, tables, warm panelling seen through the glass.
  k.box('interior', -sw + .05, base - .02, z0 + .05, sw - .05, base + .03, z1 - .05);
  seatRows(k, z0 + .6, z1 - .8, sw - .15, base + .03, 'seat', 1.25);
  // Wheelhouse forward of the saloon, raised.
  const wz0 = z1 + .3, wz1 = z1 + 2.4, ww = W * .26;
  k.box('white', -ww, base, wz0, ww, base + 1.1, wz1, metreUV(1, 1));
  k.box('tint', -ww * .98, base + 1.1, wz0 + .05, ww * .98, base + 2.15, wz1 - .1);
  k.box('white', -ww - .1, base + 2.15, wz0 - .1, ww + .1, base + 2.35, wz1 + .15);
  for (const s of [-1, 1]) for (const z of [wz0 + .05, wz1 - .1]) k.box('white', s * ww - .06, base + 1.1, z - .05, s * ww + .06, base + 2.15, z + .05);
  k.beam('chrome', V(0, base + 2.35, wz0 + .6), V(0, base + 3.4, wz0 + .6), .06);
  k.box('dark', -.45, base + 3.0, wz0 + .5, .45, base + 3.08, wz0 + .7); // radar bar
  // Open bow deck with railing, lifebuoys, fenders, stern flag.
  const rail = []; for (let z = wz1 + .2; z <= L / 2 - .3; z += .9) rail.push(V(halfWidth(z) - .15, sheer(z), z));
  railing(k, rail, .95); railing(k, rail.map(p => V(-p.x, p.y, p.z)), .95);
  const sternRail = []; for (let i = 0; i <= 8; i++) { const x = -W / 2 + .2 + (W - .4) * i / 8; sternRail.push(V(x, sheer(-L / 2 + .3), -L / 2 + .35)); }
  railing(k, sternRail, .95);
  lifebuoy(k, sw + .02, base + .3, z0 + 2, Math.PI / 2); lifebuoy(k, -sw - .02, base + .3, z1 - 2, Math.PI / 2);
  flag(k, 0, sheer(-L / 2) + .1, -L / 2 + .4, 'flag');
  const g = finish(k, M, name); g.userData.dispose = M.dispose; return g;
}

export function makeVedette({ name = 'Vedette', livery = 0x2f4a50, L = 14, W = 3.3, flagKind = 'fr' } = {}) {
  const M = materials(livery, flagKind), k = new Kit();
  const H = .95, { sheer, halfWidth } = buildHull(k, L, W, H, { bowStart: .72, sheerRise: .3 });
  const z0 = -L * .34, z1 = L * .22, sw = W * .4, base = H, top = base + 2.0;
  k.box('white', -sw, base, z0, sw, base + .5, z1);
  for (const s of [-1, 1]) { k.quad('glass', V(s * sw, base + .5, z0), V(s * sw, base + .5, z1), V(s * sw * .9, top, z1 - .5), V(s * sw * .9, top, z0 + .2), undefined, V(s, 0, 0)); for (let z = z0; z <= z1; z += 1.2) k.beam('white', V(s * sw, base + .5, z), V(s * sw * .9, top, z + (z - z0) / (z1 - z0) * -.5 + .2 * (1 - (z - z0) / (z1 - z0))), .07); }
  k.quad('glass', V(-sw, base + .5, z1), V(sw, base + .5, z1), V(sw * .9, top, z1 - .5), V(-sw * .9, top, z1 - .5), undefined, V(0, .6, 1));
  k.quad('white', V(-sw, base + .5, z0), V(sw, base + .5, z0), V(sw * .9, top, z0 + .2), V(-sw * .9, top, z0 + .2), undefined, V(0, 0, -1));
  k.box('white', -sw * 1.02, top, z0 + .1, sw * 1.02, top + .14, z1 - .4);
  k.box('interior', -sw + .05, base - .02, z0 + .05, sw - .05, base + .03, z1 - .05);
  seatRows(k, z0 + .5, z1 - .8, sw - .1, base + .03, 'seat', 1.1);
  const rail = []; for (let z = z1 + .2; z <= L / 2 - .3; z += .8) rail.push(V(halfWidth(z) - .12, sheer(z), z));
  railing(k, rail, .8); railing(k, rail.map(p => V(-p.x, p.y, p.z)), .8);
  fenders(k, L, sheer, halfWidth); lifebuoy(k, 0, base + .3, z0 - .02, 0);
  flag(k, 0, sheer(-L / 2) + .1, -L / 2 + .4, 'flag');
  const g = finish(k, M, name); g.userData.dispose = M.dispose; return g;
}

// ------------------------------------------------------------- Thames boats
export function makeThamesCruiser({ name = 'Battello del Tamigi', livery = 0x7c2a2a, L = 22, W = 5, flagKind = 'uk' } = {}) {
  const M = materials(livery, flagKind), k = new Kit();
  const H = 1.1, { sheer, halfWidth } = buildHull(k, L, W, H, { bowStart: .76, sheerRise: .3 });
  const z0 = -L * .42, z1 = L * .3, sw = W * .47, base = H, deck2 = base + 2.25;
  // Lower saloon: white walls with a continuous band of tinted windows.
  k.box('white', -sw, base, z0, sw, base + .7, z1);
  k.box('white', -sw, deck2 - .35, z0, sw, deck2, z1);
  for (const s of [-1, 1]) {
    k.quad('glass', V(s * sw, base + .7, z0), V(s * sw, base + .7, z1), V(s * sw, deck2 - .35, z1), V(s * sw, deck2 - .35, z0), undefined, V(s, 0, 0));
    for (let z = z0; z <= z1 + .01; z += 1.25) k.box('white', s * sw - .05, base + .7, z - .08, s * sw + .05, deck2 - .35, z + .08);
  }
  for (const z of [z0, z1]) { k.quad('white', V(-sw, base, z), V(sw, base, z), V(sw, deck2, z), V(-sw, deck2, z), undefined, V(0, 0, Math.sign(z))); k.quad('glass', V(-sw * .7, base + .9, z + Math.sign(z) * .01), V(sw * .7, base + .9, z + Math.sign(z) * .01), V(sw * .7, deck2 - .5, z + Math.sign(z) * .01), V(-sw * .7, deck2 - .5, z + Math.sign(z) * .01), undefined, V(0, 0, Math.sign(z))); }
  k.box('interior', -sw + .05, base - .02, z0 + .05, sw - .05, base + .03, z1 - .05);
  seatRows(k, z0 + .6, z1 - .8, sw - .15, base + .03, 'seat', 1.25);
  // Upper deck: benches, railing all round, wheelhouse forward, canopy aft.
  k.box('deck', -sw, deck2, z0, sw, deck2 + .02, z1);
  seatRows(k, z0 + 3.2, z1 - 3.6, sw - .2, deck2 + .02, 'seat', 1.35);
  const up = [V(-sw, deck2, z0), V(-sw, deck2, z1), V(sw, deck2, z1), V(sw, deck2, z0), V(-sw, deck2, z0)];
  railing(k, up, 1.0, { posts: 1.25, key: 'white', rails: 3 });
  const wz0 = z1 - 3, wz1 = z1 - .3, ww = sw * .62;
  k.box('white', -ww, deck2, wz0, ww, deck2 + .9, wz1);
  k.box('tint', -ww * .98, deck2 + .9, wz0 + .05, ww * .98, deck2 + 1.85, wz1 - .05);
  k.box('white', -ww - .12, deck2 + 1.85, wz0 - .15, ww + .12, deck2 + 2.05, wz1 + .2);
  for (const s of [-1, 1]) for (const z of [wz0 + .05, wz1 - .05]) k.box('white', s * ww - .06, deck2 + .9, z - .05, s * ww + .06, deck2 + 1.85, z + .05);
  k.beam('white', V(0, deck2 + 2.05, wz0 + .8), V(0, deck2 + 3.6, wz0 + .8), .1);
  k.box('dark', -.6, deck2 + 3.1, wz0 + .7, .6, deck2 + 3.18, wz0 + .9);
  k.geometry('buoy', new THREE.SphereGeometry(.08, 6, 4), new THREE.Matrix4().makeTranslation(0, deck2 + 3.65, wz0 + .8));
  // Canopy over the after part of the top deck.
  const cz0 = z0 + .2, cz1 = z0 + 3, ch = deck2 + 2.2;
  k.box('white', -sw - .05, ch, cz0, sw + .05, ch + .08, cz1);
  for (const s of [-1, 1]) for (const z of [cz0 + .1, cz1 - .1]) k.beam('chrome', V(s * sw * .96, deck2, z), V(s * sw * .96, ch, z), .07);
  // Stairs between decks (aft), bow rail, fenders, lifebuoys, ensign.
  for (let i = 0; i < 9; i++) k.box('white', sw - 1, base + i * .25, z0 - .4 - i * .22, sw - .2, base + i * .25 + .05, z0 - .18 - i * .22);
  const rail = []; for (let z = z1 + .2; z <= L / 2 - .3; z += .9) rail.push(V(halfWidth(z) - .15, sheer(z), z));
  railing(k, rail, 1.0); railing(k, rail.map(p => V(-p.x, p.y, p.z)), 1.0);
  for (const s of [-1, 1]) lifebuoy(k, s * (sw + .02), deck2 - .9, z0 + 3, Math.PI / 2);
  flag(k, 0, sheer(-L / 2) + .1, -L / 2 + .4, 'flag');
  const g = finish(k, M, name); g.userData.dispose = M.dispose; return g;
}
