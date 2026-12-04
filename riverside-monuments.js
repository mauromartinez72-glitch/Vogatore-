// Riverside landmarks of the Seine and the Thames, modelled at real proportions
// with painted stone/glass textures and relief normal maps.
// Local frame of every building: the river front lies in the plane x = 0 and
// faces -x, the building extends toward +x, ground (quay level) at y = 0, the
// river runs along z. The caller rotates by PI for the opposite bank.
import * as THREE from './vendor/three.module.js';
import * as Weathering from './weathering.js';
import { parallax } from './relief-parallax.js';
import { Kit, metreUV, haze, canvas, rng, normalFrom, grain, tex, soot, pointedArch, V } from './monuments3d.js';

const M4 = () => new THREE.Matrix4();
const T = (x, y, z) => M4().makeTranslation(x, y, z);

// ------------------------------------------------------------ textures
// Height field (red channel of the painted height canvas) for parallax relief, kept out of the material props.
function withHeight(t, hc, scale, repeat = true) { t.relief = { map: tex(hc, { repeat }), scale }; return t; }
function noiseFill(x, w, h, rgb, amount, seed) {
  x.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; x.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < w * h / 90; i++) {
    const s = 2 + r() * 9, v = (r() - .5) * amount;
    x.fillStyle = `rgba(${v > 0 ? 255 : 40},${v > 0 ? 250 : 34},${v > 0 ? 240 : 26},${Math.abs(v) / 255})`;
    x.fillRect(r() * w, r() * h, s, s * (.4 + r()));
  }
}
// One bay of a classical (Beaux-Arts / French Renaissance) facade, full height.
// floors: bottom first, {h, win: 'arch'|'rect'|'tall'|'oculus'|'none', ww, wh, ped, rustic, balcony}
function classicalBay({ bay = 6, floors, stone = [222, 210, 186], pilaster = true, seed = 1, ppm = 34, glass = [52, 60, 66] }) {
  const H = floors.reduce((s, f) => s + f.h, 0), W = Math.round(bay * ppm), PH = Math.round(H * ppm);
  const [c, x] = canvas(W, PH), [hc, h] = canvas(W, PH);
  noiseFill(x, W, PH, stone, 22, seed); h.fillStyle = 'rgb(128,0,0)'; h.fillRect(0, 0, W, PH);
  const r = rng(seed + 7);
  const lit = `rgb(${Math.min(255, stone[0] + 16)},${Math.min(255, stone[1] + 16)},${Math.min(255, stone[2] + 14)})`;
  const shade = (a) => `rgba(${stone[0] * .35 | 0},${stone[1] * .32 | 0},${stone[2] * .3 | 0},${a})`;
  // Ashlar courses everywhere.
  for (let y = 0, row = 0; y < PH; y += .55 * ppm, row++) {
    x.fillStyle = shade(.18); x.fillRect(0, y, W, 1); h.fillStyle = 'rgb(110,0,0)'; h.fillRect(0, y, W, 1);
    for (let bx = (row % 2) * .6 * ppm; bx < W; bx += (1 + r() * .6) * ppm) { x.fillRect(bx, y, 1, .55 * ppm); h.fillRect(bx, y, 1, .55 * ppm); }
  }
  let yb = PH; // canvas y of the current floor bottom
  for (const f of floors) {
    const top = yb - f.h * ppm, cx = W / 2;
    if (f.rustic) for (let y = yb; y > top; y -= .5 * ppm) { x.fillStyle = shade(.55); x.fillRect(0, y - 3, W, 3); h.fillStyle = 'rgb(60,0,0)'; h.fillRect(0, y - 3, W, 3); }
    if (pilaster && !f.rustic && f.win !== 'none') {
      for (const px of [0, W - .55 * ppm]) {
        x.fillStyle = lit; x.fillRect(px, top, .55 * ppm, f.h * ppm); h.fillStyle = 'rgb(200,0,0)'; h.fillRect(px, top, .55 * ppm, f.h * ppm);
        x.fillStyle = shade(.35); x.fillRect(px + .55 * ppm - 2, top, 2, f.h * ppm);
        x.fillStyle = lit; x.fillRect(px - .1 * ppm, top, .75 * ppm, .35 * ppm); // capital
      }
    }
    if (f.win && f.win !== 'none') {
      const ww = (f.ww ?? 1.8) * ppm, wh = (f.wh ?? f.h * .62) * ppm, wy = yb - (f.sill ?? (f.h - (f.wh ?? f.h * .62)) * .45) * ppm, x0 = cx - ww / 2, x1 = cx + ww / 2;
      const path = (ctx, grow = 0) => {
        ctx.beginPath();
        if (f.win === 'oculus') { ctx.ellipse(cx, wy - wh / 2, ww / 2 + grow, wh / 2 + grow, 0, 0, Math.PI * 2); return; }
        ctx.moveTo(x0 - grow, wy + grow);
        if (f.win === 'arch') { ctx.lineTo(x0 - grow, wy - wh + ww / 2); ctx.arc(cx, wy - wh + ww / 2, ww / 2 + grow, Math.PI, 0); }
        else { ctx.lineTo(x0 - grow, wy - wh - grow); ctx.lineTo(x1 + grow, wy - wh - grow); }
        ctx.lineTo(x1 + grow, wy + grow); ctx.closePath();
      };
      // Raised architrave.
      path(x, .28 * ppm); x.fillStyle = lit; x.fill(); path(h, .28 * ppm); h.fillStyle = 'rgb(190,0,0)'; h.fill();
      // Glass, darker in the depth of the reveal, catching a little sky at the top.
      path(x); const g = x.createLinearGradient(0, wy - wh, 0, wy);
      g.addColorStop(0, `rgb(${glass[0] + 60},${glass[1] + 68},${glass[2] + 74})`); g.addColorStop(.35, `rgb(${glass[0]},${glass[1]},${glass[2]})`); g.addColorStop(1, `rgb(${glass[0] * .6 | 0},${glass[1] * .6 | 0},${glass[2] * .6 | 0})`);
      x.fillStyle = g; x.fill(); path(h); h.fillStyle = 'rgb(20,0,0)'; h.fill();
      // Reveal shadow (sun from upper left) and glazing bars.
      x.save(); path(x); x.clip();
      x.fillStyle = 'rgba(20,18,15,.45)'; x.fillRect(x0, wy - wh - ww, .16 * ppm, wh + ww); x.fillRect(x0, wy - wh - ww / 2, ww, .14 * ppm + (f.win === 'arch' ? ww / 2 : 0));
      x.fillStyle = 'rgba(232,228,218,.9)';
      if (f.win !== 'oculus') {
        x.fillRect(cx - 1.5, wy - wh - ww, 3, wh + ww);
        for (let k = 1; k < 4; k++) x.fillRect(x0, wy - wh * k / 4 - (f.win === 'arch' ? 0 : 0), ww, 2.5);
      } else { x.fillRect(cx - 1.5, wy - wh, 3, wh); x.fillRect(x0, wy - wh / 2 - 1, ww, 3); }
      x.restore();
      // Balcony / balustrade under the window.
      if (f.balcony) {
        x.fillStyle = lit; x.fillRect(x0 - .3 * ppm, wy, ww + .6 * ppm, .22 * ppm); h.fillStyle = 'rgb(230,0,0)'; h.fillRect(x0 - .3 * ppm, wy, ww + .6 * ppm, .22 * ppm);
        for (let bx = x0 - .2 * ppm; bx < x1 + .2 * ppm; bx += .24 * ppm) { x.fillStyle = lit; x.fillRect(bx, wy + .22 * ppm, .12 * ppm, .7 * ppm); h.fillStyle = 'rgb(205,0,0)'; h.fillRect(bx, wy + .22 * ppm, .12 * ppm, .7 * ppm); x.fillStyle = shade(.4); x.fillRect(bx + .12 * ppm, wy + .22 * ppm, 2, .7 * ppm); }
        x.fillStyle = lit; x.fillRect(x0 - .3 * ppm, wy + .9 * ppm, ww + .6 * ppm, .14 * ppm);
      }
      // Pediment or keystone.
      if (f.ped) {
        const py = wy - wh - (f.win === 'arch' ? 0 : 0) - .45 * ppm;
        x.beginPath(); x.moveTo(x0 - .45 * ppm, py); x.lineTo(cx, py - .9 * ppm); x.lineTo(x1 + .45 * ppm, py); x.closePath(); x.fillStyle = lit; x.fill();
        h.beginPath(); h.moveTo(x0 - .45 * ppm, py); h.lineTo(cx, py - .9 * ppm); h.lineTo(x1 + .45 * ppm, py); h.closePath(); h.fillStyle = 'rgb(225,0,0)'; h.fill();
        x.fillStyle = shade(.5); x.fillRect(x0 - .45 * ppm, py, ww + .9 * ppm, .12 * ppm);
      } else if (f.win === 'arch') { x.fillStyle = lit; x.fillRect(cx - .2 * ppm, wy - wh - .15 * ppm, .4 * ppm, .55 * ppm); h.fillStyle = 'rgb(225,0,0)'; h.fillRect(cx - .2 * ppm, wy - wh - .15 * ppm, .4 * ppm, .55 * ppm); }
      // Dirt washed down from the sill.
      const dg = x.createLinearGradient(0, wy, 0, wy + 1.6 * ppm); dg.addColorStop(0, 'rgba(70,62,50,.22)'); dg.addColorStop(1, 'rgba(70,62,50,0)');
      x.fillStyle = dg; x.fillRect(x0 + ww * .1, wy + .1 * ppm, ww * .8, 1.6 * ppm);
    }
    // Cornice / string course at the top of the floor, with its cast shadow.
    const ch = (f.cornice ?? .4) * ppm;
    if (ch > 0) {
      x.fillStyle = lit; x.fillRect(0, top, W, ch); h.fillStyle = 'rgb(240,0,0)'; h.fillRect(0, top, W, ch);
      x.fillStyle = shade(.25); x.fillRect(0, top + ch * .55, W, 1.5);
      const sg = x.createLinearGradient(0, top + ch, 0, top + ch + .7 * ppm); sg.addColorStop(0, 'rgba(30,26,20,.42)'); sg.addColorStop(1, 'rgba(30,26,20,0)');
      x.fillStyle = sg; x.fillRect(0, top + ch, W, .7 * ppm);
    }
    yb = top;
  }
  soot(x, W, PH, seed + 3, .13);
  // Ground soiling and splash zone.
  const gg = x.createLinearGradient(0, PH - 2.5 * ppm, 0, PH); gg.addColorStop(0, 'rgba(60,54,44,0)'); gg.addColorStop(1, 'rgba(60,54,44,.35)'); x.fillStyle = gg; x.fillRect(0, PH - 2.5 * ppm, W, 2.5 * ppm);
  grain(x, W, PH, 12, seed + 4);
  return withHeight({ map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2.4)), H }, hc, .3 / bay);
}
// Standing-seam zinc (Paris) or lead (London) roofing, 4 x 4 m tile.
function metalRoof(rgb = [118, 128, 136], seed = 2) {
  const W = 256, [c, x] = canvas(W, W), [hc, h] = canvas(W, W);
  noiseFill(x, W, W, rgb, 18, seed); h.fillStyle = '#800000'; h.fillRect(0, 0, W, W);
  const r = rng(seed);
  for (let i = 0; i < 9; i++) { const sx = i * W / 9 + r() * 3; x.fillStyle = `rgba(${rgb[0] + 40},${rgb[1] + 40},${rgb[2] + 40},.7)`; x.fillRect(sx, 0, 2, W); x.fillStyle = 'rgba(20,24,28,.35)'; x.fillRect(sx + 2, 0, 2, W); h.fillStyle = '#e00000'; h.fillRect(sx, 0, 3, W); }
  for (let i = 0; i < 26; i++) { const g = x.createLinearGradient(0, 0, 0, W); const sx = r() * W; g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${.05 + r() * .08})`); x.fillStyle = g; x.fillRect(sx, r() * W * .5, 3 + r() * 12, W); }
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.6)) };
}
function ashlar(rgb, seed = 5, joint = .5) {
  const W = 256, ppm = W / 4, [c, x] = canvas(W, W), [hc, h] = canvas(W, W);
  noiseFill(x, W, W, rgb, 26, seed); h.fillStyle = '#b00000'; h.fillRect(0, 0, W, W);
  const r = rng(seed);
  for (let y = 0, row = 0; y < W; y += joint * ppm, row++) {
    for (let bx = (row % 2) * .5 * ppm; bx < W + ppm; bx += (.8 + r() * .6) * ppm) {
      const v = .9 + r() * .16; x.fillStyle = `rgba(${rgb[0] * v | 0},${rgb[1] * v | 0},${rgb[2] * v | 0},.55)`; x.fillRect(bx, y, ppm * 1.3, joint * ppm);
      x.fillStyle = 'rgba(60,55,48,.45)'; x.fillRect(bx, y, 1.5, joint * ppm); h.fillStyle = '#500000'; h.fillRect(bx, y, 1.5, joint * ppm);
    }
    x.fillStyle = 'rgba(60,55,48,.45)'; x.fillRect(0, y, W, 1.5); h.fillStyle = '#500000'; h.fillRect(0, y, W, 1.5);
  }
  soot(x, W, W, seed + 1, .12); grain(x, W, W, 12, seed + 2);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2)) };
}
// Rubble ragstone with dressed quoins (Tower of London curtain walls).
function ragstone(seed = 21) {
  const W = 256, [c, x] = canvas(W, W), [hc, h] = canvas(W, W), r = rng(seed);
  noiseFill(x, W, W, [176, 168, 150], 20, seed); h.fillStyle = '#400000'; h.fillRect(0, 0, W, W);
  for (let i = 0; i < 420; i++) {
    const sx = r() * W, sy = r() * W, sw = 8 + r() * 20, sh = 6 + r() * 10, v = .78 + r() * .35;
    x.fillStyle = `rgb(${190 * v | 0},${180 * v | 0},${158 * v | 0})`; x.beginPath(); x.ellipse(sx, sy, sw / 2, sh / 2, r() * .4 - .2, 0, Math.PI * 2); x.fill();
    h.fillStyle = `rgb(${150 + r() * 90 | 0},0,0)`; h.beginPath(); h.ellipse(sx, sy, sw / 2, sh / 2, 0, 0, Math.PI * 2); h.fill();
  }
  soot(x, W, W, seed + 1, .16); grain(x, W, W, 16, seed + 2);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2.6)) };
}
// Glass curtain wall: floor slabs every 3.6 m, mullions every 1.5 m (Shard).
function curtainWall() {
  const W = 256, H = 256, [c, x] = canvas(W, H), [hc, h] = canvas(W, H), r = rng(31);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9fb3c2'); g.addColorStop(1, '#7f95a6'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  h.fillStyle = '#800000'; h.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const v = r(); x.fillStyle = `rgba(${v > .5 ? 230 : 40},${v > .5 ? 238 : 52},${v > .5 ? 245 : 62},${.06 + r() * .1})`; x.fillRect(j * W / 6, i * H / 4, W / 6, H / 4); }
  for (let i = 0; i <= 4; i++) { x.fillStyle = 'rgba(70,80,88,.85)'; x.fillRect(0, i * H / 4 - 3, W, 6); h.fillStyle = '#c00000'; h.fillRect(0, i * H / 4 - 3, W, 6); }
  for (let j = 0; j <= 6; j++) { x.fillStyle = 'rgba(200,208,214,.7)'; x.fillRect(j * W / 6 - 1, 0, 2, H); h.fillStyle = '#b00000'; h.fillRect(j * W / 6 - 1, 0, 2, H); }
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.2)) };
}
// The Orsay clocks: glazed dial in a great arched window, gilded ring and hands.
function stationClock() {
  const W = 512, [c, x] = canvas(W, W), cx = W / 2;
  x.clearRect(0, 0, W, W);
  x.beginPath(); x.arc(cx, cx, W * .48, 0, Math.PI * 2); x.fillStyle = 'rgba(214,214,204,1)'; x.fill();
  // Radial glazing bars seen through the translucent face.
  x.strokeStyle = 'rgba(70,70,64,.55)'; x.lineWidth = 3;
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * W * .1, cx + Math.sin(a) * W * .1); x.lineTo(cx + Math.cos(a) * W * .47, cx + Math.sin(a) * W * .47); x.stroke(); }
  for (const rr of [.22, .34]) { x.beginPath(); x.arc(cx, cx, W * rr, 0, Math.PI * 2); x.stroke(); }
  x.lineWidth = 16; x.strokeStyle = '#b8913e'; x.beginPath(); x.arc(cx, cx, W * .465, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 4; x.strokeStyle = '#6d5422'; x.beginPath(); x.arc(cx, cx, W * .41, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#2a2620'; x.font = `bold ${W * .07}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  R.forEach((t, i) => { const a = i / 12 * Math.PI * 2 - Math.PI / 2; x.save(); x.translate(cx + Math.cos(a) * W * .36, cx + Math.sin(a) * W * .36); x.rotate(a + Math.PI / 2); x.fillText(t, 0, 0); x.restore(); });
  const hand = (a, l, w) => { x.save(); x.translate(cx, cx); x.rotate(a); x.fillStyle = '#1c1a16'; x.fillRect(-w / 2, -l, w, l * 1.15); x.restore(); };
  hand(-.6, W * .25, 12); hand(2.1, W * .38, 8);
  x.beginPath(); x.arc(cx, cx, 12, 0, Math.PI * 2); x.fillStyle = '#b8913e'; x.fill();
  return { map: tex(c, { srgb: true, repeat: false }) };
}
// Gothic rose window (Notre-Dame), on transparent background.
function roseWindow() {
  const W = 512, [c, x] = canvas(W, W), cx = W / 2;
  x.beginPath(); x.arc(cx, cx, W * .49, 0, Math.PI * 2); x.fillStyle = '#c7bca4'; x.fill();
  x.beginPath(); x.arc(cx, cx, W * .44, 0, Math.PI * 2); x.fillStyle = '#1b2230'; x.fill();
  const r = rng(4);
  for (let ring = 0; ring < 3; ring++) {
    const n = [12, 24, 24][ring], r0 = [.1, .22, .33][ring] * W, rad = [.06, .055, .05][ring] * W;
    for (let i = 0; i < n; i++) {
      const a = (i + ring * .5) / n * Math.PI * 2, px = cx + Math.cos(a) * r0, py = cx + Math.sin(a) * r0;
      x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2);
      x.fillStyle = `rgb(${40 + r() * 70 | 0},${30 + r() * 40 | 0},${70 + r() * 90 | 0})`; x.fill();
      x.lineWidth = 5; x.strokeStyle = '#bdb19a'; x.stroke();
    }
  }
  x.lineWidth = 7; x.strokeStyle = '#c2b69f';
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(cx, cx); x.lineTo(cx + Math.cos(a) * W * .44, cx + Math.sin(a) * W * .44); x.stroke(); }
  x.beginPath(); x.arc(cx, cx, W * .07, 0, Math.PI * 2); x.fillStyle = '#c2b69f'; x.fill();
  return { map: tex(c, { srgb: true, repeat: false }) };
}
// Gothic wall: limestone with tall lancets in each 6 m bay.
function gothicBay({ bay = 6, H = 30, windows = [{ y0: 4, y1: 14, w: 2.4 }, { y0: 18, y1: 28, w: 3.2 }], seed = 9, stone = [214, 204, 182], louvre = false }) {
  const ppm = 30, W = Math.round(bay * ppm), PH = Math.round(H * ppm), [c, x] = canvas(W, PH), [hc, h] = canvas(W, PH);
  noiseFill(x, W, PH, stone, 22, seed); h.fillStyle = '#900000'; h.fillRect(0, 0, W, PH);
  const r = rng(seed);
  for (let y = 0, row = 0; y < PH; y += .45 * ppm, row++) { x.fillStyle = 'rgba(80,72,60,.22)'; x.fillRect(0, y, W, 1); for (let bx = (row % 2) * .4 * ppm; bx < W; bx += (.7 + r() * .5) * ppm) x.fillRect(bx, y, 1, .45 * ppm); }
  for (const wdef of windows) {
    const x0 = W / 2 - wdef.w * ppm / 2, x1 = W / 2 + wdef.w * ppm / 2, yTop = PH - wdef.y1 * ppm, yBot = PH - wdef.y0 * ppm, ys = yTop + (x1 - x0) * .7;
    for (const [ctx, col, grow] of [[x, '#d8ccb2', 7], [h, '#d00000', 7]]) { pointedArch(ctx, x0 - grow, x1 + grow, yTop - grow, ys, yBot + grow); ctx.fillStyle = col; ctx.fill(); }
    pointedArch(x, x0, x1, yTop, ys, yBot); x.fillStyle = louvre ? '#3c3a36' : '#232832'; x.fill(); pointedArch(h, x0, x1, yTop, ys, yBot); h.fillStyle = '#100000'; h.fill();
    x.save(); pointedArch(x, x0, x1, yTop, ys, yBot); x.clip();
    if (louvre) { for (let y = yTop; y < yBot; y += 9) { x.fillStyle = 'rgba(150,140,120,.6)'; x.fillRect(x0, y, x1 - x0, 3); } }
    else { x.fillStyle = 'rgba(200,190,170,.8)'; x.fillRect((x0 + x1) / 2 - 2, yTop, 4, yBot - yTop); for (let y = ys; y < yBot; y += 18) x.fillRect(x0, y, x1 - x0, 1.5);
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${90 + r() * 120 | 0},${40 + r() * 60 | 0},${90 + r() * 110 | 0},.25)`; x.fillRect(x0 + r() * (x1 - x0), yTop + r() * (yBot - yTop), 6, 8); } }
    x.fillStyle = 'rgba(25,20,15,.4)'; x.fillRect(x0, yTop, 6, yBot - yTop); x.restore();
  }
  soot(x, W, PH, seed + 1, .2); grain(x, W, PH, 14, seed + 2);
  return withHeight({ map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2.6)) }, hc, .45 / bay);
}
// Notre-Dame west front between the towers' outer faces (40 m wide, 0..45 m).
function notreDameFront() {
  const ppm = 14, W = 40 * ppm, PH = 45 * ppm, [c, x] = canvas(W, PH), [hc, h] = canvas(W, PH);
  noiseFill(x, W, PH, [212, 202, 180], 22, 51); h.fillStyle = '#900000'; h.fillRect(0, 0, W, PH);
  const Y = m => PH - m * ppm, X = m => m * ppm;
  // Buttresses dividing the front in three.
  for (const bx of [0, 12.5, 26, 38.5]) { x.fillStyle = '#d9cdb2'; x.fillRect(X(bx), 0, X(1.5), PH); h.fillStyle = '#e00000'; h.fillRect(X(bx), 0, X(1.5), PH); x.fillStyle = 'rgba(40,34,26,.35)'; x.fillRect(X(bx + 1.5), 0, 4, PH); }
  // Three portals with stepped voussoirs and tympana.
  for (const [cx, w] of [[6.5, 8], [20, 10], [33.5, 8]]) {
    for (let k = 4; k >= 0; k--) {
      const ww = w - k * .7, x0 = X(cx - ww / 2), x1 = X(cx + ww / 2);
      pointedArch(x, x0, x1, Y(13 - k * .2), Y(13 - k * .2) + (x1 - x0) * .7, Y(0)); x.fillStyle = k % 2 ? '#cbbd9f' : '#b9aa8b'; x.fill();
      pointedArch(h, x0, x1, Y(13 - k * .2), Y(13 - k * .2) + (x1 - x0) * .7, Y(0)); h.fillStyle = `rgb(${200 - k * 30},0,0)`; h.fill();
    }
    x.fillStyle = '#2b2722'; x.fillRect(X(cx - w * .22), Y(5.5), X(w * .44), X(5.5)); // doors
    x.fillStyle = 'rgba(150,135,110,.9)'; x.fillRect(X(cx - w * .25), Y(7.5), X(w * .5), X(2));        // lintel frieze
  }
  // Gallery of Kings: 28 statues in niches.
  x.fillStyle = '#c8bb9d'; x.fillRect(0, Y(18.5), W, X(4)); h.fillStyle = '#c00000'; h.fillRect(0, Y(18.5), W, X(4));
  for (let i = 0; i < 28; i++) { const sx = X(1 + i * 1.36); x.fillStyle = '#4a4236'; x.fillRect(sx, Y(18.2), X(1), X(3.4)); x.fillStyle = '#b3a687'; x.fillRect(sx + X(.3), Y(17.9), X(.4), X(2.9)); x.beginPath(); x.arc(sx + X(.5), Y(17.75), X(.22), 0, Math.PI * 2); x.fill(); }
  // Rose window flanked by lancets.
  const rr = 6.5, rcx = X(20), rcy = Y(26);
  x.beginPath(); x.arc(rcx, rcy, X(rr + .8), 0, Math.PI * 2); x.fillStyle = '#d6c9ad'; x.fill(); h.beginPath(); h.arc(rcx, rcy, X(rr + .8), 0, Math.PI * 2); h.fillStyle = '#d00000'; h.fill();
  x.beginPath(); x.arc(rcx, rcy, X(rr), 0, Math.PI * 2); x.fillStyle = '#20263a'; x.fill(); h.beginPath(); h.arc(rcx, rcy, X(rr), 0, Math.PI * 2); h.fillStyle = '#200000'; h.fill();
  x.strokeStyle = '#c4b79d'; x.lineWidth = 3;
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(rcx + Math.cos(a) * X(1.2), rcy + Math.sin(a) * X(1.2)); x.lineTo(rcx + Math.cos(a) * X(rr), rcy + Math.sin(a) * X(rr)); x.stroke(); }
  for (const q of [.35, .7]) { x.beginPath(); x.arc(rcx, rcy, X(rr * q), 0, Math.PI * 2); x.stroke(); }
  for (const cx of [6.5, 33.5]) for (const o of [-1.6, 1.6]) { pointedArch(x, X(cx + o - .9), X(cx + o + .9), Y(31), Y(31) + X(1.8) * .7, Y(21)); x.fillStyle = '#232833'; x.fill(); }
  // Open gallery of tall colonnettes at the top.
  x.fillStyle = '#2c2a26'; x.fillRect(0, Y(44), W, X(8)); h.fillStyle = '#200000'; h.fillRect(0, Y(44), W, X(8));
  for (let bx = .3; bx < 40; bx += .9) { x.fillStyle = '#d3c6a9'; x.fillRect(X(bx), Y(44), X(.28), X(8)); h.fillStyle = '#e00000'; h.fillRect(X(bx), Y(44), X(.28), X(8)); }
  x.fillStyle = '#d6c9ad'; x.fillRect(0, Y(45), W, X(1)); x.fillRect(0, Y(36.4), W, X(.5));
  soot(x, W, PH, 52, .22); grain(x, W, PH, 14, 53);
  return withHeight({ map: tex(c, { srgb: true, repeat: false }), normalMap: tex(normalFrom(hc, 2.4), { repeat: false }) }, hc, .6 / 40, false);
}
// Steel for the London Eye.
const whiteSteel = () => new THREE.MeshStandardMaterial({ color: 0xe9ecee, roughness: .38, metalness: .55 });

// ------------------------------------------------------------ geometry helpers
// Mansard roof over a rectangle: steep lower slope, low upper slope, dormers on the river face.
function mansard(k, key, x0, x1, z0, z1, y0, hLow, hTop, inset = 1.3, dormer = null) {
  const a = [V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1)];
  const b = [V(x0 + inset, y0 + hLow, z0 + inset), V(x1 - inset, y0 + hLow, z0 + inset), V(x1 - inset, y0 + hLow, z1 - inset), V(x0 + inset, y0 + hLow, z1 - inset)];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const hx = Math.max(.3, (x1 - x0) / 2 - inset - hTop * 1.4), hz = Math.max(.3, (z1 - z0) / 2 - inset - hTop * 1.4), yt = y0 + hLow + hTop;
  const t = [V(cx - hx, yt, cz - hz), V(cx + hx, yt, cz - hz), V(cx + hx, yt, cz + hz), V(cx - hx, yt, cz + hz)];
  const uv = (p, n) => [(p.x + p.z) / 4, p.y / 4];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, out = V(a[i].x + a[j].x - 2 * cx, 0, a[i].z + a[j].z - 2 * cz);
    k.quad(key, a[i], a[j], b[j], b[i], [a[i], a[j], b[j], b[i]].map(p => uv(p)), out.clone().add(V(0, .2 * out.length(), 0)));
    k.quad(key, b[i], b[j], t[j], t[i], [b[i], b[j], t[j], t[i]].map(p => uv(p)), out.clone().add(V(0, 2 * out.length(), 0))); }
  k.quad(key, t[0], t[1], t[2], t[3], undefined, V(0, 1, 0));
  if (dormer) for (let z = z0 + dormer.every / 2; z < z1 - 1; z += dormer.every) {
    const dx = x0 + inset * .45, w = dormer.w ?? 1.4, hh = hLow * .55, y = y0 + hLow * .18;
    k.box(dormer.key, dx - .2, y, z - w / 2, dx + 1.6, y + hh, z + w / 2, metreUV(3, 3), 'ny');
    k.facePlane(dormer.glass, V(dx - .22, y + hh * .48, z), V(-1, 0, 0), w * .62, hh * .7);
    k.quad(key, V(dx - .25, y + hh, z - w / 2 - .15), V(dx - .25, y + hh, z + w / 2 + .15), V(dx + 1.6, y + hh + .9, z), V(dx + 1.6, y + hh + .9, z), undefined, V(-1, .4, 0));
  }
}
function gable(k, key, x0, x1, z0, z1, y0, ridge, alongZ = true) {
  const uv = (p) => [(alongZ ? p.z : p.x) / 4, (p.y + (alongZ ? p.x : p.z)) / 4];
  if (alongZ) { const m = (x0 + x1) / 2, A = V(x0, y0, z0), B = V(m, ridge, z0), C = V(x1, y0, z0), D = V(x0, y0, z1), E = V(m, ridge, z1), F = V(x1, y0, z1);
    k.quad(key, A, D, E, B, [A, D, E, B].map(uv), V(-1, 1, 0)); k.quad(key, C, B, E, F, [C, B, E, F].map(uv), V(1, 1, 0)); return [A, B, C, D, E, F]; }
  const m = (z0 + z1) / 2, A = V(x0, y0, z0), B = V(x0, ridge, m), C = V(x0, y0, z1), D = V(x1, y0, z0), E = V(x1, ridge, m), F = V(x1, y0, z1);
  k.quad(key, A, D, E, B, [A, D, E, B].map(uv), V(0, 1, -1)); k.quad(key, C, B, E, F, [C, B, E, F].map(uv), V(0, 1, 1)); return [A, B, C, D, E, F];
}
function triangle(k, key, a, b, c, out) { k.quad(key, a, b, c, c.clone(), [[0, 0], [1, 0], [.5, 1], [.5, 1]], out); }
function lathe(k, key, profile, x, y, z, seg = 24) { k.geometry(key, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg), T(x, y, z)); }
function cyl(k, key, geo, matrix, su = 4, sv = 4) {
  const p = geo.parameters, circ = 2 * Math.PI * Math.max(p.radiusTop ?? p.radius ?? 1, p.radiusBottom ?? 0) * ((p.thetaLength ?? Math.PI * 2) / (Math.PI * 2));
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ / su, uv.getY(i) * (p.height ?? 1) / sv);
  k.geometry(key, geo, matrix);
}
const STONE_KEYS = new Set(['facade', 'pavilion', 'stone', 'gallery', 'wall', 'aisle', 'tower', 'front', 'wing', 'rag', 'white', 'keep', 'order', 'drum', 'base']);
function finish(k, M, name, hazeColor, hazeDistance) {
  for (const m of Object.values(M)) if (!m.userData.noHaze) haze(m, hazeColor, hazeDistance);
  // Rain streaks, soiling patches and per-block tone on every stone surface.
  for (const [key, m] of Object.entries(M)) if (STONE_KEYS.has(key)) Weathering.stone(m, { streaks: .8, key: 'mon-' + key });
  for (const m of Object.values(M)) if (m.userData.relief) parallax(m, m.userData.relief.map, { scale: m.userData.relief.scale });
  const group = k.build(M, name);
  group.userData.dispose = () => { for (const m of Object.values(M)) { for (const key of ['map', 'normalMap']) m[key]?.dispose(); m.userData.relief?.map.dispose(); m.dispose(); } group.traverse(o => o.geometry?.dispose()); };
  return group;
}
const std = (o) => { const { relief, H, ...rest } = o; const m = new THREE.MeshStandardMaterial({ roughness: .9, ...rest }); if (relief) m.userData.relief = relief; return m; };

// =============================================================== PARIS ======
const PARIS_STONE = [224, 211, 186];
// Musée d'Orsay: the 1900 Beaux-Arts station on the left bank, ~175 m of river front.
export function makeOrsay({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const bayF = classicalBay({ bay: 6.4, seed: 61, stone: PARIS_STONE, floors: [{ h: 7, win: 'arch', ww: 3.4, wh: 5.2, rustic: true, cornice: .5 }, { h: 6, win: 'rect', ww: 2.2, wh: 3.4, ped: true, balcony: true }, { h: 5, win: 'rect', ww: 2.0, wh: 2.8 }, { h: 2.4, win: 'none', cornice: .7 }] });
  const pav = classicalBay({ bay: 5, seed: 62, stone: PARIS_STONE, floors: [{ h: 7, win: 'arch', ww: 2.8, wh: 5, rustic: true }, { h: 6, win: 'rect', ww: 2, wh: 3.4, ped: true, balcony: true }, { h: 5, win: 'rect', ww: 1.8, wh: 2.8 }, { h: 3, win: 'oculus', ww: 1.6, wh: 1.6 }, { h: 2, win: 'none', cornice: .7 }] });
  const roofT = metalRoof([112, 124, 134], 63), stoneT = ashlar(PARIS_STONE, 64), clock = stationClock();
  const M = {
    facade: std({ ...bayF, normalScale: new THREE.Vector2(1.2, 1.2) }), pavilion: std({ ...pav, normalScale: new THREE.Vector2(1.2, 1.2) }),
    stone: std({ ...stoneT }), roof: std({ ...roofT, roughness: .55, metalness: .45, color: 0xd0d6da }),
    glass: std({ color: 0x8fa3ae, roughness: .12, metalness: .85 }), iron: std({ color: 0x3e4447, roughness: .5, metalness: .6 }),
    clock: std({ ...clock, roughness: .5, alphaTest: .5, emissive: 0x6c6a60, emissiveMap: clock.map, emissiveIntensity: .35 }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }),
  };
  const k = new Kit(), L = 170, half = L / 2, H = bayF.H, PW = 26, PH = pav.H;
  // Main block between the pavilions.
  k.box('facade', 0, 0, -half + PW, 40, H, half - PW, metreUV(6.4, H), 'nypy');
  k.box('stone', -.4, H - .7, -half + PW, 40, H, half - PW, metreUV(4, 4), 'ny');
  // Glass and iron barrel vault of the former train shed rising behind the front.
  const vault = new THREE.CylinderGeometry(19, 19, L - 2 * PW, 28, 1, true, 0, Math.PI);
  k.geometry('glass', vault, M4().makeRotationX(Math.PI / 2).premultiply(M4().makeRotationZ(Math.PI / 2)).premultiply(T(26, H + 2, 0)));
  for (let z = -half + PW; z <= half - PW; z += 6.4) for (let i = 0; i < 14; i++) { const a0 = i / 14 * Math.PI, a1 = (i + 1) / 14 * Math.PI; k.beam('iron', V(26 - 19 * Math.cos(a0), H + 2 + 19 * Math.sin(a0), z), V(26 - 19 * Math.cos(a1), H + 2 + 19 * Math.sin(a1), z), .35); }
  k.box('stone', 6, H, -half + PW, 46, H + 2, half - PW, metreUV(4, 4), 'ny');
  mansard(k, 'roof', -.6, 6.5, -half + PW, half - PW, H, 4, .4, 2.2, { every: 6.4, key: 'stone', glass: 'glass' });
  // Corner pavilions with the two great clocks facing the Seine.
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -half : half - PW, z1 = z0 + PW;
    k.box('pavilion', -1.5, 0, z0, 34, PH, z1, metreUV(5, PH), 'ny');
    const cz = (z0 + z1) / 2;
    // Attic storey of the pavilion carrying the great clock arch.
    k.box('stone', -1.5, PH, z0, 34, PH + 9, z1, metreUV(4, 4), 'ny');
    // Great arched window frame and clock face.
    k.box('stone', -2.4, PH - 1, cz - 9, -1.4, PH + 10, cz + 9, metreUV(4, 4), 'ny');
    k.facePlane('clock', V(-2.45, PH + 3.6, cz), V(-1, 0, 0), 11, 11);
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI, r = 9.6; k.beam('stone', V(-2.5, PH + 3.6 + r * Math.sin(a), cz + r * Math.cos(a)), V(-2.5, PH + 3.6 + r * Math.sin(a + Math.PI / 18), cz + r * Math.cos(a + Math.PI / 18)), 1.1); }
    k.box('gold', -2.9, PH + 3.6 + 9.6, cz - .5, -2.3, PH + 3.6 + 11.2, cz + .5);
    // Steep pavilion roof with crest.
    mansard(k, 'roof', -1.8, 34.3, z0 - .3, z1 + .3, PH + 9, 6, 3, 2.4, null);
    k.box('gold', 14, PH + 18, cz - 4, 18, PH + 18.6, cz + 4);
    for (const dz of [-1, 1]) k.box('stone', -2.6, PH, cz + dz * 12 - 1.3, 1, PH + 10.5, cz + dz * 12 + 1.3, metreUV(4, 4), 'ny');
  }
  const group = finish(k, M, "Musée d'Orsay", hazeColor, hazeDistance);
  return group;
}
// Louvre: the Grande Galerie along the Seine ending in the Pavillon de Flore.
export function makeLouvre({ hazeColor = 0xb3c2d1, hazeDistance = 1300, length = 300 } = {}) {
  const gal = classicalBay({ bay: 5.2, seed: 71, stone: [226, 214, 190], floors: [{ h: 6.5, win: 'arch', ww: 2.3, wh: 4.6, rustic: true }, { h: 1.2, win: 'none', cornice: .3 }, { h: 7.5, win: 'arch', ww: 2.2, wh: 5, ped: true }, { h: 4, win: 'oculus', ww: 1.4, wh: 1.4 }, { h: 1.8, win: 'none', cornice: .7 }] });
  const pav = classicalBay({ bay: 4.6, seed: 72, stone: [228, 216, 192], floors: [{ h: 7, win: 'arch', ww: 2.2, wh: 4.8, rustic: true }, { h: 7, win: 'rect', ww: 1.9, wh: 4, ped: true, balcony: true }, { h: 6, win: 'rect', ww: 1.8, wh: 3.4, ped: true }, { h: 2.6, win: 'none', cornice: .8 }] });
  const roofT = metalRoof([96, 106, 118], 73), stoneT = ashlar([226, 214, 190], 74);
  const M = {
    gallery: std({ ...gal, normalScale: new THREE.Vector2(1.2, 1.2) }), pavilion: std({ ...pav, normalScale: new THREE.Vector2(1.3, 1.3) }),
    stone: std({ ...stoneT }), roof: std({ ...roofT, roughness: .5, metalness: .5, color: 0xc4ccd2 }),
    glass: std({ color: 0x2c3338, roughness: .15, metalness: .7 }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }),
  };
  const k = new Kit(), H = gal.H, half = length / 2, PW = 34, PH = pav.H;
  k.box('gallery', 0, 0, -half, 26, H, half - PW, metreUV(5.2, H), 'nypy');
  mansard(k, 'roof', -.5, 26.5, -half, half - PW, H, 4.5, 1, 2.4, { every: 10.4, key: 'stone', glass: 'glass' });
  // Projecting middle pavilion (Pavillon des Sessions / Lesdiguières).
  for (const zc of [-half * .35, half * .25]) {
    k.box('pavilion', -1.4, 0, zc - 12, 28, PH, zc + 12, metreUV(4.6, PH), 'ny');
    mansard(k, 'roof', -1.7, 28.3, zc - 12.3, zc + 12.3, PH, 7, 2.5, 1.6, null);
    triangle(k, 'stone', V(-1.6, PH - 2.6, zc - 9), V(-1.6, PH - 2.6, zc + 9), V(-1.6, PH + 2.2, zc), V(-1, 0, 0));
  }
  // Pavillon de Flore at the downstream end: tall square dome and sculpted pediment.
  const z0 = half - PW;
  k.box('pavilion', -2.5, 0, z0, 36, PH + 3, half, metreUV(4.6, PH + 3), 'ny');
  mansard(k, 'roof', -2.8, 36.3, z0 - .3, half + .3, PH + 3, 12, 6, 3.2, null);
  triangle(k, 'stone', V(-2.7, PH, z0 + 5), V(-2.7, PH, half - 5), V(-2.7, PH + 6, (z0 + half) / 2), V(-1, 0, 0));
  for (const dz of [-1, 1]) k.box('gold', 14, PH + 21, (z0 + half) / 2 + dz * 6 - .3, 22, PH + 21.4, (z0 + half) / 2 + dz * 6 + .3);
  // Chimney stacks on the gallery roof.
  for (let z = -half + 20; z < z0 - 10; z += 31.2) for (const x of [8, 18]) k.box('stone', x - .7, H + 3, z - 1.6, x + .7, H + 8, z + 1.6, metreUV(4, 4), 'ny');
  return finish(k, M, 'Louvre', hazeColor, hazeDistance);
}
// Notre-Dame de Paris, south flank to the river, west front facing upstream (-z).
export function makeNotreDame({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const wall = gothicBay({ bay: 6, H: 33, windows: [{ y0: 4, y1: 14, w: 2.6 }, { y0: 21, y1: 31, w: 3.4 }], seed: 81 });
  const aisle = gothicBay({ bay: 6, H: 14, windows: [{ y0: 3, y1: 12, w: 3 }], seed: 82 });
  const towerT = gothicBay({ bay: 15, H: 24, windows: [{ y0: 2, y1: 21, w: 2.6 }], seed: 83, louvre: true });
  const front = notreDameFront(), rose = roseWindow(), stoneT = ashlar([214, 204, 182], 84, .45), lead = metalRoof([108, 118, 128], 85);
  const M = {
    wall: std({ ...wall, normalScale: new THREE.Vector2(1.3, 1.3) }), aisle: std({ ...aisle }), tower: std({ ...towerT, normalScale: new THREE.Vector2(1.3, 1.3) }),
    front: std({ ...front, normalScale: new THREE.Vector2(1.4, 1.4) }), rose: std({ ...rose, alphaTest: .5, roughness: .6 }),
    stone: std({ ...stoneT }), lead: std({ ...lead, roughness: .5, metalness: .4, color: 0xb6c0c8 }), gold: std({ color: 0xc9a14a, roughness: .35, metalness: 1 }),
  };
  const k = new Kit(), s = metreUV(4, 4);
  const zW = -64, zE = 50, nave0 = 14, nave1 = 26;
  // Aisles (two each side merged) and nave.
  k.box('aisle', 2, 0, zW + 14, 38, 14, zE, metreUV(6, 14), 'nypy');
  gable(k, 'lead', 1.6, 14, zW + 14, zE, 14, 19); gable(k, 'lead', 26, 38.4, zW + 14, zE, 14, 19);
  k.box('wall', nave0, 0, zW + 14, nave1, 33, zE, metreUV(6, 33), 'nypy');
  gable(k, 'lead', nave0 - .5, nave1 + .5, zW + 14, zE, 33, 43);
  // Transept with the south rose facing the river.
  k.box('wall', -3, 0, -7, 43, 33, 7, metreUV(6, 33), 'ny');
  gable(k, 'lead', -3.4, 43.4, -7, 7, 33, 43, false);
  triangle(k, 'stone', V(-3.05, 33, -7), V(-3.05, 33, 7), V(-3.05, 43, 0), V(-1, 0, 0));
  triangle(k, 'stone', V(43.05, 33, -7), V(43.05, 33, 7), V(43.05, 43, 0), V(1, 0, 0));
  k.facePlane('rose', V(-3.1, 24, 0), V(-1, 0, 0), 13, 13);
  k.facePlane('rose', V(43.1, 24, 0), V(1, 0, 0), 13, 13);
  // Apse: half-round chevet with conical lead roof.
  cyl(k, 'wall', new THREE.CylinderGeometry(6, 6, 33, 16, 1, true, 0, Math.PI), T(20, 16.5, zE), 6, 33);
  cyl(k, 'aisle', new THREE.CylinderGeometry(18, 18, 14, 20, 1, true, 0, Math.PI), T(20, 7, zE), 6, 14);
  k.geometry('lead', new THREE.ConeGeometry(6.4, 10, 16, 1, true, 0, Math.PI), T(20, 38, zE));
  k.geometry('lead', new THREE.ConeGeometry(18.4, 5, 20, 1, true, 0, Math.PI), T(20, 16.5, zE));
  // Flying buttresses with pinnacled piers, along the river side and around the apse.
  for (let z = zW + 17; z < zE; z += 6) {
    if (Math.abs(z) < 8) continue;
    for (const side of [-1, 1]) {
      const px = side < 0 ? 0 : 40, inner = side < 0 ? nave0 : nave1;
      k.box('stone', px - .9, 0, z - .9, px + .9, 20, z + .9, s, 'ny');
      k.frustum('stone', px, z, 20, 24, .7, .05, s);
      k.beam('stone', V(px, 18.5, z), V(inner, 27, z), .7);
      k.beam('stone', V(px + side * -6, 15, z), V(inner, 23, z), .5);
    }
  }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI, px = 20 + 22 * Math.cos(a), pz = zE + 22 * Math.sin(a);
    k.box('stone', px - .8, 0, pz - .8, px + .8, 19, pz + .8, s, 'ny'); k.frustum('stone', px, pz, 19, 23, .6, .05, s);
    k.beam('stone', V(px, 17.5, pz), V(20 + 6 * Math.cos(a), 27, zE + 6 * Math.sin(a)), .6); }
  // West front and the two towers.
  k.box('front', 0, 0, zW, 40, 45, zW + 14, (p, n) => n.z < -.5 ? [p.x / 40, p.y / 45] : [(p.z - zW) / 14 * .35, p.y / 45], 'ny');
  for (const [x0, x1] of [[0, 15], [25, 40]]) {
    k.box('tower', x0, 45, zW, x1, 69, zW + 14, metreUV(15, 24, -x0, -45), 'ny');
    k.box('stone', x0 - .4, 68.4, zW - .4, x1 + .4, 69.4, zW + 14.4, s);
    for (const [cx, cz] of [[x0, zW], [x1, zW], [x0, zW + 14], [x1, zW + 14]]) k.frustum('stone', cx, cz, 69.4, 72, .5, .05, s);
  }
  k.box('stone', 15, 45, zW, 25, 47, zW + 2, s);
  // The spire over the crossing (2024 reconstruction), lead with gilded cockerel.
  k.geometry('lead', new THREE.CylinderGeometry(2.4, 3.6, 10, 8, 1, false), T(20, 48, 0));
  k.geometry('lead', new THREE.ConeGeometry(2.6, 43, 8, 1, true), T(20, 74.5, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.beam('gold', V(20 + 2.6 * Math.cos(a), 53, 2.6 * Math.sin(a)), V(20, 95.5, 0), .12); }
  k.geometry('gold', new THREE.SphereGeometry(.6, 10, 6), T(20, 96.2, 0));
  for (const [cx, cz] of [[14, -7], [26, -7], [14, 7], [26, 7]]) k.frustum('stone', cx, cz, 33, 39, .7, .05, s);
  return finish(k, M, 'Notre-Dame', hazeColor, hazeDistance);
}
// Palais de Chaillot at the Trocadéro: two curved wings and pavilions above the gardens.
export function makePalaisChaillot({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const wing = classicalBay({ bay: 4.2, seed: 91, stone: [232, 222, 200], pilaster: true, floors: [{ h: 7, win: 'rect', ww: 2.2, wh: 4.5, rustic: true }, { h: 10, win: 'tall', ww: 2.4, wh: 8 }, { h: 3, win: 'none', cornice: .8 }] });
  const stoneT = ashlar([232, 222, 200], 92);
  const M = { wing: std({ ...wing, normalScale: new THREE.Vector2(1.2, 1.2) }), stone: std({ ...stoneT }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }),
    grass: std({ color: 0x5f7f43, roughness: 1 }), path: std({ color: 0xcdbfa3, roughness: .95 }), pool: std({ color: 0x7d97a6, roughness: .08, metalness: .8 }) };
  const k = new Kit(), H = wing.H, hy = 24;
  // Gardens descending to the river with the long basin.
  k.box('grass', 0, -.2, -70, 120, 0, 70, metreUV(8, 8), 'ny');
  k.box('pool', 4, 0, -8, 18, .25, 8, metreUV(8, 8), 'ny');
  k.box('path', 0, 0, -12, 4, .1, 12, metreUV(8, 8), 'ny');
  // The Chaillot hill: a terraced stone retaining wall with the gardens on top.
  k.box('stone', 20, 0, -110, 190, hy, 110, metreUV(4, 4), 'ny');
  k.quad('grass', V(20.5, hy + .06, 110), V(20.5, hy + .06, -110), V(190, hy + .06, -110), V(190, hy + .06, 110), [[0, 0], [27, 0], [27, 21], [0, 21]], V(0, 1, 0));
  // Terrace and the two curved wings, concave toward the river (they embrace the view of the Eiffel Tower).
  k.box('stone', 80, hy, -24, 112, hy + 8, 24, metreUV(4, 4), 'ny');
  const R = 150, cx = -60;
  for (const sgn of [-1, 1]) {
    const a0 = sgn * .14, a1 = sgn * .62, n = 22;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
      const p0 = V(cx + R * Math.cos(t0), hy, R * Math.sin(t0)), p1 = V(cx + R * Math.cos(t1), hy, R * Math.sin(t1));
      const len = p0.distanceTo(p1), out = V(Math.cos((t0 + t1) / 2), 0, Math.sin((t0 + t1) / 2));
      const u0 = i * len / 4.2, u1 = (i + 1) * len / 4.2;
      k.quad('wing', p0, p1, p1.clone().setY(hy + H), p0.clone().setY(hy + H), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], out.clone().negate());
      const q0 = V(cx + (R + 18) * Math.cos(t0), hy, (R + 18) * Math.sin(t0)), q1 = V(cx + (R + 18) * Math.cos(t1), hy, (R + 18) * Math.sin(t1));
      k.quad('stone', p0.clone().setY(hy + H), p1.clone().setY(hy + H), q1.clone().setY(hy + H), q0.clone().setY(hy + H), undefined, V(0, 1, 0));
      k.quad('wing', q0, q1, q1.clone().setY(hy + H), q0.clone().setY(hy + H), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], out);
    }
    // Pavilion at the inner end of each wing, framing the esplanade.
    const ex = cx + R * Math.cos(a0), ez = R * Math.sin(a0);
    k.box('wing', ex - 2, hy, ez - 14, ex + 28, hy + H + 4, ez + 14, metreUV(4.2, H + 4, 0, -hy), 'ny');
    k.box('stone', ex - 2.6, hy + H + 4, ez - 14.6, ex + 28.6, hy + H + 5.2, ez + 14.6, metreUV(4, 4));
    k.box('gold', ex - 2.3, hy + H - 5, ez - 4, ex - 2, hy + H + 2, ez + 4);
  }
  return finish(k, M, 'Palais de Chaillot', hazeColor, hazeDistance);
}

// ============================================================== LONDON ======
const PORTLAND = [226, 222, 210];
// The London Eye: 120 m rim, 32 capsules, cantilevered from an A-frame on the South Bank.
// Built in its own frame: wheel in the x-y plane, hub at the origin's x, ground y = 0.
export function makeLondonEye({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const M = { steel: whiteSteel(), cable: std({ color: 0xcfd4d8, roughness: .4, metalness: .6 }), glass: std({ color: 0xb8c8d2, roughness: .06, metalness: .9 }),
    capsuleFrame: std({ color: 0xf2f3f3, roughness: .35, metalness: .5 }), base: std({ ...ashlar([180, 178, 172], 101) }) };
  const k = new Kit(), R = 60, hubY = 75;
  const ring = (r, t, seg = 96) => { for (let i = 0; i < seg; i++) { const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2; k.beam('steel', V(r * Math.cos(a0), hubY + r * Math.sin(a0), 0), V(r * Math.cos(a1), hubY + r * Math.sin(a1), 0), t); } };
  // Tubular rim: two chords of a triangular truss.
  for (const dz of [-2.2, 2.2]) { for (let i = 0; i < 96; i++) { const a0 = i / 96 * Math.PI * 2, a1 = (i + 1) / 96 * Math.PI * 2; k.beam('steel', V(R * Math.cos(a0), hubY + R * Math.sin(a0), dz), V(R * Math.cos(a1), hubY + R * Math.sin(a1), dz), .9); } }
  ring(R - 3.2, .7);
  for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); k.beam('steel', V(R * c, hubY + R * sn, -2.2), V((R - 3.2) * c, hubY + (R - 3.2) * sn, 0), .3); k.beam('steel', V(R * c, hubY + R * sn, 2.2), V((R - 3.2) * c, hubY + (R - 3.2) * sn, 0), .3); }
  // Cable spokes to the hub, alternating faces.
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; k.beam('cable', V(0, hubY, i % 2 ? 5 : -5), V((R - 3.2) * Math.cos(a), hubY + (R - 3.2) * Math.sin(a), 0), .12); }
  k.geometry('steel', new THREE.CylinderGeometry(3.2, 3.2, 12, 20), M4().makeRotationX(Math.PI / 2).premultiply(T(0, hubY, 0)));
  // Capsules on the outside of the rim.
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2, cx = (R + 2.6) * Math.cos(a), cy = hubY + (R + 2.6) * Math.sin(a);
    k.geometry('glass', new THREE.SphereGeometry(1, 16, 10), M4().makeScale(2.2, 1.9, 4.2).premultiply(T(cx, cy, 0)));
    k.geometry('capsuleFrame', new THREE.CylinderGeometry(2.25, 2.25, .3, 16), M4().makeRotationX(Math.PI / 2).premultiply(M4().makeScale(1, .95, 1)).premultiply(T(cx, cy, 0)));
    k.geometry('capsuleFrame', new THREE.CylinderGeometry(1.6, 1.6, 8.2, 12, 1, true), M4().makeRotationX(Math.PI / 2).premultiply(M4().makeScale(1, .25, 1)).premultiply(T(cx, cy - 1.7, 0)));
  }
  // A-frame legs (on the land side) and back-stay cables.
  for (const dz of [-1, 1]) k.beam('steel', V(32, 0, dz * 38), V(0, hubY, dz * 6), 3.4);
  for (const dz of [-1, 1]) k.beam('steel', V(32, 0, dz * 38), V(32, 0, 0), 1.5);
  for (const dz of [-.3, .3]) k.beam('cable', V(0, hubY, dz * 20), V(80, 0, dz * 60), .25);
  k.box('base', 26, -1, -42, 38, 2, 42, metreUV(4, 4), 'ny');
  k.box('base', -6, -1, -6, 6, 2, 6, metreUV(4, 4), 'ny');
  return finish(k, M, 'London Eye', hazeColor, hazeDistance);
}
// The Tower of London: curtain wall with drum towers on the river and the White Tower behind.
export function makeTowerOfLondon({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const rag = ragstone(111), white = ashlar([222, 216, 200], 112, .4), lead = metalRoof([96, 102, 108], 113);
  const keep = classicalBay({ bay: 6, seed: 114, stone: [218, 211, 194], pilaster: true, floors: [{ h: 6, win: 'none', cornice: 0 }, { h: 7, win: 'arch', ww: 1.1, wh: 2.6, cornice: 0 }, { h: 7, win: 'arch', ww: 1.4, wh: 3, cornice: 0 }, { h: 7, win: 'arch', ww: 1.4, wh: 3, cornice: .3 }] });
  const M = { rag: std({ ...rag, normalScale: new THREE.Vector2(1.4, 1.4) }), white: std({ ...white }), keep: std({ ...keep, normalScale: new THREE.Vector2(1.2, 1.2) }),
    lead: std({ ...lead, roughness: .5, metalness: .45, color: 0xb4bcc2 }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }), grass: std({ color: 0x5a7a3e, roughness: 1 }) };
  const k = new Kit(), s = metreUV(4, 4);
  const crenel = (key, x0, x1, z0, z1, y) => { const along = Math.abs(z1 - z0) > Math.abs(x1 - x0);
    const n = Math.floor((along ? z1 - z0 : x1 - x0) / 1.6);
    for (let i = 0; i < n; i += 2) { const a = (along ? z0 : x0) + i * 1.6; along ? k.box(key, x0, y, a, x1, y + 1.3, a + .9, s, 'ny') : k.box(key, a, y, z0, a + .9, y + 1.3, z1, s, 'ny'); } };
  // Wharf and outer curtain wall along the river.
  k.box('white', 0, -.4, -100, 6, .2, 100, s, 'ny');
  k.box('rag', 6, 0, -95, 9, 11, 95, s, 'ny'); crenel('rag', 6, 9, -95, 95, 11);
  for (const z of [-95, -48, 0, 48, 95]) { cyl(k, 'rag', new THREE.CylinderGeometry(7, 7.6, 15, 20, 1, true), T(9, 7.5, z)); k.geometry('rag', new THREE.CylinderGeometry(7, 7, .6, 20), T(9, 15, z));
    for (let i = 0; i < 12; i += 2) { const a = i / 12 * Math.PI * 2; k.box('rag', 9 + 6.4 * Math.cos(a) - .5, 15, z + 6.4 * Math.sin(a) - .5, 9 + 6.4 * Math.cos(a) + .5, 16.3, z + 6.4 * Math.sin(a) + .5, s, 'ny'); } }
  // Traitors' Gate arch under St Thomas's Tower.
  k.box('rag', 5, 0, -12, 18, 16, 12, s, 'ny'); k.facePlane('lead', V(4.95, 4.5, 0), V(-1, 0, 0), 9, 7);
  gable(k, 'lead', 5, 18, -12, 12, 16, 20, true);
  // Moat (now lawn) and the inner wall.
  k.box('grass', 9, -.6, -95, 24, -.1, 95, s, 'ny');
  k.box('rag', 24, 0, -80, 28, 18, 80, s, 'ny'); crenel('rag', 24, 28, -80, 80, 18);
  for (const z of [-80, -26, 26, 80]) { cyl(k, 'rag', new THREE.CylinderGeometry(6, 6.4, 22, 18, 1, true), T(28, 11, z)); k.geometry('lead', new THREE.ConeGeometry(6.4, 4, 18), T(28, 24, z)); }
  // The White Tower: four storeys, corner turrets with ogee lead cupolas and vanes.
  const x0 = 50, x1 = 86, z0 = -16, z1 = 16, H = 27;
  k.box('keep', x0, 0, z0, x1, H, z1, metreUV(6, H), 'ny');
  for (const x of [x0, x1]) for (const z of [z0, z1]) { k.box('keep', x - 2.2, 0, z - 2.2, x + 2.2, H + 6, z + 2.2, metreUV(6, H), 'ny'); }
  for (let z = z0 + 3; z < z1; z += 6) k.box('white', x0 - .6, 0, z - .8, x0, H, z + .8, s, 'nypy'); // pilaster buttresses
  crenel('white', x0 - .3, x0 + .5, z0, z1, H); crenel('white', x0, x1, z0 - .3, z0 + .5, H);
  const ogee = [[0, 0], [2.8, 0], [3.1, .8], [2.6, 2.2], [1.4, 3.6], [.5, 5.2], [.15, 6.6], [0, 7]];
  for (const x of [x0, x1]) for (const z of [z0, z1]) { lathe(k, 'lead', ogee, x, H + 6, z, 16); k.beam('gold', V(x, H + 13, z), V(x, H + 15.5, z), .14); k.box('gold', x - .05, H + 14.6, z - .8, x + .05, H + 15.3, z + .8); }
  return finish(k, M, 'Tower of London', hazeColor, hazeDistance);
}
// St Paul's Cathedral: Portland stone, two-storey order, drum colonnade, lead dome and lantern.
export function makeStPauls({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const order = classicalBay({ bay: 5, seed: 121, stone: PORTLAND, floors: [{ h: 13, win: 'arch', ww: 2.2, wh: 6, ped: false }, { h: 2.5, win: 'none', cornice: .9 }, { h: 11, win: 'rect', ww: 1.8, wh: 4.6, ped: true }, { h: 2.5, win: 'none', cornice: .9 }] });
  const drum = classicalBay({ bay: 3.4, seed: 122, stone: PORTLAND, floors: [{ h: 14, win: 'arch', ww: 1.4, wh: 7 }, { h: 2, win: 'none', cornice: .8 }, { h: 8, win: 'rect', ww: 1.2, wh: 3.4 }, { h: 1.4, win: 'none', cornice: .6 }] });
  const lead = metalRoof([92, 98, 104], 123), stoneT = ashlar(PORTLAND, 124);
  const M = { order: std({ ...order, normalScale: new THREE.Vector2(1.3, 1.3) }), drum: std({ ...drum, normalScale: new THREE.Vector2(1.3, 1.3) }), stone: std({ ...stoneT }),
    lead: std({ ...lead, roughness: .45, metalness: .5, color: 0x8a939a }), gold: std({ color: 0xd8ae55, roughness: .25, metalness: 1 }) };
  const k = new Kit(), s = metreUV(4, 4), H = order.H;
  k.box('order', 0, 0, -75, 36, H, 75, metreUV(5, H), 'ny'); gable(k, 'lead', -.4, 36.4, -75, 75, H, H + 7);
  k.box('order', -25, 0, -12, 61, H, 12, metreUV(5, H), 'ny'); gable(k, 'lead', -25.4, 61.4, -12, 12, H, H + 7, false);
  // West front towers.
  for (const x of [-4, 30]) { k.box('order', x, 0, -88, x + 10, H + 10, -75, metreUV(5, H), 'ny');
    k.geometry('stone', new THREE.CylinderGeometry(3.8, 4.4, 14, 16), T(x + 5, H + 17, -81.5)); lathe(k, 'lead', [[0, 0], [4, 0], [3, 3], [1.2, 6], [.3, 9], [0, 10]], x + 5, H + 24, -81.5, 16); k.geometry('gold', new THREE.SphereGeometry(.7, 10, 6), T(x + 5, H + 34.6, -81.5)); }
  k.box('order', 6, 0, -86, 30, H, -75, metreUV(5, H), 'ny');
  triangle(k, 'stone', V(5.5, H, -86.1), V(30.5, H, -86.1), V(18, H + 7, -86.1), V(0, 0, -1));
  // Drum with peristyle of 32 columns, stone gallery, attic, dome, lantern, ball and cross.
  const cx = 18, cz = 0, y0 = H + 2;
  k.geometry('stone', new THREE.CylinderGeometry(22, 22, 2, 40), T(cx, y0 - 1, cz));
  cyl(k, 'drum', new THREE.CylinderGeometry(16.5, 16.5, 26, 40, 1, true), T(cx, y0 + 13, cz), 3.4, 26);
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; k.geometry('stone', new THREE.CylinderGeometry(.75, .85, 14, 10), T(cx + 20 * Math.cos(a), y0 + 7, cz + 20 * Math.sin(a))); }
  k.geometry('stone', new THREE.CylinderGeometry(21.4, 21.4, 2.2, 40), T(cx, y0 + 15, cz));
  cyl(k, 'stone', new THREE.CylinderGeometry(16, 16, 9, 40, 1, true), T(cx, y0 + 30.5, cz));
  const dome = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; dome.push([16.2 * Math.cos(a) * (1 - .08 * Math.sin(a)), 21 * Math.sin(a)]); }
  lathe(k, 'lead', dome, cx, y0 + 35, cz, 40);
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; const pts = dome.slice(0, 13).map(([r, h]) => V(cx + (r + .12) * Math.cos(a), y0 + 35 + h, cz + (r + .12) * Math.sin(a))); for (let j = 0; j < pts.length - 1; j++) k.beam('lead', pts[j], pts[j + 1], .35); }
  k.geometry('stone', new THREE.CylinderGeometry(3, 3.4, 10, 16), T(cx, y0 + 60, cz));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.geometry('stone', new THREE.CylinderGeometry(.4, .4, 8, 6), T(cx + 3.9 * Math.cos(a), y0 + 60, cz + 3.9 * Math.sin(a))); }
  lathe(k, 'lead', [[0, 0], [3.6, 0], [2.6, 2], [1, 4], [0, 4.6]], cx, y0 + 65, cz, 16);
  k.geometry('gold', new THREE.SphereGeometry(1.5, 16, 10), T(cx, y0 + 71, cz));
  k.beam('gold', V(cx, y0 + 72.4, cz), V(cx, y0 + 77, cz), .5); k.beam('gold', V(cx, y0 + 75.4, cz - 1.5), V(cx, y0 + 75.4, cz + 1.5), .45);
  return finish(k, M, "St Paul's Cathedral", hazeColor, hazeDistance);
}
// The Shard: eight inclined glass shards that do not meet at the top (310 m).
export function makeShard({ hazeColor = 0xa9b0b1, hazeDistance = 1600 } = {}) {
  const cw = curtainWall();
  const glass = std({ ...cw, roughness: .12, metalness: .75, envMapIntensity: 1.6, color: 0xdfe8ee });
  const M = { glass, steel: std({ color: 0x6f777d, roughness: .5, metalness: .6 }) };
  const k = new Kit(), Hs = [310, 296, 304, 288, 306, 292, 300, 284];
  // Footprint: an irregular octagon (each pair of shards forms one face of a skewed pyramid).
  const base = [[-28, -22], [0, -32], [28, -22], [34, 0], [26, 24], [0, 30], [-26, 22], [-34, 0]];
  const apex = V(0, 312, 0);
  for (let i = 0; i < 8; i++) {
    const [ax, az] = base[i], [bx, bz] = base[(i + 1) % 8];
    const A = V(ax, 0, az), B = V(bx, 0, bz), h = Hs[i];
    const f = h / 312, At = A.clone().lerp(apex, f), Bt = B.clone().lerp(apex, f);
    // Each shard leans out a little from its neighbours: offset along the face normal.
    const out = V((ax + bx) / 2, 0, (az + bz) / 2).normalize();
    const lean = (y) => out.clone().multiplyScalar(.6 + 2.2 * y / 312);
    const P = [A.clone().add(lean(0)), B.clone().add(lean(0)), Bt.clone().add(lean(h)), At.clone().add(lean(h))];
    const w = A.distanceTo(B);
    k.quad('glass', P[0], P[1], P[2], P[3], [[0, 0], [w / 9, 0], [w * (1 - f) / 9, h / 14.4], [0, h / 14.4]], out);
    // Open steel spire lattice above the glass.
    k.beam('steel', P[3], apex.clone().add(V(0, 0, 0)), .5);
  }
  for (let y = 250; y < 310; y += 6) { const f = y / 312; for (let i = 0; i < 8; i++) { const [ax, az] = base[i], [bx, bz] = base[(i + 1) % 8]; k.beam('steel', V(ax, 0, az).lerp(apex, f), V(bx, 0, bz).lerp(apex, f), .25); } }
  return finish(k, M, 'The Shard', hazeColor, hazeDistance);
}

// ============================================================ EXTRA ======
// Brick: running bond in a light mortar (Bankside and Battersea power stations).
function brick(rgb = [128, 72, 52], seed = 31) {
  const W = 256, ppm = W / 2, [c, x] = canvas(W, W), [hc, h] = canvas(W, W), r = rng(seed);
  x.fillStyle = 'rgb(118,108,96)'; x.fillRect(0, 0, W, W); h.fillStyle = '#500000'; h.fillRect(0, 0, W, W);
  const ch = .075 * ppm, bl = .225 * ppm;
  for (let y = 0, row = 0; y < W; y += ch, row++) for (let bx = (row % 2) * bl / 2 - bl; bx < W; bx += bl) {
    const v = .82 + r() * .3, burnt = r() < .12 ? .7 : 1;
    x.fillStyle = `rgb(${rgb[0] * v * burnt | 0},${rgb[1] * v * burnt | 0},${rgb[2] * v * burnt | 0})`; x.fillRect(bx + 1, y + 1, bl - 1.5, ch - 1.5);
    h.fillStyle = '#d00000'; h.fillRect(bx + 1, y + 1, bl - 1.5, ch - 1.5);
  }
  soot(x, W, W, seed + 1, .16); grain(x, W, W, 10, seed + 2);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.4)) };
}
// One full-height bay of a brick industrial facade with recessed panels / slit windows.
function brickBay({ bay = 8, H = 35, rgb = [128, 74, 54], seed = 33, ppm = 22, panels = [], floors = 3.6 }) {
  const W = Math.round(bay * ppm), PH = Math.round(H * ppm), [c, x] = canvas(W, PH), [hc, h] = canvas(W, PH), r = rng(seed);
  noiseFill(x, W, PH, rgb, 26, seed); h.fillStyle = '#a00000'; h.fillRect(0, 0, W, PH);
  for (let y = 0; y < PH; y += .3 * ppm) { x.fillStyle = `rgba(150,138,122,${.16 + r() * .08})`; x.fillRect(0, y, W, 1); }
  const X = (m) => m * ppm, Y = (m) => PH - m * ppm;
  for (const p of panels) {
    x.fillStyle = `rgba(${rgb[0] * .55 | 0},${rgb[1] * .5 | 0},${rgb[2] * .5 | 0},1)`; x.fillRect(X(p.x0), Y(p.y1), X(p.x1 - p.x0), X(p.y1 - p.y0));
    h.fillStyle = p.glass ? '#200000' : '#600000'; h.fillRect(X(p.x0), Y(p.y1), X(p.x1 - p.x0), X(p.y1 - p.y0));
    if (p.glass) {
      const gx0 = X(p.x0 + .15), gw = X(p.x1 - p.x0 - .3);
      x.fillStyle = '#2b3338'; x.fillRect(gx0, Y(p.y1 - .15), gw, X(p.y1 - p.y0 - .3));
      x.fillStyle = 'rgba(160,175,185,.25)'; x.fillRect(gx0, Y(p.y1 - .15), gw * .35, X(p.y1 - p.y0 - .3));
      x.fillStyle = '#4b4e4f'; for (let y = p.y0 + floors; y < p.y1; y += floors) x.fillRect(gx0, Y(y), gw, 2);
    }
    // Light catching the reveal edge.
    x.fillStyle = 'rgba(255,230,200,.18)'; x.fillRect(X(p.x0) - 2, Y(p.y1), 2, X(p.y1 - p.y0));
  }
  soot(x, W, PH, seed + 3, .2); grain(x, W, PH, 12, seed + 4);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 2.2)), H, relief: { map: tex(hc), scale: .5 / bay } };
}
// Half barrel vault along z (as the Orsay train shed), optional turn to run along x.
function barrel(k, key, rib, R, len, cx, y, cz, alongX = false, every = 8) {
  const geo = new THREE.CylinderGeometry(R, R, len, 30, 1, true, 0, Math.PI);
  let m = M4().makeRotationX(Math.PI / 2).premultiply(M4().makeRotationZ(Math.PI / 2));
  if (alongX) m = m.premultiply(M4().makeRotationY(Math.PI / 2));
  k.geometry(key, geo, m.premultiply(T(cx, y, cz)));
  for (let s = -len / 2; s <= len / 2 + .01; s += every) for (let i = 0; i < 14; i++) {
    const a0 = i / 14 * Math.PI, a1 = (i + 1) / 14 * Math.PI;
    const P = (a) => alongX ? V(cx + s, y + R * Math.sin(a), cz - R * Math.cos(a)) : V(cx - R * Math.cos(a), y + R * Math.sin(a), cz + s);
    k.beam(rib, P(a0), P(a1), .32);
  }
}
// Bronze quadriga silhouette (Grand Palais corners).
function quadriga(k, key, x, y, z) {
  k.box(key, x - 1.4, y, z - 1.6, x + 1.4, y + 2.2, z + 1.6);
  for (const dz of [-1.5, -.5, .5, 1.5]) { k.beam(key, V(x - 1.5, y + 1.2, z + dz), V(x - 5.2, y + 2.4, z + dz * 1.1), .8); k.beam(key, V(x - 5, y + 2.2, z + dz * 1.1), V(x - 6.2, y + 3.8, z + dz * 1.1), .5); }
  k.beam(key, V(x, y + 2.2, z), V(x, y + 5.6, z), .7);
}

// Grand Palais (1900): 240 m of colonnaded stone front, glass and steel nave, glass dome.
export function makeGrandPalais({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const colon = classicalBay({ bay: 4.6, seed: 141, stone: PARIS_STONE, floors: [{ h: 5, win: 'rect', ww: 2, wh: 2.6, rustic: true }, { h: 15, win: 'tall', ww: 2.6, wh: 11.5 }, { h: 3.5, win: 'none', cornice: .9 }] });
  const portal = classicalBay({ bay: 7.6, seed: 142, stone: PARIS_STONE, floors: [{ h: 20, win: 'arch', ww: 6, wh: 16 }, { h: 3.5, win: 'none', cornice: .9 }, { h: 6, win: 'none' }] });
  const stoneT = ashlar(PARIS_STONE, 143);
  const M = { facade: std({ ...colon, normalScale: new THREE.Vector2(1.2, 1.2) }), front: std({ ...portal, normalScale: new THREE.Vector2(1.2, 1.2) }), stone: std({ ...stoneT }),
    glass: std({ color: 0x6f8794, roughness: .22, metalness: .45, envMapIntensity: .9 }), iron: std({ color: 0x5a6b63, roughness: .5, metalness: .55 }),
    bronze: std({ color: 0x4a6a58, roughness: .45, metalness: .7 }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }) };
  const k = new Kit(), H = colon.H, half = 120;
  k.box('facade', 0, 0, -half, 36, H, half, metreUV(4.6, H), 'ny');
  k.box('stone', -4.6, 4.2, -half, 0, 5, half, metreUV(4, 4), 'ny');
  k.box('stone', -4.8, 20, -half, 0, H, half, metreUV(4, 4), 'ny');
  for (let z = -half + 2.3; z < half; z += 4.6) if (Math.abs(z) > 24) k.geometry('stone', new THREE.CylinderGeometry(.8, .92, 15, 12), T(-3, 12.5, z));
  // Monumental entrance: three arches between paired columns, attic with the bronze groups.
  k.box('front', -8, 0, -22.8, 36, H + 6, 22.8, metreUV(7.6, H + 6), 'ny');
  for (const dz of [-21, -18.6, -6.6, -4.2, 4.2, 6.6, 18.6, 21]) k.geometry('stone', new THREE.CylinderGeometry(1, 1.12, 20, 12), T(-9.4, 10, dz));
  k.box('stone', -10.8, 20, -23.4, -8, H + 6.6, 23.4, metreUV(4, 4), 'ny');
  for (const dz of [-20, 20]) quadriga(k, 'bronze', -6, H + 6.6, dz);
  for (const dz of [-half + 3, half - 3]) quadriga(k, 'bronze', -2, H, dz);
  // Steel and glass nave, transept and the great dome at the crossing.
  barrel(k, 'glass', 'iron', 24, 2 * half - 24, 62, H, 0, false, 9);
  barrel(k, 'glass', 'iron', 17, 30, 21, H, 0, true, 7.5);
  cyl(k, 'glass', new THREE.CylinderGeometry(19, 19, 12, 32, 1, true), T(62, H + 22, 0));
  const dome = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; dome.push([19 * Math.cos(a), 16 * Math.sin(a)]); }
  lathe(k, 'glass', dome, 62, H + 28, 0, 32);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const pts = dome.map(([r, hh]) => V(62 + (r + .1) * Math.cos(a), H + 28 + hh, (r + .1) * Math.sin(a))); for (let j = 0; j < pts.length - 1; j++) k.beam('iron', pts[j], pts[j + 1], .4); }
  k.geometry('iron', new THREE.CylinderGeometry(2.2, 2.6, 5, 12), T(62, H + 46, 0));
  k.beam('iron', V(62, H + 48, 0), V(62, H + 58, 0), .25);
  k.facePlane('gold', V(62, H + 56.5, 2.2), V(-1, 0, 0), 4, 2.4);
  return finish(k, M, 'Grand Palais', hazeColor, hazeDistance);
}

// Institut de France: domed chapel with portico between two curved wings embracing the quai.
export function makeInstitut({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const wing = classicalBay({ bay: 4.4, seed: 151, stone: PARIS_STONE, floors: [{ h: 6, win: 'arch', ww: 2.4, wh: 4.2, rustic: true }, { h: 5, win: 'rect', ww: 2, wh: 3.2, ped: true }, { h: 4, win: 'rect', ww: 1.8, wh: 2.6 }, { h: 1.6, win: 'none', cornice: .6 }] });
  const drum = classicalBay({ bay: 3, seed: 152, stone: PARIS_STONE, floors: [{ h: 9, win: 'arch', ww: 1.3, wh: 5 }, { h: 1.6, win: 'none', cornice: .6 }] });
  const lead = metalRoof([84, 92, 100], 153), stoneT = ashlar(PARIS_STONE, 154);
  const M = { wing: std({ ...wing, normalScale: new THREE.Vector2(1.2, 1.2) }), drum: std({ ...drum, normalScale: new THREE.Vector2(1.2, 1.2) }), stone: std({ ...stoneT }),
    lead: std({ ...lead, roughness: .45, metalness: .5, color: 0x7d8890 }), gold: std({ color: 0xd8ae55, roughness: .25, metalness: 1 }) };
  const k = new Kit(), H = wing.H, R = 62, cx = -48, depth = 12;
  for (const sgn of [-1, 1]) {
    const a0 = sgn * .26, a1 = sgn * .9, n = 12;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
      const p0 = V(cx + R * Math.cos(t0), 0, R * Math.sin(t0)), p1 = V(cx + R * Math.cos(t1), 0, R * Math.sin(t1));
      const q0 = V(cx + (R + depth) * Math.cos(t0), 0, (R + depth) * Math.sin(t0)), q1 = V(cx + (R + depth) * Math.cos(t1), 0, (R + depth) * Math.sin(t1));
      const len = p0.distanceTo(p1), out = V(Math.cos((t0 + t1) / 2), 0, Math.sin((t0 + t1) / 2)), u0 = i * len / 4.4, u1 = (i + 1) * len / 4.4;
      k.quad('wing', p0, p1, p1.clone().setY(H), p0.clone().setY(H), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], out.clone().negate());
      k.quad('wing', q0, q1, q1.clone().setY(H), q0.clone().setY(H), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], out);
      // Mansard over the curved wing.
      const pm0 = p0.clone().lerp(q0, .3).setY(H + 4.5), pm1 = p1.clone().lerp(q1, .3).setY(H + 4.5), qm0 = p0.clone().lerp(q0, .7).setY(H + 4.5), qm1 = p1.clone().lerp(q1, .7).setY(H + 4.5);
      k.quad('lead', p0.clone().setY(H), p1.clone().setY(H), pm1, pm0, undefined, out.clone().negate().add(V(0, 1, 0)));
      k.quad('lead', q1.clone().setY(H), q0.clone().setY(H), qm0, qm1, undefined, out.clone().add(V(0, 1, 0)));
      k.quad('lead', pm0, pm1, qm1, qm0, undefined, V(0, 1, 0));
    }
    // End pavilions on the quai.
    const ex = cx + (R + depth / 2) * Math.cos(a1), ez = (R + depth / 2) * Math.sin(a1);
    k.box('wing', ex - 8, 0, ez - 8, ex + 8, H + 2, ez + 8, metreUV(4.4, H + 2), 'ny');
    mansard(k, 'lead', ex - 8.3, ex + 8.3, ez - 8.3, ez + 8.3, H + 2, 5, 1, 2, null);
  }
  // Chapel: portico of four columns and pediment, body, drum, dome, lantern.
  k.box('wing', 6, 0, -14, 34, H + 4, 14, metreUV(4.4, H + 4), 'ny');
  k.box('stone', -2, 0, -10, 6, 1.4, 10, metreUV(4, 4), 'ny');
  for (const dz of [-8, -3, 3, 8]) k.geometry('stone', new THREE.CylinderGeometry(.8, .9, 13, 12), T(-.6, 7.9, dz));
  k.box('stone', -1.8, 14.4, -10, 6, 16.6, 10, metreUV(4, 4), 'ny');
  triangle(k, 'stone', V(-1.8, 16.6, -10.2), V(-1.8, 16.6, 10.2), V(-1.8, 22, 0), V(-1, 0, 0));
  gable(k, 'lead', -1.8, 6, -10.2, 10.2, 16.6, 22, false);
  const dx = 20, y0 = H + 4;
  k.geometry('stone', new THREE.CylinderGeometry(11, 11, 2, 28), T(dx, y0 + 1, 0));
  cyl(k, 'drum', new THREE.CylinderGeometry(9, 9, 10.6, 28, 1, true), T(dx, y0 + 7.3, 0), 3, 10.6);
  const dome = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; dome.push([9.4 * Math.cos(a), 12 * Math.sin(a)]); }
  lathe(k, 'lead', dome, dx, y0 + 12.6, 0, 28);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const pts = dome.slice(0, 11).map(([r, hh]) => V(dx + (r + .1) * Math.cos(a), y0 + 12.6 + hh, (r + .1) * Math.sin(a))); for (let j = 0; j < pts.length - 1; j++) k.beam('gold', pts[j], pts[j + 1], .22); }
  k.geometry('stone', new THREE.CylinderGeometry(1.8, 2.1, 4, 12), T(dx, y0 + 26, 0));
  lathe(k, 'lead', [[0, 0], [2.2, 0], [1.2, 1.6], [0, 3]], dx, y0 + 28, 0, 12);
  k.geometry('gold', new THREE.SphereGeometry(.6, 10, 6), T(dx, y0 + 31.4, 0));
  return finish(k, M, 'Institut de France', hazeColor, hazeDistance);
}

// Tate Modern (Bankside power station): 200 m brick hall, central 99 m chimney, glass light beam.
export function makeTateModern({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const H = 35, bay = brickBay({ bay: 8, H, seed: 161, rgb: [124, 76, 58], panels: [{ x0: 3.4, x1: 4.6, y0: 4, y1: 31, glass: true }] });
  const brickT = brick([126, 76, 58], 162);
  const M = { wall: std({ ...bay }), brick: std({ ...brickT }), beam: std({ color: 0xdfe6e8, roughness: .2, metalness: .3, emissive: 0x9aa6aa, emissiveIntensity: .35 }),
    steel: std({ color: 0x3c4246, roughness: .5, metalness: .6 }) };
  const k = new Kit();
  k.box('wall', 0, 0, -100, 36, H, 100, metreUV(8, H), 'ny');
  k.box('brick', -.3, H - .6, -100.3, 36.3, H, 100.3, metreUV(2, 2), 'ny');
  // The two-storey glass "light beam" along the roof.
  k.box('beam', 4, H, -94, 32, H + 6.5, 94, metreUV(4, 4), 'ny');
  for (let z = -94; z <= 94; z += 6) k.box('steel', 3.9, H, z - .15, 4, H + 6.5, z + .15);
  // Chimney: 99 m, square, set back from the river front; slim lit band at the top.
  k.box('brick', 9.5, 0, -8.5, 26.5, 99, 8.5, metreUV(2, 2), 'ny');
  for (let y = 60; y < 96; y += 9) k.box('brick', 9.2, y, -8.8, 26.8, y + .5, 8.8, metreUV(2, 2), 'ny');
  k.box('beam', 9.4, 96.5, -8.6, 26.6, 98.5, 8.6, metreUV(4, 4), 'ny');
  return finish(k, M, 'Tate Modern', hazeColor, hazeDistance);
}

// Battersea Power Station: Art Deco brick cathedral with four white fluted chimneys.
export function makeBattersea({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const H = 50, bay = brickBay({ bay: 5, H, seed: 171, rgb: [150, 92, 66], panels: [{ x0: 1.6, x1: 3.4, y0: 6, y1: 44, glass: false }, { x0: 2.1, x1: 2.9, y0: 10, y1: 40, glass: true }], floors: 5 });
  const brickT = brick([150, 92, 66], 172);
  const [fc, fx] = canvas(128, 128);
  fx.fillStyle = '#e8e6df'; fx.fillRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { fx.fillStyle = 'rgba(120,118,112,.35)'; fx.fillRect(i * 8, 0, 2, 128); fx.fillStyle = 'rgba(255,255,255,.5)'; fx.fillRect(i * 8 + 3, 0, 1, 128); }
  grain(fx, 128, 128, 10, 173); soot(fx, 128, 128, 174, .14);
  const fluteMap = tex(fc, { srgb: true });
  const M = { wall: std({ ...bay }), brick: std({ ...brickT }), white: std({ map: fluteMap, color: 0xf2f0ea, roughness: .8 }), dark: std({ color: 0x2b2d2e, roughness: .7 }) };
  const k = new Kit();
  k.box('wall', 0, 0, -80, 100, H, 80, metreUV(5, H), 'ny');
  k.box('brick', -.4, H - 1, -80.4, 100.4, H, 80.4, metreUV(2, 2), 'ny');
  // Stepped Art Deco parapet over the central turbine hall.
  k.box('brick', 30, H, -78, 70, H + 3, 78, metreUV(2, 2), 'ny');
  k.box('brick', 38, H + 3, -76, 62, H + 5, 76, metreUV(2, 2), 'ny');
  // Low river-front range.
  k.box('wall', -10, 0, -60, 0, 22, 60, metreUV(5, H), 'ny');
  k.box('brick', -10.3, 21.4, -60.3, .3, 22, 60.3, metreUV(2, 2), 'ny');
  for (const cx of [8, 92]) for (const cz of [-72, 72]) {
    k.box('brick', cx - 6.5, H, cz - 6.5, cx + 6.5, H + 6, cz + 6.5, metreUV(2, 2), 'ny');
    k.box('brick', cx - 5.4, H + 6, cz - 5.4, cx + 5.4, H + 10, cz + 5.4, metreUV(2, 2), 'ny');
    // Chimney tops at 103 m above the ground.
    cyl(k, 'white', new THREE.CylinderGeometry(3.5, 4.6, 43, 24, 1, true), T(cx, H + 10 + 21.5, cz), 4, 12);
    cyl(k, 'dark', new THREE.CylinderGeometry(3.6, 3.6, 1.2, 24, 1, true), T(cx, H + 10 + 43 - .6, cz));
  }
  return finish(k, M, 'Battersea Power Station', hazeColor, hazeDistance);
}

// ======================================================= ROUTE TO 6 KM ======
// Shared helpers for the bridges module.
export { ashlar, brick, metalRoof, std, finish as finishLandmark, PARIS_STONE, PORTLAND };
const glassTower = (tint = 0xdfe8ee, rough = .14) => { const cw = curtainWall(); return std({ ...cw, roughness: rough, metalness: .7, envMapIntensity: 1.4, color: tint }); };
const CW = metreUV(9, 14.4);
function pyramidTop(k, key, x0, x1, z0, z1, y, h) {
  const a = V(x0, y, z0), b = V(x1, y, z0), c = V(x1, y, z1), d = V(x0, y, z1), t = V((x0 + x1) / 2, y + h, (z0 + z1) / 2);
  triangle(k, key, a, b, t, V(0, .5, -1)); triangle(k, key, b, c, t, V(1, .5, 0)); triangle(k, key, c, d, t, V(0, .5, 1)); triangle(k, key, d, a, t, V(-1, .5, 0));
}

// Hôtel de Ville: neo-Renaissance city hall, pavilions with tall slate roofs, central campanile.
export function makeHotelDeVille({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const fl = [{ h: 6, win: 'arch', ww: 2.2, wh: 4.2, rustic: true }, { h: 6, win: 'rect', ww: 2, wh: 3.6, ped: true, balcony: true }, { h: 5.5, win: 'rect', ww: 1.9, wh: 3.2, ped: true }, { h: 1.6, win: 'none', cornice: .6 }];
  const bay = classicalBay({ bay: 4.2, seed: 181, stone: PARIS_STONE, floors: fl });
  const pav = classicalBay({ bay: 4.2, seed: 182, stone: PARIS_STONE, floors: [...fl.slice(0, 3), { h: 4, win: 'oculus', ww: 1.6, wh: 1.6 }, { h: 1.6, win: 'none', cornice: .6 }] });
  const slate = metalRoof([78, 84, 92], 183), stoneT = ashlar(PARIS_STONE, 184), clock = stationClock();
  const M = { facade: std({ ...bay, normalScale: new THREE.Vector2(1.2, 1.2) }), pavilion: std({ ...pav, normalScale: new THREE.Vector2(1.2, 1.2) }), stone: std({ ...stoneT }),
    slate: std({ ...slate, roughness: .6, metalness: .3, color: 0xa2aab0 }), glass: std({ color: 0x4a5560, roughness: .2, metalness: .6 }), gold: std({ color: 0xd2a74e, roughness: .3, metalness: 1 }),
    clock: std({ ...clock, roughness: .5, alphaTest: .5 }) };
  const k = new Kit(), H = bay.H, PH = pav.H, half = 78;
  k.box('facade', 0, 0, -half, 42, H, half, metreUV(4.2, H), 'ny');
  mansard(k, 'slate', -.5, 42.5, -half, half, H, 6, .8, 2, { every: 4.2, key: 'stone', glass: 'glass' });
  for (const [z0, z1] of [[-half - 2, -half + 20], [half - 20, half + 2], [-16, 16]]) {
    k.box('pavilion', -2, 0, z0, 44, PH, z1, metreUV(4.2, PH), 'ny');
    mansard(k, 'slate', -2.4, 44.4, z0 - .4, z1 + .4, PH, 11, 1.5, 2.6, null);
    k.box('gold', 20, PH + 12.4, (z0 + z1) / 2 - 3, 22, PH + 13, (z0 + z1) / 2 + 3);
  }
  // Campanile over the central pavilion with the clock.
  const tz = 0, ty = PH + 6;
  k.box('stone', 4, ty, tz - 5, 14, ty + 10, tz + 5, metreUV(4, 4), 'ny');
  k.facePlane('clock', V(3.95, ty + 5, tz), V(-1, 0, 0), 6, 6);
  lathe(k, 'slate', [[0, 0], [6, 0], [4.5, 3], [2, 6], [.6, 9], [0, 10]], 9, ty + 10, tz, 16);
  k.beam('gold', V(9, ty + 19, tz), V(9, ty + 23, tz), .3);
  return finish(k, M, 'Hôtel de Ville', hazeColor, hazeDistance);
}

// Institut du Monde Arabe: steel and glass, the river front is a screen of metal diaphragms.
function mashrabiya() {
  const W = 256, [c, x] = canvas(W, W), [hc, h] = canvas(W, W);
  x.fillStyle = '#8d959a'; x.fillRect(0, 0, W, W); h.fillStyle = '#800000'; h.fillRect(0, 0, W, W);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const cx = j * 64 + 32, cy = i * 64 + 32;
    x.fillStyle = '#20282e'; x.fillRect(cx - 30, cy - 30, 60, 60);
    x.strokeStyle = '#c6ccd0'; x.lineWidth = 2; x.strokeRect(cx - 30, cy - 30, 60, 60);
    for (const r of [22, 14, 7]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.strokeStyle = '#b8c0c4'; x.lineWidth = 2.5; x.stroke(); h.beginPath(); h.arc(cx, cy, r, 0, Math.PI * 2); h.strokeStyle = '#e00000'; h.lineWidth = 2.5; h.stroke(); }
    for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; x.fillStyle = '#aeb6ba'; x.fillRect(cx + Math.cos(t) * 26 - 2, cy + Math.sin(t) * 26 - 2, 4, 4); }
  }
  grain(x, W, W, 8, 191);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.6)) };
}
export function makeInstitutMondeArabe({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const ms = mashrabiya();
  const M = { screen: std({ ...ms, roughness: .35, metalness: .7 }), glass: glassTower(0xc8d6de), steel: std({ color: 0xb4bcc0, roughness: .35, metalness: .7 }) };
  const k = new Kit(), H = 32;
  k.box('screen', 0, 0, -60, 26, H, 60, metreUV(5, 5), 'ny');
  // The curved glass wing following the river behind the screen block.
  const R = 140;
  for (let i = 0; i < 14; i++) { const a0 = -.35 + i * .05, a1 = a0 + .05; const p = (a, r) => V(26 + r - R * Math.cos(a) + R - 20, 0, R * Math.sin(a));
    const p0 = p(a0, 0), p1 = p(a1, 0); k.quad('glass', p0, p1, p1.clone().setY(H - 4), p0.clone().setY(H - 4), [[0, 0], [p0.distanceTo(p1) / 9, 0], [p0.distanceTo(p1) / 9, (H - 4) / 14.4], [0, (H - 4) / 14.4]], V(-1, 0, 0)); }
  k.box('steel', -.5, H, -60.5, 26.5, H + .8, 60.5, metreUV(4, 4), 'ny');
  for (let z = -60; z <= 60; z += 10) k.box('steel', -.6, 0, z - .2, -.1, H, z + .2);
  return finish(k, M, 'Institut du Monde Arabe', hazeColor, hazeDistance);
}

// Gare d'Austerlitz: stone front with the great clock and the iron and glass train shed.
export function makeAusterlitz({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const bay = classicalBay({ bay: 5, seed: 201, stone: PARIS_STONE, floors: [{ h: 8, win: 'arch', ww: 3.2, wh: 6, rustic: true }, { h: 6, win: 'rect', ww: 2.2, wh: 3.6, ped: true }, { h: 2, win: 'none', cornice: .7 }] });
  const stoneT = ashlar(PARIS_STONE, 202), clock = stationClock();
  const M = { facade: std({ ...bay, normalScale: new THREE.Vector2(1.2, 1.2) }), stone: std({ ...stoneT }), glass: std({ color: 0x70858f, roughness: .22, metalness: .45 }),
    iron: std({ color: 0x4a4f52, roughness: .5, metalness: .55 }), clock: std({ ...clock, roughness: .5, alphaTest: .5 }) };
  const k = new Kit(), H = bay.H;
  k.box('facade', 0, 0, -60, 14, H, 60, metreUV(5, H), 'ny');
  k.box('stone', -1.5, 0, -14, 16, H + 9, 14, metreUV(4, 4), 'ny');
  k.facePlane('clock', V(-1.55, H + 3.5, 0), V(-1, 0, 0), 8, 8);
  for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI, r = 11; k.beam('stone', V(-1.6, H - 2 + r * Math.sin(a), r * Math.cos(a)), V(-1.6, H - 2 + r * Math.sin(a + Math.PI / 16), r * Math.cos(a + Math.PI / 16)), .9); }
  barrel(k, 'glass', 'iron', 26, 116, 42, H - 4, 0, false, 8);
  k.box('stone', 14, 0, -60, 68, H - 4, -56, metreUV(4, 4), 'ny'); k.box('stone', 14, 0, 56, 68, H - 4, 60, metreUV(4, 4), 'ny');
  return finish(k, M, "Gare d'Austerlitz", hazeColor, hazeDistance);
}

// Ministère de l'Économie at Bercy: the long office slab that steps over the quay into the Seine.
function officeGrid(rgb = [196, 196, 190], seed = 211) {
  const W = 256, [c, x] = canvas(W, W), [hc, h] = canvas(W, W);
  noiseFill(x, W, W, rgb, 14, seed); h.fillStyle = '#c00000'; h.fillRect(0, 0, W, W);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 3 ? '#3c4a54' : '#56656e'; x.fillRect(j * 64 + 8, i * 64 + 12, 48, 38); h.fillStyle = '#300000'; h.fillRect(j * 64 + 8, i * 64 + 12, 48, 38); x.fillStyle = 'rgba(200,215,225,.2)'; x.fillRect(j * 64 + 8, i * 64 + 12, 16, 38); }
  grain(x, W, W, 8, seed + 1);
  return { map: tex(c, { srgb: true }), normalMap: tex(normalFrom(hc, 1.8)) };
}
export function makeMinistereBercy({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const og = officeGrid();
  const M = { office: std({ ...og, roughness: .6 }), concrete: std({ ...ashlar([190, 188, 180], 212, 1) }) };
  const k = new Kit();
  k.box('office', -20, 7, -16, 200, 38, 16, metreUV(4, 4), '');
  k.box('concrete', -22, 38, -17, 202, 39.5, 17, metreUV(4, 4));
  // The two legs: one standing in the river, one on the quay.
  k.box('concrete', -16, -2, -14, -10, 7, 14, metreUV(4, 4), 'ny');
  k.box('concrete', 20, 0, -14, 28, 7, 14, metreUV(4, 4), 'ny');
  for (const x of [80, 140]) k.box('office', x, 0, -14, x + 10, 7, 14, metreUV(4, 4), 'ny');
  return finish(k, M, "Ministère de l'Économie", hazeColor, hazeDistance);
}
// Accor Arena (Palais omnisports de Bercy): a truncated pyramid with grass-covered slopes.
export function makeBercyArena({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const [gc, gx] = canvas(256, 256); gx.fillStyle = '#5d7a3e'; gx.fillRect(0, 0, 256, 256); grain(gx, 256, 256, 30, 221);
  for (let i = 0; i < 16; i++) { gx.fillStyle = 'rgba(40,60,30,.25)'; gx.fillRect(0, i * 16, 256, 2); }
  const M = { grass: std({ map: tex(gc, { srgb: true }), roughness: 1 }), glass: std({ color: 0x8aa0aa, roughness: .15, metalness: .7 }), steel: std({ color: 0xa8b0b4, roughness: .4, metalness: .6 }) };
  const k = new Kit(), B = 75, T2 = 36, Hh = 30, cx = 85;
  const b = [V(cx - B, 0, -B), V(cx + B, 0, -B), V(cx + B, 0, B), V(cx - B, 0, B)], t = [V(cx - T2, Hh, -T2), V(cx + T2, Hh, -T2), V(cx + T2, Hh, T2), V(cx - T2, Hh, T2)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, out = V(b[i].x + b[j].x - 2 * cx, 30, b[i].z + b[j].z);
    k.quad('grass', b[i], b[j], t[j], t[i], [[0, 0], [B / 8, 0], [B / 8, Hh / 4], [0, Hh / 4]], out); }
  // Glazed corners and the steel crown.
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam('steel', V(cx + sx * B, 0, sz * B), V(cx + sx * T2, Hh, sz * T2), 1.6);
  k.box('glass', cx - T2, Hh, -T2, cx + T2, Hh + 8, T2, metreUV(9, 14.4), 'ny');
  for (let i = -T2; i <= T2; i += 8) { k.box('steel', cx - T2, Hh + 8, i - .3, cx + T2, Hh + 9, i + .3); k.box('steel', cx + i - .3, Hh + 8, -T2, cx + i + .3, Hh + 9, T2); }
  return finish(k, M, 'Accor Arena', hazeColor, hazeDistance);
}
// Bibliothèque François-Mitterrand: four L-shaped glass towers ("open books") on a timber esplanade.
export function makeBnF({ hazeColor = 0xb3c2d1, hazeDistance = 1300 } = {}) {
  const [dc, dx] = canvas(256, 256); dx.fillStyle = '#8a6b4c'; dx.fillRect(0, 0, 256, 256); for (let i = 0; i < 32; i++) { dx.fillStyle = `rgba(${i % 2 ? 60 : 150},${i % 2 ? 44 : 112},30,.3)`; dx.fillRect(0, i * 8, 256, 4); } grain(dx, 256, 256, 18, 231);
  const M = { glass: glassTower(0xd7e2e6, .12), deck: std({ map: tex(dc, { srgb: true }), roughness: .9 }), steel: std({ color: 0x9aa3a8, roughness: .4, metalness: .6 }) };
  const k = new Kit(), Ht = 79;
  k.box('deck', 0, 0, -160, 220, 6, 160, metreUV(8, 8), 'ny');
  for (const [cx, cz] of [[20, -150], [20, 150], [200, -150], [200, 150]]) {
    const sx = cx < 100 ? 1 : -1, sz = cz < 0 ? 1 : -1;
    // L footprint: the open book faces the esplanade.
    k.box('glass', Math.min(cx, cx + sx * 60), 6, Math.min(cz, cz + sz * 20), Math.max(cx, cx + sx * 60), 6 + Ht, Math.max(cz, cz + sz * 20), CW, 'ny');
    k.box('glass', Math.min(cx, cx + sx * 20), 6, Math.min(cz, cz + sz * 60), Math.max(cx, cx + sx * 20), 6 + Ht, Math.max(cz, cz + sz * 60), CW, 'ny');
    k.box('steel', Math.min(cx, cx + sx * 60) - .3, 6 + Ht, Math.min(cz, cz + sz * 60) - .3, Math.max(cx, cx + sx * 60) + .3, 6 + Ht + 1.2, Math.max(cz, cz + sz * 60) + .3);
  }
  return finish(k, M, 'Bibliothèque François-Mitterrand', hazeColor, hazeDistance);
}

// Canary Wharf: One Canada Square with its pyramid top, flanked by the HSBC and Citi towers.
export function makeCanaryWharf({ hazeColor = 0xa9b0b1, hazeDistance = 1600 } = {}) {
  const M = { steel: glassTower(0xd5dde2, .2), dark: glassTower(0x8698a6, .12), blue: glassTower(0xa9c2d4, .1), top: std({ color: 0xc3c9cc, roughness: .3, metalness: .8 }), lamp: std({ color: 0xffffff, emissive: 0xff4040, emissiveIntensity: 2 }) };
  const k = new Kit();
  k.box('steel', 60, 0, -25, 110, 235, 25, CW, 'ny'); pyramidTop(k, 'top', 60, 110, -25, 25, 235, 22); k.box('lamp', 84.5, 257, -.5, 85.5, 258, .5);
  k.box('dark', 30, 0, -110, 75, 200, -65, CW, 'ny'); k.box('top', 29.5, 200, -110.5, 75.5, 203, -64.5);
  k.box('blue', 30, 0, 65, 75, 200, 110, CW, 'ny'); k.box('top', 29.5, 200, 64.5, 75.5, 203, 110.5);
  for (const [x0, z0, w, d, h, key] of [[130, -60, 40, 30, 150, 'blue'], [130, 40, 35, 35, 120, 'steel'], [10, 140, 40, 30, 90, 'dark'], [10, -170, 35, 30, 110, 'steel'], [150, -150, 40, 40, 70, 'dark'], [160, 120, 30, 30, 95, 'blue']])
    k.box(key, x0, 0, z0, x0 + w, h, z0 + d, CW, 'ny');
  return finish(k, M, 'Canary Wharf', hazeColor, hazeDistance);
}

// Greenwich: the Old Royal Naval College (twin domes) and the Cutty Sark in her dry dock.
export function makeGreenwich({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const order = classicalBay({ bay: 4.6, seed: 241, stone: PORTLAND, floors: [{ h: 7, win: 'arch', ww: 2.2, wh: 4.6, rustic: true }, { h: 8, win: 'tall', ww: 2, wh: 5.4, ped: true }, { h: 2.2, win: 'none', cornice: .8 }] });
  const drum = classicalBay({ bay: 2.6, seed: 242, stone: PORTLAND, floors: [{ h: 10, win: 'arch', ww: 1.1, wh: 5.4 }, { h: 1.6, win: 'none', cornice: .6 }] });
  const lead = metalRoof([92, 98, 104], 243), stoneT = ashlar(PORTLAND, 244);
  const M = { order: std({ ...order, normalScale: new THREE.Vector2(1.3, 1.3) }), drum: std({ ...drum }), stone: std({ ...stoneT }), lead: std({ ...lead, roughness: .45, metalness: .5, color: 0x8a939a }),
    gold: std({ color: 0xd8ae55, roughness: .25, metalness: 1 }), hull: std({ color: 0x15181a, roughness: .5 }), timber: std({ color: 0x6e5236, roughness: .8 }), glass: std({ color: 0x9fb2bb, roughness: .1, metalness: .8 }) };
  const k = new Kit(), H = order.H;
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -120 : 34, z1 = s < 0 ? -34 : 120;
    k.box('order', 0, 0, z0, 60, H, z1, metreUV(4.6, H), 'ny'); gable(k, 'lead', -.4, 60.4, z0, z1, H, H + 5);
    k.box('order', 60, 0, s < 0 ? -48 : 34, 110, H, s < 0 ? -34 : 48, metreUV(4.6, H), 'ny');
    // Domed tower with its colonnade.
    const cz = s * 41, cx = 102, y0 = H;
    k.box('stone', cx - 9, y0, cz - 9, cx + 9, y0 + 4, cz + 9, metreUV(4, 4), 'ny');
    cyl(k, 'drum', new THREE.CylinderGeometry(6.5, 6.5, 11.6, 24, 1, true), T(cx, y0 + 9.8, cz), 2.6, 11.6);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.geometry('stone', new THREE.CylinderGeometry(.45, .5, 10, 8), T(cx + 8 * Math.cos(a), y0 + 9, cz + 8 * Math.sin(a))); }
    k.geometry('stone', new THREE.CylinderGeometry(8.6, 8.6, 1.2, 24), T(cx, y0 + 14.6, cz));
    const dome = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; dome.push([6.8 * Math.cos(a), 8 * Math.sin(a)]); }
    lathe(k, 'lead', dome, cx, y0 + 15.6, cz, 24);
    k.geometry('stone', new THREE.CylinderGeometry(1.4, 1.6, 4, 10), T(cx, y0 + 25.4, cz));
    lathe(k, 'lead', [[0, 0], [1.8, 0], [.8, 1.6], [0, 3]], cx, y0 + 27.4, cz, 10);
    k.geometry('gold', new THREE.SphereGeometry(.5, 8, 6), T(cx, y0 + 30.6, cz));
  }
  // Cutty Sark: black clipper hull with gilded line, three masts and yards, glass canopy at the waterline.
  const sz = -175, sy = 4;
  k.geometry('hull', new THREE.CylinderGeometry(5, 3.4, 52, 14, 1), M4().makeRotationX(Math.PI / 2).premultiply(T(14, sy + 3, sz)));
  k.geometry('hull', new THREE.ConeGeometry(5, 14, 14, 1), M4().makeRotationX(Math.PI / 2).premultiply(T(14, sy + 3, sz + 33)));
  k.box('timber', 10, sy + 7.6, sz - 25, 18, sy + 8, sz + 30);
  k.box('gold', 9, sy + 6.9, sz - 26, 19, sy + 7.2, sz + 26);
  k.box('glass', 7, 0, sz - 30, 21, sy + 1.5, sz + 42, metreUV(9, 14.4), 'ny');
  k.beam('timber', V(14, sy + 7, sz + 39), V(14, sy + 14, sz + 55), .6);
  for (const [mz, mh] of [[18, 46], [-2, 50], [-20, 40]]) {
    k.beam('timber', V(14, sy + 8, sz + mz), V(14, sy + 8 + mh, sz + mz), .7);
    for (let y = sy + 16; y < sy + 8 + mh - 2; y += 7) { const w = 10 - (y - sy) * .12; k.beam('timber', V(14 - w, y, sz + mz), V(14 + w, y, sz + mz), .3); }
    k.beam('hull', V(14, sy + 8 + mh, sz + mz), V(14, sy + 8, sz + mz + 22), .1); k.beam('hull', V(14, sy + 8 + mh, sz + mz), V(14, sy + 8, sz + mz - 20), .1);
  }
  return finish(k, M, 'Greenwich', hazeColor, hazeDistance);
}

// The O2: a white fabric dome 365 m across hung from twelve yellow masts.
export function makeO2({ hazeColor = 0xa9b0b1, hazeDistance = 1600 } = {}) {
  const [fc, fx] = canvas(512, 128); fx.fillStyle = '#eeeee8'; fx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 72; i++) { fx.fillStyle = 'rgba(150,150,145,.4)'; fx.fillRect(i * 512 / 72, 0, 1.5, 128); }
  for (let j = 0; j < 8; j++) { fx.fillStyle = 'rgba(160,160,150,.25)'; fx.fillRect(0, j * 16, 512, 1); }
  grain(fx, 512, 128, 8, 251); soot(fx, 512, 128, 252, .1);
  const fab = tex(fc, { srgb: true });
  const M = { fabric: std({ map: fab, roughness: .85, color: 0xf2f1ec }), mast: std({ color: 0xe8b81e, roughness: .5, metalness: .4 }), cable: std({ color: 0x55585a, roughness: .5, metalness: .6 }) };
  const k = new Kit(), R = 180, Hd = 52, cx = 186, dh = (r) => Hd * Math.pow(Math.max(0, 1 - (r / R) ** 2), .35);
  const prof = []; for (let i = 0; i <= 24; i++) { const r = R * (1 - (i / 24) ** 1.6); prof.push([r, dh(r)]); }
  lathe(k, 'fabric', prof, cx, 0, 0, 72);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r0 = 105;
    const foot = V(cx + r0 * c, dh(r0) - 2, r0 * s), top = V(cx + (r0 + 18) * c, 100, (r0 + 18) * s);
    k.beam('mast', foot, top, 1.4);
    for (const rr of [60, 140]) { const hh = dh(rr); k.beam('cable', top, V(cx + rr * c, hh, rr * s), .15); }
  }
  return finish(k, M, 'The O2', hazeColor, hazeDistance);
}

// Thames Barrier: concrete piers with stainless steel hoods across the river (centred at x = 0).
export function makeThamesBarrier({ hazeColor = 0xa9b0b1, hazeDistance = 1400 } = {}) {
  const M = { hood: std({ color: 0xd8dde0, roughness: .22, metalness: .85, envMapIntensity: 1.2 }), concrete: std({ ...ashlar([170, 168, 160], 261, 1) }), gate: std({ color: 0xd2a640, roughness: .5, metalness: .5 }) };
  const k = new Kit();
  for (const x of [-41, -26, 26, 41]) {
    k.box('concrete', x - 3, -2, -14, x + 3, 4, 14, metreUV(4, 4), 'ny');
    // Three stepped shells, the tallest in the middle.
    for (const [dz, h, l] of [[-7, 11, 8], [0, 15, 9], [7, 11, 8]]) {
      const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      k.geometry('hood', g, M4().makeScale(3.4, h, l).premultiply(T(x, 4, dz)));
    }
    k.box('gate', x - .6, 0, -15, x + .6, 6, -14);
  }
  for (const s of [-1, 1]) k.box('concrete', s * 41 + s * 3, -2, -14, s * 52, 6, 14, metreUV(4, 4), 'ny');
  return finish(k, M, 'Thames Barrier', hazeColor, hazeDistance);
}
