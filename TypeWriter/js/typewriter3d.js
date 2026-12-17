// The typewriter, modelled on the reference photo of a sky-blue 1960s
// portable: a boxy shell on a dark base strip, a flat lid with a trapezoid
// opening over the red ribbon and type guide, a steep front face with a small
// chrome badge, cream keys standing in an open dark well, a wide space bar,
// and an exposed carriage at the back: grey platen, chrome ends and scale,
// paper bail, cream knurled knobs, a long chrome return lever on the left and
// a paper table behind the sheet. The sheet keeps the close-up's top rule and
// dotted bottom rule. Units are metres; origin on the desk top, +z faces you.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...o });
function mesh(g, m, cast = true, rec = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = rec; return x; }
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function cylBetween(a, b, r, mat, seg = 16) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
  return m;
}
const rbox = (w, h, d, r, mat, x, y, z) => { const m = mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat); m.position.set(x, y, z); return m; };
// a profile in the (z, y) plane, extruded across the width (x)
function across(points, width, bevel = 0.006) {
  const s = new THREE.Shape();
  points.forEach((p, i) => {
    if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]);
  });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 18 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2 - bevel, 0, 0);
  return g;
}
// a flat plate from an (x, z) outline, top surface at y = top
function plate(points, thick, top, bevel = 0.003) {
  const s = new THREE.Shape(); points.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4 });
  g.rotateX(Math.PI / 2); g.translate(0, top - bevel, 0);
  return g;
}

export const TW_BODY = '#a4cde0';

export function buildTypewriter(tw) {
  const body = new THREE.MeshPhysicalMaterial({ color: TW_BODY, roughness: 0.55, metalness: 0.03, clearcoat: 0.3, clearcoatRoughness: 0.45 });
  const keyMat = new THREE.MeshPhysicalMaterial({ color: '#ebe8e1', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const spaceMat = std('#dcd9d2', { roughness: 0.45 });
  const knobMat = std('#ece8de', { roughness: 0.5 });
  const well = std('#3a3e42', { roughness: 0.7 });
  const dark = std('#1d1f22', { roughness: 0.65 });
  const baseMat = std('#4a5055', { roughness: 0.6 });
  const platenMat = std('#454a4e', { roughness: 0.62 });
  const chrome = std('#eef0f2', { metalness: 1, roughness: 0.16 });
  const steel = std('#b9bec4', { metalness: 0.85, roughness: 0.3 });
  const red = std('#c2272d', { roughness: 0.55 });
  const W = 0.33, TOP = 0.1;

  /* shell */
  tw.add(rbox(W + 0.004, 0.014, 0.3, 0.006, baseMat, 0, 0.007, 0.005));                 // dark base strip
  [-1, 1].forEach(s => {
    tw.add(rbox(0.028, TOP - 0.01, 0.1, 0.011, body, s * 0.151, 0.01 + (TOP - 0.01) / 2, -0.046));   // tall rear sides
    tw.add(rbox(0.028, 0.058, 0.14, 0.011, body, s * 0.151, 0.039, 0.085));                // lower keyboard cheeks
  });
  tw.add(rbox(W, TOP - 0.01, 0.02, 0.01, body, 0, 0.01 + (TOP - 0.01) / 2, -0.088));       // back wall
  tw.add(rbox(W, 0.024, 0.022, 0.009, body, 0, 0.024, 0.152));                             // front sill under the space bar
  // lid band and steep front face
  tw.add(mesh(across([[-0.032, 0.05], [-0.032, TOP], [0.0, TOP], [0.014, TOP, 0.018, 0.088], [0.038, 0.05], [0.0, 0.05]], W - 0.004), body));
  // lid wings either side of the trapezoid opening (narrow at the back, wide at the front)
  tw.add(mesh(plate([[-0.163, -0.094], [-0.04, -0.094], [-0.092, -0.026], [-0.163, -0.026]], 0.012, TOP), body));
  tw.add(mesh(plate([[0.163, -0.094], [0.163, -0.026], [0.092, -0.026], [0.04, -0.094]], 0.012, TOP), body));
  // inside the opening: dark well, segment arc, ribbon and type guide
  const inner = mesh(new THREE.BoxGeometry(0.27, 0.05, 0.07), dark, false); inner.position.set(0, 0.06, -0.06); tw.add(inner);
  const seg = mesh(new THREE.RingGeometry(0.032, 0.046, 48, 1, 0, Math.PI), steel, false); seg.rotation.x = -Math.PI / 2; seg.position.set(0, 0.0855, -0.03); tw.add(seg);
  [-1, 1].forEach(s => { const rb = mesh(new THREE.BoxGeometry(0.05, 0.01, 0.004), red, false); rb.position.set(s * 0.032, 0.088, -0.07); rb.rotation.y = s * 0.12; tw.add(rb); });
  const rbk = mesh(new THREE.BoxGeometry(0.16, 0.012, 0.003), dark, false); rbk.position.set(0, 0.084, -0.074); tw.add(rbk);
  tw.add(rbox(0.016, 0.022, 0.006, 0.002, chrome, 0, 0.09, -0.066));
  tw.add(cylBetween(v3(-0.006, 0.098, -0.064), v3(0, 0.104, -0.08), 0.0016, chrome));
  tw.add(cylBetween(v3(0.006, 0.098, -0.064), v3(0, 0.104, -0.08), 0.0016, chrome));
  // chrome badge on the front face (no maker's name)
  const [bc, bx] = cnv(256, 32);
  const bg = bx.createLinearGradient(0, 0, 0, 32); bg.addColorStop(0, '#f6f7f8'); bg.addColorStop(1, '#a9afb5');
  bx.fillStyle = bg; bx.fillRect(0, 0, 256, 32); bx.fillStyle = '#2b2f33'; bx.font = 'italic 700 19px "IBM Plex Mono"'; bx.textAlign = 'center'; bx.fillText('— N°01 · TYPE —', 128, 23);
  const badge = mesh(new THREE.PlaneGeometry(0.06, 0.0075), std('#ffffff', { map: tex(bc), metalness: 0.6, roughness: 0.3 }), false);
  const faceN = v3(0, 0.024, 0.028).normalize();
  badge.position.set(0, 0.0745, 0.0302).addScaledVector(faceN, 0.0012); badge.lookAt(badge.position.clone().add(faceN)); tw.add(badge);
  // ribbon-colour marks on the right cheek
  ['#2f4fb8', '#f4f4f2', '#c2272d'].forEach((c, i) => { const m = mesh(new THREE.BoxGeometry(0.0015, 0.004, 0.004), std(c, { roughness: 0.4 }), false); m.position.set(0.1655, 0.052 - i * 0.006, 0.06); tw.add(m); });

  /* keyboard: cream keys standing on chrome levers in an open dark well */
  const floor = mesh(new THREE.BoxGeometry(0.276, 0.004, 0.14), well, false, true); floor.position.set(0, 0.016, 0.085); tw.add(floor);
  const keyG = new RoundedBoxGeometry(0.0192, 0.015, 0.0178, 3, 0.0045);
  const rows = ['1234567890-=', 'QWERTYUIOP[]', "ASDFGHJKL;'", 'ZXCVBNM,./'];
  const keyTops = [];
  const addKey = (x, y, z, w, label) => {
    const k = mesh(w ? new RoundedBoxGeometry(w, 0.015, 0.0178, 3, 0.0045) : keyG, keyMat); k.position.set(x, y, z); k.rotation.x = -0.1; tw.add(k);
    tw.add(cylBetween(v3(x, y - 0.006, z), v3(x, 0.03, z - 0.05), 0.0009, steel, 5));
    if (label) keyTops.push([label, x, y + 0.0077, z, w ? 0.6 : 1]);
  };
  rows.forEach((letters, r) => {
    const n = letters.length, z = 0.052 + r * 0.0235, y = 0.07 - r * 0.0075, off = [-0.012, -0.004, 0.0, 0.006][r];
    for (let i = 0; i < n; i++) addKey((i - (n - 1) / 2) * 0.0225 + off, y, z, 0, letters[i]);
  });
  addKey(0.128, 0.07, 0.052, 0, 'TAB');
  addKey(-0.128, 0.0625, 0.0755, 0, '⁘');
  addKey(-0.124, 0.055, 0.099, 0, '');
  addKey(0.126, 0.055, 0.099, 0, '');
  addKey(-0.118, 0.0475, 0.1225, 0.03, '');
  addKey(0.122, 0.0475, 0.1225, 0.03, '');
  tw.add(rbox(0.19, 0.012, 0.022, 0.005, spaceMat, 0, 0.04, 0.142));                      // space bar
  [-1, 1].forEach(s => tw.add(rbox(0.026, 0.012, 0.022, 0.005, spaceMat, s * 0.112, 0.04, 0.142)));
  keyTops.forEach(([ch, x, y, z, sc]) => {
    const [c, g] = cnv(64, 64);
    g.fillStyle = '#1e2124'; g.font = `600 ${ch.length > 1 ? 15 : 30}px "IBM Plex Mono"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 32, 36);
    const d = mesh(new THREE.PlaneGeometry(0.0125 * sc + 0.002, 0.0125), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }), false, false);
    d.rotation.x = -Math.PI / 2 - 0.1; d.position.set(x, y + 0.0003, z); tw.add(d);
  });

  /* carriage, exposed behind the shell */
  tw.add(rbox(0.31, 0.03, 0.075, 0.006, platenMat, 0, 0.085, -0.135));                    // carriage frame
  const platen = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 48), platenMat); platen.rotation.z = Math.PI / 2; platen.position.set(0, 0.118, -0.135); tw.add(platen);
  tw.add(rbox(0.29, 0.016, 0.02, 0.004, std('#5b6064', { roughness: 0.5 }), 0, 0.108, -0.106)); // paper guide plate
  [-1, 1].forEach(s => {
    tw.add(rbox(0.016, 0.06, 0.075, 0.004, chrome, s * 0.158, 0.11, -0.135));             // chrome carriage ends
    tw.add(cylBetween(v3(s * 0.166, 0.118, -0.135), v3(s * 0.18, 0.118, -0.135), 0.005, chrome));
    const knob = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 40), knobMat); knob.rotation.z = Math.PI / 2; knob.position.set(s * 0.193, 0.118, -0.135); tw.add(knob);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rib = mesh(new THREE.BoxGeometry(0.022, 0.0026, 0.0026), knobMat, false); rib.position.set(s * 0.193, 0.118 + Math.cos(a) * 0.019, -0.135 + Math.sin(a) * 0.019); rib.rotation.x = a; tw.add(rib);
    }
    const cap = mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.006, 32), knobMat); cap.rotation.z = Math.PI / 2; cap.position.set(s * 0.208, 0.118, -0.135); tw.add(cap);
  });
  // chrome scale in front of the platen
  const [sc, sx] = cnv(1024, 40);
  sx.fillStyle = '#eceef0'; sx.fillRect(0, 0, 1024, 40); sx.fillStyle = '#2a2d31'; sx.font = '500 16px "IBM Plex Mono"'; sx.textAlign = 'center';
  for (let i = 0; i <= 80; i++) { const x = 32 + i * 12; sx.fillRect(x, 0, 1.5, i % 10 ? 9 : 16); if (i % 10 === 0) sx.fillText(String(i), x, 36); }
  const scale = mesh(new THREE.PlaneGeometry(0.28, 0.008), std('#ffffff', { map: tex(sc), metalness: 0.5, roughness: 0.3 }), false, true);
  scale.position.set(0, 0.118, -0.0955); scale.rotation.x = -0.5; tw.add(scale);
  // paper bail with two dark rollers
  tw.add(cylBetween(v3(-0.15, 0.142, -0.118), v3(0.15, 0.142, -0.118), 0.0018, chrome));
  [-1, 1].forEach(s => {
    tw.add(cylBetween(v3(s * 0.15, 0.142, -0.118), v3(s * 0.152, 0.125, -0.135), 0.0018, chrome));
    tw.add(rbox(0.016, 0.009, 0.01, 0.002, dark, s * 0.07, 0.142, -0.118));
  });
  // long chrome carriage-return lever, out to the left and down toward you
  const lev = [v3(-0.166, 0.13, -0.15), v3(-0.205, 0.15, -0.13), v3(-0.235, 0.12, -0.04), v3(-0.25, 0.085, 0.02)];
  for (let i = 0; i < lev.length - 1; i++) tw.add(cylBetween(lev[i], lev[i + 1], 0.0032, chrome, 12));
  const tip = mesh(new THREE.SphereGeometry(0.005, 14, 10), chrome); tip.position.copy(lev.at(-1)); tw.add(tip);
  // right-side margin release and line-space knob
  tw.add(rbox(0.008, 0.03, 0.014, 0.002, chrome, 0.17, 0.142, -0.16));

  /* paper table behind the sheet, and the sheet itself */
  const LEAN = 0.3;
  const table = mesh(new RoundedBoxGeometry(0.29, 0.09, 0.003, 2, 0.001), new THREE.MeshPhysicalMaterial({ color: '#d7e6ec', roughness: 0.25, transmission: 0.4, transparent: true, opacity: 0.85 }), false, true);
  table.position.set(0, 0.18, -0.172); table.rotation.x = -LEAN; tw.add(table);
  const PW = 0.19, PH = 0.18;
  const [pc, px] = cnv(512, 640);
  px.fillStyle = '#f2eee8'; px.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 1800; i++) { px.fillStyle = `rgba(120,110,95,${Math.random() * 0.05})`; px.fillRect(Math.random() * 512, Math.random() * 640, 1.5, 1.5); }
  px.fillStyle = 'rgba(60,62,66,.75)'; px.fillRect(30, 70, 452, 2);
  px.fillStyle = 'rgba(60,62,66,.7)'; for (let x = 36; x < 476; x += 5) px.fillRect(x, 552, 2.5, 1.6);
  const pg = new THREE.PlaneGeometry(PW, PH, 20, 24); pg.translate(0, PH / 2, 0);
  const pos = pg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), u = (x + PW / 2) / PW, v = y / PH;
    let z = -Math.tan(LEAN) * y - 0.012 * v * v;
    const c = Math.max(0, (v - 0.8) / 0.2) * Math.max(0, (0.32 - u) / 0.32);
    z += 0.03 * c * c; pos.setY(i, y - 0.012 * c * c);             // curl at the top-left corner
    pos.setZ(i, z);
  }
  pg.computeVertexNormals();
  const paper = mesh(pg, std('#ffffff', { map: tex(pc), roughness: 0.92, side: THREE.DoubleSide }), true, true);
  paper.position.set(0, 0.138, -0.152); tw.add(paper);

  return {
    paper,
    setColor(hex) { body.color.set(hex); },
  };
}
