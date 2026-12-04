// Sculpted relief rebuilt as real geometry from a cut-out photograph:
//  - volume: the silhouette is "inflated" (heavily blurred alpha = rounded masses
//    of bodies, shield and scrolls), plus the photo's tonal detail for modelling;
//  - fine relief: a normal map from the same height field;
//  - material: the sunset colour cast of the photo is replaced by real metals:
//    dark patinated bronze for the figures, burnished gold leaf where the photo
//    shows gilding, with matching roughness/metalness maps.
// The mesh faces +z in its local frame, origin at the bottom centre.
import * as THREE from './vendor/three.module.js';

function sample(image, w, h, filter = 'none') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.filter = filter; x.drawImage(image, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeRelief(image, { width = 11.4, height = 3.54, depth = .55, cols = 260, rows = 130 } = {}) {
  const TW = 1024, TH = Math.round(TW * image.height / image.width);
  const src = sample(image, TW, TH), mass = sample(image, TW, TH, 'blur(22px)'), body = sample(image, TW, TH, 'blur(10px)'), fine = sample(image, TW, TH, 'blur(3px)'), soft = sample(image, TW, TH, 'blur(1.5px)');
  const lum = (d, i) => (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 255;
  // Height field (0..1) on the texture grid.
  const H = new Float32Array(TW * TH), HN = new Float32Array(TW * TH);
  for (let i = 0, p = 0; p < TW * TH; p++, i += 4) {
    const a = src[i + 3] / 255; if (a < .02) { H[p] = HN[p] = 0; continue; }
    const inflate = Math.sqrt(Math.min(1, mass[i + 3] / 255 * 1.25));
    const form = smooth(.05, .7, lum(body, i)) * (body[i + 3] / 255);
    const detail = lum(soft, i);
    // Smooth masses for the geometry, finer modelling only in the normal map.
    H[p] = (.55 * inflate + .45 * form) * smooth(.0, .5, a);
    HN[p] = (.35 * inflate + .35 * smooth(.05, .8, lum(fine, i)) + .30 * detail) * smooth(.0, .5, a);
  }
  // Albedo / roughness-metalness / normal textures.
  const mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return [c, c.getContext('2d')]; };
  const [ac, ax] = mk(), [oc, ox] = mk(), [nc, nx] = mk();
  const A = ax.createImageData(TW, TH), O = ox.createImageData(TW, TH), N = nx.createImageData(TW, TH);
  const Hn = (x, y) => HN[Math.min(TH - 1, Math.max(0, y)) * TW + Math.min(TW - 1, Math.max(0, x))];
  const Hs = (x, y) => H[Math.min(TH - 1, Math.max(0, y)) * TW + Math.min(TW - 1, Math.max(0, x))];
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const p = y * TW + x, i = p * 4;
    const r = src[i] / 255, g = src[i + 1] / 255, b = src[i + 2] / 255, L = lum(src, i);
    // Gilding reads yellow (high green/red) and bright; the copper figures are orange-brown and darker.
    const gold = smooth(.42, .62, L) * smooth(.62, .78, g / Math.max(.01, r)) * smooth(.15, .45, (r - b));
    const cavity = Math.min(1.25, .18 + 1.35 * Math.pow(L, .85)); // keep the photo's occlusion, drop its colour cast
    const bronze = [178 * cavity, 132 * cavity, 84 * cavity], gilt = [242 * (.78 + .22 * L), 190 * (.78 + .22 * L), 88 * (.78 + .22 * L)];
    // Verdigris in the deepest folds of the bronze.
    const verd = (1 - gold) * smooth(.25, .05, L) * .5;
    for (let k = 0; k < 3; k++) A.data[i + k] = Math.min(255, (bronze[k] * (1 - gold) + gilt[k] * gold) * (1 - verd) + [70, 92, 78][k] * verd);
    A.data[i + 3] = src[i + 3];
    O.data[i] = 255; O.data[i + 1] = (gold > .5 ? .24 : .42 + .2 * (1 - L)) * 255; O.data[i + 2] = (gold > .5 ? 1 : .55) * 255; O.data[i + 3] = 255;
    const dx = (Hn(x + 1, y) - Hn(x - 1, y)) * 10, dy = (Hn(x, y - 1) - Hn(x, y + 1)) * 10, l = 1 / Math.hypot(dx, dy, 1);
    N.data[i] = (-dx * l * .5 + .5) * 255; N.data[i + 1] = (-dy * l * .5 + .5) * 255; N.data[i + 2] = (l * .5 + .5) * 255; N.data[i + 3] = 255;
  }
  ax.putImageData(A, 0, 0); ox.putImageData(O, 0, 0); nx.putImageData(N, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
  const map = tex(ac, true), orm = tex(oc, false), normalMap = tex(nc, false);

  // Displaced grid; cells entirely outside the silhouette are skipped.
  const pos = [], uv = [], idx = [];
  const at = (u, v) => Hs(Math.round(u * (TW - 1)), Math.round((1 - v) * (TH - 1)));
  const alphaAt = (u, v) => src[(Math.round((1 - v) * (TH - 1)) * TW + Math.round(u * (TW - 1))) * 4 + 3];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows;
    pos.push((u - .5) * width, v * height, at(u, v) * depth); uv.push(u, v);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    const any = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].some(([ii, jj]) => alphaAt(ii / cols, jj / rows) > 8);
    if (any) idx.push(a, b, d, a, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(.8, .8), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1,
    alphaTest: .45, side: THREE.DoubleSide, envMapIntensity: 1.5,
    // Same convention as the bridge stone: part of the daylight is carried by the photographic albedo.
    emissive: 0x9a8a74, emissiveMap: map, emissiveIntensity: .42,
  });
  material.userData.textures = [map, orm, normalMap];
  return { geometry: geo, material };
}
