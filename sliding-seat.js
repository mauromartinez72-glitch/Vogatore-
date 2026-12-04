// Sliding seat of the touring scull, modelled like a real one:
//  - moulded seat pan with two ischial (hip) recesses, a raised rim, a
//    slightly higher front lip and rounded edges, 6 mm shell thickness look;
//  - aluminium carriage: two side cheeks, two transverse steel axles;
//  - four nylon wheels with steel hubs riding on the slide rails;
//  - black rubber end stops at both ends of each rail.
// Units are metres, same frame as model3d.js (x across, y up, z along the boat).
import * as THREE from './vendor/three.module.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Superellipse outline (rounded rectangle), slightly narrower at the front.
function outline(theta, a, b, n = 4.2) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), z = b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
  const taper = 1 - .09 * (z / b + 1) / 2;
  return [x * taper, z];
}

// Height of the seating surface above the pan base, at local (x, z).
function seatHeight(x, z, r, a, b) {
  const hips = [-1, 1].reduce((h, side) => h + Math.exp(-(((x - side * .068) / .046) ** 2 + ((z + .018) / .056) ** 2)), 0);
  const channel = Math.exp(-((x / .022) ** 2)) * smooth(-.02, .09, z) * .004; // perineal relief toward the front
  const rim = smooth(.62, .96, Math.pow(Math.pow(Math.abs(x) / .172, 4.2) + Math.pow(Math.abs(z) / .132, 4.2), 1 / 4.2)) * .008;
  const frontLip = smooth(.25, 1, z / b) * .007;
  const backRoll = smooth(.45, 1, -z / b) * .004;
  return .024 + rim + frontLip + backRoll - .013 * hips - channel;
}

function seatPan({ a = .172, b = .132, rings = 26, segments = 128 } = {}) {
  const pos = [], uv = [], idx = [];
  const edgeR = .009, bottom = 0;
  // Profile: interior rings on the sculpted top, then a rounded edge, wall, bottom chamfer, bottom centre.
  const profile = [];
  for (let i = 0; i <= rings; i++) profile.push({ r: Math.max(.004, Math.pow(i / rings, .85)) * (1 - edgeR / a), top: true });
  const steps = 6;
  for (let i = 1; i <= steps; i++) { const t = i / steps * Math.PI / 2; profile.push({ r: 1 - edgeR / a * (1 - Math.sin(t)), drop: edgeR * (1 - Math.cos(t)), edge: true }); }
  profile.push({ r: 1, wall: .55 }, { r: 1, wall: .9 });
  for (let i = 1; i <= 3; i++) { const t = i / 3 * Math.PI / 2; profile.push({ r: 1 - .006 / a * (1 - Math.cos(t)), wall: 1, bottomRoll: .004 * (1 - Math.sin(t)) }); }
  profile.push({ r: .6, base: true }, { r: 0, base: true });

  const rimTop = [];
  for (let j = 0; j < segments; j++) {
    const [ox, oz] = outline(j / segments * Math.PI * 2, a, b);
    rimTop.push(seatHeight(ox * (1 - edgeR / a), oz * (1 - edgeR / a), 1 - edgeR / a, a, b));
  }
  profile.forEach((p, i) => {
    for (let j = 0; j < segments; j++) {
      const [ox, oz] = outline(j / segments * Math.PI * 2, a, b);
      const x = ox * p.r, z = oz * p.r;
      let y;
      if (p.top) y = seatHeight(x, z, p.r, a, b);
      else if (p.edge) y = rimTop[j] - p.drop;
      else if (p.wall !== undefined && !p.bottomRoll) y = (rimTop[j] - edgeR) * (1 - p.wall) + (bottom + .004) * p.wall;
      else if (p.bottomRoll !== undefined) y = bottom + p.bottomRoll;
      else y = bottom;
      pos.push(x, y, z); uv.push(x / .1 + .5, z / .1 + .5);
      if (i < profile.length - 1) {
        const k = i * segments + j, kn = i * segments + (j + 1) % segments;
        idx.push(k, kn, k + segments, kn, kn + segments, k + segments);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // Sculpted top: exact normals from the height field (no pole/facet artefacts of the ring topology).
  const nrm = g.attributes.normal, e = .0008;
  for (let i = 0; i <= rings; i++) for (let j = 0; j < segments; j++) {
    const k = i * segments + j, x = pos[k * 3], z = pos[k * 3 + 2];
    const rr = profile[i].r;
    const hx = (seatHeight(x + e, z, rr, a, b) - seatHeight(x - e, z, rr, a, b)) / (2 * e);
    const hz = (seatHeight(x, z + e, rr, a, b) - seatHeight(x, z - e, rr, a, b)) / (2 * e);
    const l = Math.hypot(hx, 1, hz); nrm.setXYZ(k, -hx / l, 1 / l, -hz / l);
  }
  nrm.needsUpdate = true;
  return g;
}

export function makeSlidingSeat({ seatMat, metalMat, railX = .137, railTop = .463, z = 1.37, railZ = [.98, 2.06] }) {
  const group = new THREE.Group(); group.name = 'Carrello scorrevole';
  const add = (geo, mat, x, y, zz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, zz); m.castShadow = m.receiveShadow = true; group.add(m); return m; };

  const nylon = new THREE.MeshPhysicalMaterial({ color: 0xe6e1d4, roughness: .42, clearcoat: .2, clearcoatRoughness: .4, sheen: .3, sheenRoughness: .5, sheenColor: new THREE.Color(0xffffff) });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xb7bcc2, metalness: 1, roughness: .22 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141618, roughness: .88 });

  // Wheels: 44 mm nylon rollers with a central running groove, steel hubs.
  const wheelR = .022, wheelW = .016;
  const wheelProfile = [[.006, -wheelW / 2], [wheelR - .002, -wheelW / 2], [wheelR, -wheelW / 2 + .002], [wheelR, -.003], [wheelR - .0025, 0], [wheelR, .003], [wheelR, wheelW / 2 - .002], [wheelR - .002, wheelW / 2], [.006, wheelW / 2]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const wheelGeo = new THREE.LatheGeometry(wheelProfile, 32); wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(.0075, .0075, wheelW + .004, 16); hubGeo.rotateZ(Math.PI / 2);
  const axleY = railTop + wheelR;
  const axleZ = [z - .088, z + .088];
  for (const az of axleZ) {
    for (const side of [-1, 1]) { add(wheelGeo, nylon, side * railX, axleY, az); add(hubGeo, steel, side * railX, axleY, az); }
    // Transverse axle, running through both wheels and both carriage cheeks.
    const axle = new THREE.CylinderGeometry(.004, .004, 2 * railX + .05, 12); axle.rotateZ(Math.PI / 2);
    add(axle, steel, 0, axleY, az);
    for (const side of [-1, 1]) { const nut = new THREE.CylinderGeometry(.0065, .0065, .005, 6); nut.rotateZ(Math.PI / 2); add(nut, steel, side * (railX + .03), axleY, az); }
  }

  // Carriage cheeks: aluminium plates outside the wheels, with lightening slot look via two plates.
  const cheekLen = .23, cheekH = .034;
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(-cheekLen / 2, -cheekH / 2); shape.lineTo(cheekLen / 2, -cheekH / 2);
    shape.quadraticCurveTo(cheekLen / 2 + .012, 0, cheekLen / 2, cheekH / 2); shape.lineTo(-cheekLen / 2, cheekH / 2);
    shape.quadraticCurveTo(-cheekLen / 2 - .012, 0, -cheekLen / 2, -cheekH / 2);
    const hole = new THREE.Path(); hole.absellipse(0, 0, .05, .008, 0, Math.PI * 2); shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: .004, bevelEnabled: true, bevelThickness: .0008, bevelSize: .0008, bevelSegments: 1, curveSegments: 12 });
    g.translate(0, 0, -.002); g.rotateY(Math.PI / 2);
    add(g, metalMat, side * (railX + .022), axleY + .004, z);
    // Top flange carrying the seat pan.
    const flange = new THREE.BoxGeometry(.03, .004, cheekLen - .01);
    add(flange, metalMat, side * (railX + .01), axleY + cheekH / 2 + .004, z);
  }
  // Seat mounting blocks between flange and pan.
  const blockGeo = new THREE.BoxGeometry(.03, .012, .03);
  for (const side of [-1, 1]) for (const dz of [-.07, .07]) add(blockGeo, rubber, side * (railX + .01), axleY + cheekH / 2 + .012, z + dz);

  // The moulded pan.
  const pan = add(seatPan(), seatMat, 0, axleY + cheekH / 2 + .018, z);
  pan.name = 'Seduta sagomata';

  // Rubber end stops on the rails.
  const stop = new THREE.BoxGeometry(.034, .02, .022);
  for (const side of [-1, 1]) for (const rz of railZ) add(stop, rubber, side * railX, railTop + .006, rz + (rz < z ? .011 : -.011));

  return group;
}
