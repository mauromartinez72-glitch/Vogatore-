// People and small birds that populate the quays and the boats.
// Walkers: instanced low-poly figures (one draw call per body part, colours per
// instance), legs and arms swing with the gait. Seated passengers: merged static
// geometry with vertex colours. Pigeons and gulls: instanced, pecking / bobbing.
import * as THREE from './vendor/three.module.js';

const SHIRTS = [0x1f2a44, 0xe8e6e0, 0x9b2c2c, 0xc9b48f, 0x222222, 0x3d6b4f, 0x5c7fa8, 0x7a4e7e, 0xd77a3a, 0x8a8f94, 0xf0d24a, 0x2e5f8a];
const PANTS = [0x23304a, 0x1b1b1d, 0xbcae8f, 0x5a5e63, 0x2d3d5e, 0x4a3b2e];
const SKIN = [0xf1c8a4, 0xe0ac86, 0xc68d64, 0x9a6a46, 0x6e4a32, 0xf4d3b8];
const HAIR = [0x2a1d14, 0x0f0d0c, 0x8a6a3a, 0xc9a46a, 0x9a9a98, 0x5a3a22];
const rnd = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

function boxGeo(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
// Body parts in the person's frame: feet at y = 0, facing +z.
const PARTS = {
  torso: () => boxGeo(.38, .56, .22, 0, 1.2, 0),
  head: () => { const g = new THREE.SphereGeometry(.115, 10, 8); g.scale(1, 1.15, 1.05); g.translate(0, 1.66, 0); return g; },
  hair: () => { const g = new THREE.SphereGeometry(.122, 10, 6, 0, Math.PI * 2, 0, Math.PI * .55); g.translate(0, 1.685, -.012); return g; },
  leg: () => boxGeo(.15, .88, .17, 0, -.44, 0), // pivot at the hip
  arm: () => boxGeo(.095, .6, .1, 0, -.29, 0), // pivot at the shoulder
};

// Walkers along both quays of the river route, in the route group's frame (camera near z = 0).
export function makeWalkers({ count = 90, xIn = 47.4, xOut = 50.2, quayLevel = 3.78, range = 1000, behind = 150, seed = 7 } = {}) {
  const group = new THREE.Group(); group.name = 'Passanti sulle banchine';
  const r = rnd(seed);
  const material = new THREE.MeshStandardMaterial({ roughness: .8 });
  const parts = {};
  for (const [name, n] of [['torso', 1], ['head', 1], ['hair', 1], ['legL', 1], ['legR', 1], ['armL', 1], ['armR', 1]]) {
    const geo = PARTS[name.startsWith('leg') ? 'leg' : name.startsWith('arm') ? 'arm' : name]();
    const mesh = new THREE.InstancedMesh(geo, material, count * n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = true;
    group.add(mesh); parts[name] = mesh;
  }
  const people = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1, standing = r() < .22;
    const p = {
      side, standing, z0: r() * range, dir: r() < .5 ? 1 : -1, speed: .9 + r() * .7, lane: standing ? xIn - .25 : xIn + r() * (xOut - xIn),
      height: .9 + r() * .2, phase: r() * 10, look: (r() - .5) * .8,
      shirt: new THREE.Color(pick(r, SHIRTS)), pants: new THREE.Color(pick(r, PANTS)), skin: new THREE.Color(pick(r, SKIN)), hair: new THREE.Color(pick(r, HAIR)),
    };
    // Children walk next to an adult now and then.
    if (!standing && r() < .12) p.height = .6;
    return p;
  });
  people.forEach((p, i) => {
    parts.torso.setColorAt(i, p.shirt); parts.armL.setColorAt(i, p.shirt); parts.armR.setColorAt(i, p.shirt);
    parts.legL.setColorAt(i, p.pants); parts.legR.setColorAt(i, p.pants); parts.head.setColorAt(i, p.skin); parts.hair.setColorAt(i, p.hair);
  });
  for (const m of Object.values(parts)) m.instanceColor.needsUpdate = true;
  const base = new THREE.Matrix4(), m = new THREE.Matrix4(), rot = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), pos = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const wrap = (v, p) => ((v % p) + p) % p;
  // blocked(sideSign, zRelative) -> true where a monument or a bridge abutment occupies the quay walk.
  function update(distance, time, blocked = () => false) {
    people.forEach((p, i) => {
      const travel = p.standing ? 0 : p.dir * p.speed * time;
      const z = wrap(p.z0 + travel - distance + behind, range) - behind;
      if (blocked(p.side, z)) { for (const part of Object.values(parts)) part.setMatrixAt(i, zero); return; }
      const heading = p.standing ? (p.side > 0 ? -Math.PI / 2 : Math.PI / 2) + p.look : (p.dir > 0 ? 0 : Math.PI);
      q.setFromAxisAngle(up, heading); s.setScalar(p.height); pos.set(p.side * p.lane, quayLevel, z);
      base.compose(pos, q, s);
      const gait = p.standing ? 0 : Math.sin(time * p.speed * 5.2 + p.phase), bob = p.standing ? 0 : Math.abs(gait) * .03;
      m.copy(base).multiply(rot.makeTranslation(0, bob, 0));
      parts.torso.setMatrixAt(i, m); parts.head.setMatrixAt(i, m); parts.hair.setMatrixAt(i, m);
      for (const [name, x, y, a] of [['legL', -.09, .9, .5 * gait], ['legR', .09, .9, -.5 * gait], ['armL', -.25, 1.45, -.4 * gait], ['armR', .25, 1.45, .4 * gait]]) {
        m.copy(base).multiply(rot.makeTranslation(x, y + bob, 0)).multiply(rot.makeRotationX(a + (p.standing && name.startsWith('arm') ? -.3 : 0)));
        parts[name].setMatrixAt(i, m);
      }
    });
    for (const part of Object.values(parts)) part.instanceMatrix.needsUpdate = true;
  }
  return { group, update, dispose() { for (const part of Object.values(parts)) part.geometry.dispose(); material.dispose(); } };
}

// Seated passengers merged into one mesh (vertex colours). seats: [{x, y, z, facing}] in the boat frame,
// y = seat top, the passenger faces -z when facing = -1.
export function makeSeatedCrowd(seats, { seed = 3, fill = .7 } = {}) {
  const r = rnd(seed), geos = [];
  const add = (g, color, matrix) => { g.applyMatrix4(matrix); const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g.toNonIndexed ? g.index ? g.toNonIndexed() : g : g); };
  for (const seat of seats) {
    if (r() > fill) continue;
    const shirt = pick(r, SHIRTS), pants = pick(r, PANTS), skin = pick(r, SKIN), hair = pick(r, HAIR);
    const M = new THREE.Matrix4().makeRotationY(seat.facing < 0 ? Math.PI : 0).premultiply(new THREE.Matrix4().makeTranslation(seat.x, seat.y - .45, seat.z));
    const look = new THREE.Matrix4().makeRotationY((r() - .5) * 1.2);
    add(boxGeo(.36, .54, .22, 0, .78, -.02), shirt, M.clone());
    add(PARTS.head(), skin, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.42, 0)).multiply(look));
    add(PARTS.hair(), hair, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.42, 0)).multiply(look));
    add(boxGeo(.32, .14, .42, 0, .5, .2), pants, M.clone()); // thighs
    add(boxGeo(.3, .46, .14, 0, .24, .4), pants, M.clone()); // shins
    for (const sx of [-.22, .22]) add(boxGeo(.09, .44, .1, sx, .8, .06), shirt, M.clone());
  }
  if (!geos.length) return null;
  const merged = mergeGeometries(geos);
  geos.forEach(g => g.dispose());
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }));
  mesh.name = 'Passeggeri'; mesh.castShadow = true;
  return mesh;
}
function mergeGeometries(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}

// Pigeons on the quay walk and gulls perched on the quay copings.
export function makeQuayBirds({ pigeons = 60, gulls = 24, quayLevel = 3.78, range = 900, behind = 120, seed = 11 } = {}) {
  const group = new THREE.Group(); group.name = 'Piccioni e gabbiani sulle banchine';
  const r = rnd(seed);
  const body = new THREE.SphereGeometry(1, 8, 6); body.scale(.11, .1, .17); body.translate(0, .14, 0);
  const head = new THREE.SphereGeometry(.055, 8, 6); head.translate(0, .24, .13);
  const tail = new THREE.BoxGeometry(.08, .02, .12); tail.translate(0, .14, -.2);
  const merged = mergeGeometries([body, head, tail].map(g => { const n = g.index ? g.toNonIndexed() : g; const c = new Float32Array(n.attributes.position.count * 3).fill(1); n.setAttribute('color', new THREE.BufferAttribute(c, 3)); return n; }));
  const material = new THREE.MeshStandardMaterial({ roughness: .9 });
  const total = pigeons + gulls, mesh = new THREE.InstancedMesh(merged, material, total);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; group.add(mesh);
  const birds = [];
  for (let i = 0; i < pigeons; i++) { const flock = Math.floor(i / 6), fz = (flock * 97.3) % range;
    birds.push({ kind: 'pigeon', side: flock % 2 ? 1 : -1, x: 47.6 + r() * 2.4, z0: fz + (r() - .5) * 4, y: quayLevel, size: 1 + r() * .2, yaw: r() * 6.28, phase: r() * 10,
      color: new THREE.Color().setHSL(.6, .06 + r() * .05, .32 + r() * .16) }); }
  for (let i = 0; i < gulls; i++) birds.push({ kind: 'gull', side: i % 2 ? 1 : -1, x: 45.9 + r() * .6, z0: r() * range, y: quayLevel, size: 1.9 + r() * .3, yaw: (i % 2 ? -1 : 1) * Math.PI / 2 + (r() - .5), phase: r() * 10, color: new THREE.Color(0xeeeeec) });
  birds.forEach((b, i) => mesh.setColorAt(i, b.color)); mesh.instanceColor.needsUpdate = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const wrap = (v, P) => ((v % P) + P) % P;
  function update(distance, time, blocked = () => false) {
    birds.forEach((b, i) => {
      const z = wrap(b.z0 - distance + behind, range) - behind;
      if (blocked(b.side, z)) { mesh.setMatrixAt(i, zero); return; }
      const peck = b.kind === 'pigeon' ? Math.max(0, Math.sin(time * 2.2 + b.phase)) ** 6 * .6 : 0;
      const turn = b.kind === 'pigeon' ? Math.sin(time * .4 + b.phase) * .8 : Math.sin(time * .2 + b.phase) * .15;
      e.set(peck, b.yaw + turn, 0); q.setFromEuler(e); s.setScalar(b.size); p.set(b.side * b.x, b.y, z);
      mesh.setMatrixAt(i, m.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { group, update, dispose() { merged.dispose(); material.dispose(); } };
}
