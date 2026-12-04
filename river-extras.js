// Bridges along the river route and the START / FINISH gates.
// Local frame: the bridge spans the river along x (quays at x = ±46), centred on x = 0,
// the roadway runs along x and the bridge is `width` deep along z; water at y = 0.
// Piers stand at |x| >= 23 so the rowing line (x = 0) and the boat lanes (|x| <= 21) stay free.
import * as THREE from './vendor/three.module.js';
import { Kit, metreUV, V, canvas, tex, grain } from './monuments3d.js';
import { ashlar, metalRoof, std, finishLandmark, PARIS_STONE, PORTLAND } from './riverside-monuments.js';

const QUAY = 46, BANK = 64;

// Segmental arch soffit between x0 and x1 rising from y0 to the crown yc.
function archCurve(x0, x1, y0, yc, n = 16) {
  const s = (x1 - x0) / 2, r = yc - y0, R = (s * s + r * r) / (2 * r), cx = (x0 + x1) / 2, cy = yc - R;
  return Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return V(x, cy + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)), 0); });
}
// Masonry (or concrete) arch bridge: vault, spandrels, piers with cutwaters, deck, parapets, lamps.
function archBridge(k, { spans, width, deck, crown, spring = .6, key = 'stone', parapet = 'stone', cutwater = true, lamps = 'iron' }) {
  const hw = width / 2, su = metreUV(4, 4);
  for (const [x0, x1] of spans) {
    const pts = archCurve(x0, x1, spring, crown);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      // Soffit (seen from the boat) and the two spandrel faces up to the deck.
      k.quad(key, V(a.x, a.y, hw), V(b.x, b.y, hw), V(b.x, b.y, -hw), V(a.x, a.y, -hw), [[a.x / 4, hw / 4], [b.x / 4, hw / 4], [b.x / 4, -hw / 4], [a.x / 4, -hw / 4]], V(0, -1, 0));
      for (const s of [-1, 1]) k.quad(key, V(a.x, a.y, s * hw), V(b.x, b.y, s * hw), V(b.x, deck, s * hw), V(a.x, deck, s * hw), [[a.x / 4, a.y / 4], [b.x / 4, b.y / 4], [b.x / 4, deck / 4], [a.x / 4, deck / 4]], V(0, 0, s));
    }
    // Voussoir band around the arch face.
    for (let i = 0; i < pts.length - 1; i++) for (const s of [-1, 1]) k.beam(parapet, V(pts[i].x, pts[i].y + .3, s * (hw + .15)), V(pts[i + 1].x, pts[i + 1].y + .3, s * (hw + .15)), .7);
  }
  // Piers between consecutive spans, with pointed cutwaters up- and downstream.
  for (let i = 0; i < spans.length - 1; i++) {
    const x0 = spans[i][1], x1 = spans[i + 1][0], m = (x0 + x1) / 2, w = (x1 - x0) / 2;
    k.box(key, x0, -2, -hw, x1, deck, hw, su, 'ny');
    if (cutwater) for (const s of [-1, 1]) {
      const tip = V(m, 0, s * (hw + w * 1.6));
      for (const [y0, y1] of [[-2, spring + 2.4]]) {
        const A = V(x0, y0, s * hw), B = V(x1, y0, s * hw), C = V(m, y0, tip.z);
        k.quad(key, A, C, C.clone().setY(y1), A.clone().setY(y1), undefined, V(-1, 0, s));
        k.quad(key, C, B, B.clone().setY(y1), C.clone().setY(y1), undefined, V(1, 0, s));
        k.quad(key, A.clone().setY(y1), C.clone().setY(y1), C.clone().setY(y1), B.clone().setY(y1), undefined, V(0, 1, 0));
      }
    }
  }
  // Abutments into the banks, deck slab, cornice and parapets.
  for (const s of [-1, 1]) k.box(key, Math.min(s * (QUAY - 1.5), s * BANK), -2, -hw, Math.max(s * (QUAY - 1.5), s * BANK), deck, hw, su, 'ny');
  k.box(parapet, -BANK, deck, -hw - .4, BANK, deck + .45, hw + .4, su);
  for (const s of [-1, 1]) k.box(parapet, -BANK, deck + .45, s * hw - .25 - (s > 0 ? 0 : -.5) * 0, BANK, deck + 1.5, s * hw + .25, su);
  if (lamps) for (let x = -40; x <= 40; x += 20) for (const s of [-1, 1]) {
    k.beam(lamps, V(x, deck + 1.5, s * hw), V(x, deck + 6, s * hw), .18);
    k.geometry('globe', new THREE.SphereGeometry(.35, 10, 8), new THREE.Matrix4().makeTranslation(x, deck + 6.3, s * hw));
  }
}
const lampMaterials = () => ({ iron: std({ color: 0x2c3134, roughness: .5, metalness: .6 }), globe: std({ color: 0xf6eedc, emissive: 0xfff1d0, emissiveIntensity: .6, roughness: .3 }) });

// Pont de Sully: three masonry-faced spans across the arm of the Seine.
export function makePontDeSully(hz) {
  const M = { stone: std({ ...ashlar(PARIS_STONE, 301) }), ...lampMaterials() };
  const k = new Kit();
  archBridge(k, { spans: [[-QUAY, -26], [-22, 22], [26, QUAY]], width: 20, deck: 7.6, crown: 6.6 });
  return finishLandmark(k, M, 'Pont de Sully', hz.hazeColor, hz.hazeDistance);
}
// Pont de Bercy: stone arches carrying the road and, on top, the arcade of Métro line 6.
export function makePontDeBercy(hz) {
  const M = { stone: std({ ...ashlar(PARIS_STONE, 311) }), ...lampMaterials(), rail: std({ color: 0x3a3f42, roughness: .6, metalness: .5 }) };
  const k = new Kit();
  archBridge(k, { spans: [[-QUAY, -26], [-22, 22], [26, QUAY]], width: 30, deck: 7.8, crown: 6.8, lamps: null });
  // Viaduct: a row of small arches on the upstream half of the deck.
  const y0 = 9.3, y1 = 15.5, z0 = 4, z1 = 14;
  for (let x = -BANK; x < BANK - 1; x += 8) {
    k.box('stone', x, y0, z0, x + 1.6, y1 - 1.2, z1, metreUV(4, 4), 'ny');
    const pts = archCurve(x + 1.6, x + 8, y1 - 2.6, y1 - 1, 6);
    for (let i = 0; i < pts.length - 1; i++) for (const z of [z0, z1]) k.quad('stone', V(pts[i].x, pts[i].y, z), V(pts[i + 1].x, pts[i + 1].y, z), V(pts[i + 1].x, y1, z), V(pts[i].x, y1, z), undefined, V(0, 0, z === z0 ? -1 : 1));
  }
  k.box('stone', -BANK, y1, z0 - .3, BANK, y1 + .8, z1 + .3, metreUV(4, 4));
  k.box('rail', -BANK, y1 + .8, z0 + 1, BANK, y1 + 1.2, z1 - 1);
  return finishLandmark(k, M, 'Pont de Bercy', hz.hazeColor, hz.hazeDistance);
}
// Passerelle Simone de Beauvoir: an arch and a suspended curve crossing each other (one span, no piers).
export function makePasserelle(hz) {
  const M = { steel: std({ color: 0x9aa1a4, roughness: .4, metalness: .7 }), timber: std({ color: 0x9a7650, roughness: .85 }) };
  const k = new Kit(), n = 24, L = QUAY + 2;
  const arch = (x) => 3.4 + 8.4 * Math.cos(Math.PI * x / (2 * L)), hang = (x) => 7.6 - 2.6 * Math.cos(Math.PI * x / (2 * L));
  for (const f of [arch, hang]) for (let i = 0; i < n; i++) {
    const xa = -L + 2 * L * i / n, xb = -L + 2 * L * (i + 1) / n;
    for (const z of [-3, 3]) k.beam('steel', V(xa, f(xa), z), V(xb, f(xb), z), .45);
    k.quad('timber', V(xa, f(xa) + .25, -2.8), V(xb, f(xb) + .25, -2.8), V(xb, f(xb) + .25, 2.8), V(xa, f(xa) + .25, 2.8), undefined, V(0, 1, 0));
    k.quad('timber', V(xa, f(xa) + .2, 2.8), V(xb, f(xb) + .2, 2.8), V(xb, f(xb) + .2, -2.8), V(xa, f(xa) + .2, -2.8), undefined, V(0, -1, 0));
    for (const z of [-3, 3]) k.beam('steel', V(xa, f(xa) + 1.1, z), V(xb, f(xb) + 1.1, z), .06);
  }
  for (let i = 0; i <= n; i += 2) { const x = -L + 2 * L * i / n; for (const z of [-3, 3]) k.beam('steel', V(x, arch(x), z), V(x, hang(x), z), .18); }
  return finishLandmark(k, M, 'Passerelle Simone de Beauvoir', hz.hazeColor, hz.hazeDistance);
}
// Southwark Bridge: three steel arches (green with yellow) on stone piers.
export function makeSouthwarkBridge(hz) {
  const M = { stone: std({ ...ashlar(PORTLAND, 321) }), green: std({ color: 0x4e7a5a, roughness: .55, metalness: .4 }), yellow: std({ color: 0xd8b84a, roughness: .5, metalness: .4 }),
    deck: std({ color: 0x5a5e60, roughness: .8 }), ...lampMaterials() };
  const k = new Kit(), hw = 8, deck = 7.8;
  for (const x of [-24, 24]) {
    k.box('stone', x - 2.2, -2, -hw - 1, x + 2.2, deck - 1.2, hw + 1, metreUV(4, 4), 'ny');
    for (const s of [-1, 1]) { const A = V(x - 2.2, -2, s * (hw + 1)), B = V(x + 2.2, -2, s * (hw + 1)), C = V(x, -2, s * (hw + 4)); k.quad('stone', A, C, C.clone().setY(3), A.clone().setY(3), undefined, V(-1, 0, s)); k.quad('stone', C, B, B.clone().setY(3), C.clone().setY(3), undefined, V(1, 0, s)); }
  }
  for (const [x0, x1] of [[-QUAY, -26.2], [-21.8, 21.8], [26.2, QUAY]]) {
    const pts = archCurve(x0, x1, 2, deck - 1.4, 16);
    for (const z of [-hw + .5, -hw / 3, hw / 3, hw - .5]) {
      for (let i = 0; i < pts.length - 1; i++) k.beam('green', V(pts[i].x, pts[i].y, z), V(pts[i + 1].x, pts[i + 1].y, z), .7);
      for (let i = 1; i < pts.length - 1; i += 2) k.beam(Math.abs(z) > hw / 2 ? 'yellow' : 'green', V(pts[i].x, pts[i].y, z), V(pts[i].x, deck - .6, z), .2);
    }
  }
  for (const s of [-1, 1]) k.box('stone', Math.min(s * (QUAY - 1.5), s * BANK), -2, -hw - 1, Math.max(s * (QUAY - 1.5), s * BANK), deck, hw + 1, metreUV(4, 4), 'ny');
  k.box('deck', -BANK, deck - .7, -hw, BANK, deck, hw);
  for (const s of [-1, 1]) { k.box('green', -BANK, deck - 1.4, s * hw - .3, BANK, deck - .2, s * hw + .3); k.box('yellow', -BANK, deck, s * hw - .1, BANK, deck + 1.1, s * hw + .1); }
  for (let x = -40; x <= 40; x += 20) for (const s of [-1, 1]) { k.beam('iron', V(x, deck, s * hw), V(x, deck + 5.5, s * hw), .16); k.geometry('globe', new THREE.SphereGeometry(.32, 10, 8), new THREE.Matrix4().makeTranslation(x, deck + 5.8, s * hw)); }
  return finishLandmark(k, M, 'Southwark Bridge', hz.hazeColor, hz.hazeDistance);
}
// London Bridge (1973): three shallow prestressed concrete spans.
export function makeLondonBridge(hz) {
  const M = { stone: std({ ...ashlar([196, 194, 188], 331, 1) }), steel: std({ color: 0x6d7478, roughness: .5, metalness: .5 }) };
  const k = new Kit();
  archBridge(k, { spans: [[-QUAY, -26], [-22, 22], [26, QUAY]], width: 32, deck: 8, crown: 6.4, spring: 3.2, cutwater: false, lamps: null, parapet: 'stone' });
  return finishLandmark(k, M, 'London Bridge', hz.hazeColor, hz.hazeDistance);
}

// START / FINISH: banner on a truss between two pylons on the quays, buoy line on the water.
function bannerTexture(label, color) {
  const [c, x] = canvas(1024, 128);
  x.fillStyle = color; x.fillRect(0, 0, 1024, 128);
  if (label === 'FINISH') for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); x.fillRect(i * 16, 96 + j * 16, 16, 16); }
  else { x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, 10, 1024, 6); x.fillRect(0, 112, 1024, 6); }
  x.font = 'bold 76px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(label, 512, 66);
  return tex(c, { srgb: true, repeat: false });
}
export function makeGate(label, hz) {
  const color = label === 'FINISH' ? '#c8261e' : '#1458b0';
  const banner = bannerTexture(label, color);
  const M = { steel: std({ color: 0xe8eaeb, roughness: .35, metalness: .6 }), banner: std({ map: banner, roughness: .7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: banner, emissiveIntensity: .25 }),
    red: std({ color: label === 'FINISH' ? 0xd0241c : 0x1458b0, roughness: .5 }), white: std({ color: 0xf4f4f0, roughness: .5 }) };
  const k = new Kit(), X = 45.5, y0 = 3.8, y1 = 14.5;
  for (const s of [-1, 1]) { k.beam('steel', V(s * X, y0, -.6), V(s * X, y1 + .6, -.6), .5); k.beam('steel', V(s * X, y0, .6), V(s * X, y1 + .6, .6), .5); }
  for (const y of [y1 - 1.6, y1]) for (const z of [-.6, .6]) k.beam('steel', V(-X, y, z), V(X, y, z), .28);
  for (let x = -X; x < X - 1; x += 3) k.beam('steel', V(x, y1 - 1.6, 0), V(x + 3, y1, 0), .12);
  // Banner readable from both directions (two faces with their own UVs).
  const by = y1 - 4.3, bh = 2.6, bw = 34;
  k.quad('banner', V(-bw / 2, by - bh / 2, -.05), V(bw / 2, by - bh / 2, -.05), V(bw / 2, by + bh / 2, -.05), V(-bw / 2, by + bh / 2, -.05), [[1, 0], [0, 0], [0, 1], [1, 1]], V(0, 0, -1));
  k.quad('banner', V(bw / 2, by - bh / 2, .05), V(-bw / 2, by - bh / 2, .05), V(-bw / 2, by + bh / 2, .05), V(bw / 2, by + bh / 2, .05), [[1, 0], [0, 0], [0, 1], [1, 1]], V(0, 0, 1));
  for (const s of [-1, 1]) k.beam('steel', V(s * bw / 2, by + bh / 2, 0), V(s * bw / 2, y1 - 1.6, 0), .08);
  // Buoy line across the course, open in the middle for the boat.
  for (let x = 5; x < 44; x += 2.6) for (const s of [-1, 1]) k.geometry((Math.round(x / 2.6) % 2) ? 'red' : 'white', new THREE.SphereGeometry(.32, 10, 8), new THREE.Matrix4().makeTranslation(s * x, .12, 0));
  return finishLandmark(k, M, label === 'FINISH' ? 'Arrivo' : 'Partenza', hz.hazeColor, hz.hazeDistance);
}
