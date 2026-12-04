// Volumetric plane trees (Platanus x hispanica) for the embankments, replacing
// crossed photo cards that showed their polygons from above or at an angle.
//  - wood: tapered trunk, 3-4 main limbs and secondary branches, with the
//    patchy grey/olive/cream bark of plane trees;
//  - crown: ~90 leaf-cluster cards scattered through an ellipsoid, oriented in
//    all directions, with normals bent toward the crown surface so the canopy
//    shades like a volume (lit top, darker core and underside), no back-face
//    flips, a little light transmitted through the leaves;
//  - per-tree hue/brightness from the merged batch's `variant` attribute.
// Templates are built once; placed trees are merged by the route like the rest.
import * as THREE from './vendor/three.module.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function leafTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); const r = rng(77);
  // Twigs first, then ~70 palmate leaves (five pointed lobes) radiating from them.
  x.strokeStyle = '#5d5140'; x.lineCap = 'round';
  const twigs = []; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.4, len = S * (.25 + r() * .2); const x1 = S / 2 + Math.cos(a) * len, y1 = S * .62 + Math.sin(a) * len; x.lineWidth = 2.5; x.beginPath(); x.moveTo(S / 2, S * .62); x.lineTo(x1, y1); x.stroke(); twigs.push([x1, y1, a]); }
  const leaf = (cx, cy, size, rot, col) => {
    x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(size, size * (.85 + r() * .25)); x.beginPath();
    const pts = [[.95, .1], [.62, -.55], [0, -1], [-.62, -.55], [-.95, .1]];
    let prev = [.35, .4];
    x.moveTo(0, .45); x.lineTo(prev[0], prev[1]);
    for (let i = 0; i < pts.length; i++) {
      const [lx, ly] = pts[i]; const nx = i < pts.length - 1 ? pts[i + 1] : [-.35, .4];
      x.quadraticCurveTo(lx * .55, ly * .55 + .05, lx, ly);
      x.quadraticCurveTo((lx + nx[0]) * .3, (ly + nx[1]) * .3, (lx + nx[0]) * .42, (ly + nx[1]) * .42);
    }
    x.lineTo(-.35, .4); x.closePath();
    x.fillStyle = col; x.fill();
    x.strokeStyle = 'rgba(30,45,15,.35)'; x.lineWidth = .04; x.beginPath(); for (const [lx, ly] of pts) { x.moveTo(0, .3); x.lineTo(lx * .8, ly * .8); } x.stroke();
    x.restore();
  };
  for (let i = 0; i < 115; i++) {
    const [tx, ty, a] = twigs[i % twigs.length], t = .3 + r() * .8, d = (r() - .5) * 90;
    const cx = S / 2 + (tx - S / 2) * t + Math.cos(a + Math.PI / 2) * d * .5, cy = S * .62 + (ty - S * .62) * t + Math.sin(a + Math.PI / 2) * d * .5;
    const g = 70 + r() * 70, light = r();
    const col = `rgb(${(62 + 44 * light) * (g / 105) | 0},${(82 + 56 * light) * (g / 105) | 0},${(34 + 20 * light) * (g / 105) | 0})`;
    leaf(cx, cy, S * (.045 + r() * .035), r() * Math.PI * 2, col);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function barkTexture() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const r = rng(9);
  x.fillStyle = '#8d8a76'; x.fillRect(0, 0, W, H);
  // Plane-tree bark sheds in jigsaw plates: grey-olive, cream and ochre patches.
  for (let i = 0; i < 160; i++) {
    const cols = ['#a8a68e', '#c9c3a2', '#77745f', '#b5a77d', '#9a9b84', '#6c6a58'];
    x.fillStyle = cols[(r() * cols.length) | 0]; x.globalAlpha = .55 + r() * .4;
    x.beginPath(); const cx = r() * W, cy = r() * H, rr = 8 + r() * 26; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, q = rr * (.6 + r() * .6); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q * 1.6); } x.closePath(); x.fill();
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// One tree template of unit height (scaled per placement).
function template(seed) {
  const r = rng(seed);
  const wood = { p: [], n: [], u: [] }, leaves = { p: [], n: [], u: [], c: [] };
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function limb(a, b, ra, rb, seg = 7) {
    const dir = tmp.subVectors(b, a).clone(), len = dir.length(); dir.normalize();
    const side = Math.abs(dir.y) < .95 ? new THREE.Vector3().crossVectors(dir, up).normalize() : new THREE.Vector3(1, 0, 0);
    const side2 = new THREE.Vector3().crossVectors(dir, side).normalize();
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const ring = (ang, base, rad) => base.clone().add(side.clone().multiplyScalar(Math.cos(ang) * rad)).add(side2.clone().multiplyScalar(Math.sin(ang) * rad));
      const nrm = ang => side.clone().multiplyScalar(Math.cos(ang)).add(side2.clone().multiplyScalar(Math.sin(ang)));
      const q = [[ring(a0, a, ra), nrm(a0), i / seg, 0], [ring(a1, a, ra), nrm(a1), (i + 1) / seg, 0], [ring(a1, b, rb), nrm(a1), (i + 1) / seg, len * 3], [ring(a0, b, rb), nrm(a0), i / seg, len * 3]];
      for (const k of [0, 1, 2, 0, 2, 3]) { const [p, n, u, v] = q[k]; wood.p.push(p.x, p.y, p.z); wood.n.push(n.x, n.y, n.z); wood.u.push(u, v); }
    }
  }
  // Trunk with a slight lean, then main limbs toward the crown.
  const crownC = new THREE.Vector3((r() - .5) * .04, .60, (r() - .5) * .04), rx = .34 + r() * .05, ry = .30 + r() * .04;
  const fork = new THREE.Vector3((r() - .5) * .03, .30 + r() * .06, (r() - .5) * .03);
  limb(new THREE.Vector3(0, -.02, 0), fork, .026, .019, 9);
  const tips = [];
  const nLimbs = 3 + (r() < .5 ? 1 : 0);
  for (let i = 0; i < nLimbs; i++) {
    const a = i / nLimbs * Math.PI * 2 + r() * .8, out = .14 + r() * .1, h = .62 + r() * .14;
    const mid = new THREE.Vector3(Math.cos(a) * out * .55, fork.y + (h - fork.y) * .45, Math.sin(a) * out * .55), end = new THREE.Vector3(Math.cos(a) * out, h, Math.sin(a) * out);
    limb(fork, mid, .016, .011); limb(mid, end, .011, .005, 6); tips.push(mid, end);
    for (let j = 0; j < 2; j++) { const b = a + (r() - .5) * 1.6, e = new THREE.Vector3(mid.x + Math.cos(b) * .16, mid.y + .05 + r() * .12, mid.z + Math.sin(b) * .16); limb(mid, e, .007, .003, 5); tips.push(e); }
  }
  // Leaf clusters through the crown, denser near its surface.
  const N = 128;
  for (let i = 0; i < N; i++) {
    let d; do { d = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (d.lengthSq() > 1);
    const shell = Math.pow(d.length(), .45); d.normalize().multiplyScalar(shell);
    if (d.y < -.75) d.y = -.75 + (d.y + .75) * .3; // flatter underside
    const c = new THREE.Vector3(crownC.x + d.x * rx, crownC.y + d.y * ry, crownC.z + d.z * rx);
    const outward = new THREE.Vector3(d.x / rx, d.y / ry, d.z / rx).normalize();
    const size = .14 + r() * .07;
    const nCard = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize().lerp(outward, .35).normalize();
    const t1 = new THREE.Vector3().crossVectors(nCard, Math.abs(nCard.y) < .9 ? up : new THREE.Vector3(1, 0, 0)).normalize();
    const t2 = new THREE.Vector3().crossVectors(nCard, t1).normalize();
    const rot = r() * Math.PI * 2, e1 = t1.clone().multiplyScalar(Math.cos(rot)).add(t2.clone().multiplyScalar(Math.sin(rot))).multiplyScalar(size), e2 = t1.clone().multiplyScalar(-Math.sin(rot)).add(t2.clone().multiplyScalar(Math.cos(rot))).multiplyScalar(size);
    // Ambient occlusion: deep and low clusters darker; top brighter.
    const depth = shell, height = (d.y + 1) / 2;
    const ao = Math.min(1, (.42 + .5 * depth) * (.68 + .42 * height));
    const hue = .92 + r() * .16;
    const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [a, b, u, v] = corners[k];
      const p = c.clone().add(e1.clone().multiplyScalar(a)).add(e2.clone().multiplyScalar(b));
      const n = new THREE.Vector3(p.x - crownC.x, (p.y - crownC.y) * (rx / ry), p.z - crownC.z).normalize().lerp(nCard, .25).normalize();
      leaves.p.push(p.x, p.y, p.z); leaves.n.push(n.x, n.y, n.z); leaves.u.push(u, v); leaves.c.push(ao * hue, ao, ao * (2 - hue));
    }
  }
  const geo = (b, color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.computeBoundingSphere(); return g; };
  return { wood: geo(wood), leaves: geo(leaves, true) };
}

export function makeCityTrees() {
  const leafMap = leafTexture(), barkMap = barkTexture();
  const leaf = new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: .5, side: THREE.DoubleSide, vertexColors: true, roughness: .93, envMapIntensity: .35 });
  leaf.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float variant;\nvarying float tVariant;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntVariant=variant;');
    sh.fragmentShader = 'varying float tVariant;\n' + sh.fragmentShader
      // Keep the crown's volumetric normals on both faces of every card.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal*=faceDirection;\n#endif')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float v=tVariant; diffuseColor.rgb*=mix(vec3(.92,1.,.86),vec3(1.06,1.02,.9),v)*(.80+.22*fract(v*5.17)); }
        // Cards seen edge-on thin out instead of showing as streaks.
        { vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); float edge=abs(dot(fn,normalize(vViewPosition))); diffuseColor.a*=smoothstep(.08,.38,edge); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Light transmitted through sunlit leaves, strongest at the crown's edge.
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.10,.14,.05)*vColor.g;`);
  };
  leaf.customProgramCacheKey = () => 'city-tree-leaves-v2';
  const bark = new THREE.MeshStandardMaterial({ map: barkMap, roughness: .95, color: 0xd8d4c4 });
  const templates = [11, 23, 37, 41].map(template);
  return { templates, leaf, bark, dispose() { leafMap.dispose(); barkMap.dispose(); leaf.dispose(); bark.dispose(); for (const t of templates) { t.wood.dispose(); t.leaves.dispose(); } } };
}

// Hybrid tree: a camera-facing photograph of a real plane tree when the tree is
// seen roughly level (from the boat), the volumetric model when it is seen from
// above/below or from very close. Both share the per-tree centre (attribute
// objCenter, written by the batch merge) so they always agree on the blend, and
// the hand-over is an ordered dither: each pixel belongs to exactly one version.
const HYBRID_VERT = `
attribute vec3 objCenter;
varying float hModel;
float hybridBlend(vec3 toCam){
  float d=length(toCam), elev=abs(toCam.y)/max(d,1e-3);
  return max(smoothstep(.34,.56,elev),1.-smoothstep(13.,20.,d));
}
`;
const HYBRID_FRAG = `
varying float hModel;
float hBayer2(vec2 a){a=floor(a);return fract(dot(a,vec2(.5,a.y*.75)));}
float hBayer(vec2 a){return hBayer2(.5*a)*.25+hBayer2(a);}
`;

export function hybridTree(material, role) {
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey?.bind(material);
  material.userData.needsCenter = true;
  material.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.vertexShader = HYBRID_VERT + sh.vertexShader;
    if (role === 'photo') {
      // Cylindrical billboard around the vertical axis: never shows its edge or a card star.
      sh.vertexShader = sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 hToCam=cameraPosition-(modelMatrix*vec4(objCenter,1.)).xyz;
          vec2 hFace=normalize(hToCam.xz+vec2(1e-4,0.));
          vec3 objectNormal=vec3(hFace.x,0.,hFace.y);
          #ifdef USE_TANGENT
          vec3 objectTangent=vec3(tangent.xyz);
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 off=position-objCenter; float w=length(off.xz)*sign(uv.x-.5);
            transformed=objCenter+vec3(hFace.y,0.,-hFace.x)*w+vec3(0.,off.y,0.); }
          hModel=hybridBlend(hToCam);`);
    } else {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          hModel=hybridBlend(cameraPosition-(modelMatrix*vec4(objCenter,1.)).xyz);`);
    }
    sh.fragmentShader = HYBRID_FRAG + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float t=hBayer(gl_FragCoord.xy); if(${role === 'photo' ? 't<hModel' : 't>=hModel'}) discard; }`);
  };
  material.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|hybrid-' + role;
  material.needsUpdate = true;
  return material;
}
