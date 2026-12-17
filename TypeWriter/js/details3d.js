// Fine detail for the desk: key legends, ribbon spools, typebars, lens
// markings, lamp springs and cord, window glass and curtain, and a few props.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...o });
function mesh(g, m, cast = true, rec = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = rec; return x; }
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, wrap) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function cylBetween(a, b, r, mat, seg = 16) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
  return m;
}
const chrome = std('#f2f3f4', { metalness: 1, roughness: 0.15 });
const barMat = std('#8d939a', { metalness: 0.8, roughness: 0.35 });
const steel = std('#c3c7cb', { metalness: 0.9, roughness: 0.3 });
const dark = std('#1b1b1d', { roughness: 0.55 });

export function addDetails({ scene, tw, cam, lamp, lampPts, DESK_Y, LEFT_X }) {
  camera(cam);
  lampDetails(lamp, lampPts, DESK_Y);
  windowDetails(scene, LEFT_X);
  const extras = props(scene, DESK_Y);
  return { ...extras, ...wallPins(scene) };
}

/* ───────────── camera ───────────── */
function camera(cam) {
  // pebbled leatherette
  const [lc, lx] = cnv(256, 256);
  lx.fillStyle = '#808080'; lx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90; lx.fillStyle = `rgb(${v},${v},${v})`; lx.beginPath(); lx.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.2, 0, 7); lx.fill(); }
  const pebble = tex(lc, true); pebble.colorSpace = THREE.NoColorSpace; pebble.repeat.set(3, 1);
  cam.traverse(o => { if (o.isMesh && o.material?.color?.getHexString() === '262628') { o.material.bumpMap = pebble; o.material.bumpScale = 1.2; o.material.needsUpdate = true; } });
  // focus ring knurling
  for (let i = 0; i < 7; i++) { const k = mesh(new THREE.TorusGeometry(0.0262, 0.0007, 6, 48), steel, false); k.position.set(-0.012, 0.037, 0.0265 + i * 0.0026); cam.add(k); }
  // lens name ring
  const [rc, rx] = cnv(512, 512);
  rx.fillStyle = '#111'; rx.fillRect(0, 0, 512, 512); rx.fillStyle = '#e8e8e8'; rx.font = '500 30px "IBM Plex Mono"'; rx.textAlign = 'center';
  const label = '1:2.8  f=35mm  ·  PHOTOBOOTH  ·  N°01  ·';
  [...label].forEach((ch, i) => { rx.save(); rx.translate(256, 256); rx.rotate((i / label.length) * Math.PI * 2); rx.fillText(ch, 0, -205); rx.restore(); });
  const ringG = new THREE.RingGeometry(0.0158, 0.0198, 64);
  const uv = ringG.attributes.uv, pos = ringG.attributes.position;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.044 + 0.5, pos.getY(i) / 0.044 + 0.5);
  const nameRing = mesh(ringG, std('#ffffff', { map: tex(rc), roughness: 0.4 }), false); nameRing.position.set(-0.012, 0.037, 0.0482); cam.add(nameRing);
  // rangefinder window, strap lugs, hot shoe, rewind knob, speed dial
  const win = mesh(new RoundedBoxGeometry(0.016, 0.012, 0.003, 2, 0.001), std('#d9e2e8', { metalness: 0.3, roughness: 0.12 })); win.position.set(-0.05, 0.065, 0.0235); cam.add(win);
  [-1, 1].forEach(s => { const lug = mesh(new THREE.TorusGeometry(0.0045, 0.0012, 8, 20), chrome); lug.rotation.y = Math.PI / 2; lug.position.set(s * 0.0695, 0.064, 0); cam.add(lug); });
  const shoe = mesh(new THREE.BoxGeometry(0.02, 0.003, 0.018), chrome); shoe.position.set(0, 0.0795, 0); cam.add(shoe);
  [-0.0085, 0.0085].forEach(x => { const rail = mesh(new THREE.BoxGeometry(0.0025, 0.002, 0.018), chrome); rail.position.set(x, 0.082, 0); cam.add(rail); });
  const rewind = mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.008, 40), steel); rewind.position.set(-0.046, 0.082, 0); cam.add(rewind);
  for (const y of [0.08, 0.0825, 0.085]) { const k = mesh(new THREE.TorusGeometry(0.0096, 0.0006, 6, 40), dark, false); k.rotation.x = Math.PI / 2; k.position.set(-0.046, y, 0); cam.add(k); }
  const [dc, dx] = cnv(256, 256);
  dx.fillStyle = '#e9ebed'; dx.fillRect(0, 0, 256, 256); dx.fillStyle = '#222'; dx.font = '600 22px "IBM Plex Mono"'; dx.textAlign = 'center';
  ['B', '1000', '500', '250', '125', '60', '30', '15'].forEach((t, i) => { dx.save(); dx.translate(128, 128); dx.rotate((i / 8) * Math.PI * 2); dx.fillStyle = t === '60' ? '#b8402f' : '#222'; dx.fillText(t, 0, -84); dx.restore(); });
  const dial = mesh(new THREE.CircleGeometry(0.0115, 40), std('#ffffff', { map: tex(dc), metalness: 0.3, roughness: 0.35 }), false); dial.rotation.x = -Math.PI / 2; dial.position.set(0.035, 0.0882, 0); cam.add(dial);
  // engraved name on the top plate
  const [nc, nx] = cnv(512, 64);
  nx.clearRect(0, 0, 512, 64); nx.fillStyle = '#6a6e73'; nx.font = '600 34px "IBM Plex Mono"'; nx.textAlign = 'center'; nx.letterSpacing = '10px'; nx.fillText('PHOTOBOOTH', 256, 44);
  const name = mesh(new THREE.PlaneGeometry(0.045, 0.0056), new THREE.MeshStandardMaterial({ map: tex(nc), transparent: true, metalness: 0.5, roughness: 0.4 }), false);
  name.position.set(-0.004, 0.0715, 0.0234); cam.add(name);
}

/* ───────────── lamp ───────────── */
function helix(a, b, off, r, turns, s0, s1) {
  const axis = new THREE.Vector3().subVectors(b, a), dirn = axis.clone().normalize();
  const u = new THREE.Vector3().crossVectors(dirn, v3(0, 0, 1)).normalize(), w = new THREE.Vector3().crossVectors(dirn, u);
  const pts = [];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240, ang = t * turns * Math.PI * 2;
    pts.push(a.clone().addScaledVector(axis, s0 + (s1 - s0) * t).add(off).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, 0.0007, 5);
}
function lampDetails(lamp, { p0, p1, p2, dir }, DESK_Y) {
  const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p1, p0), new THREE.Vector3().subVectors(p2, p1)).normalize();
  // springs running beside each arm
  const offFor = (a, b) => new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a).normalize(), n).multiplyScalar(0.013);
  lamp.add(mesh(helix(p0, p1, offFor(p0, p1), 0.0042, 22, 0.12, 0.45), steel));
  lamp.add(mesh(helix(p1, p2, offFor(p1, p2).negate(), 0.0042, 20, 0.15, 0.5), steel));
  lamp.add(cylBetween(p0.clone().add(offFor(p0, p1)).lerp(p1, 0.04), p0.clone().add(offFor(p0, p1)).lerp(p1, 0.12), 0.0008, steel));
  // tension knobs on the joints
  [p1, p2].forEach(p => {
    const k = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 24), std('#2e3033', { metalness: 0.45, roughness: 0.4 }));
    k.quaternion.setFromUnitVectors(v3(0, 1, 0), n); k.position.copy(p).addScaledVector(n, 0.014); lamp.add(k);
  });
  // switch on the shade cap
  const sw = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 16), chrome);
  sw.position.copy(p2).addScaledVector(dir, -0.012).add(v3(0, 0.022, 0)); lamp.add(sw);
  // rubber foot + stepped base
  const foot = mesh(new THREE.CylinderGeometry(0.083, 0.083, 0.003, 64), dark); foot.position.set(p0.x, DESK_Y + 0.0015, p0.z); lamp.add(foot);
  const step = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.012, 48), steel); step.position.set(p0.x, DESK_Y + 0.025, p0.z); lamp.add(step);
  // cord across the desk and over the back edge
  const cord = new THREE.CatmullRomCurve3([
    v3(p0.x + 0.01, DESK_Y + 0.006, p0.z - 0.07), v3(p0.x - 0.03, DESK_Y + 0.0028, p0.z - 0.13), v3(p0.x - 0.1, DESK_Y + 0.0028, 0.07),
    v3(p0.x - 0.16, DESK_Y + 0.0028, 0.03), v3(p0.x - 0.19, DESK_Y + 0.002, 0.012), v3(p0.x - 0.2, DESK_Y - 0.06, 0.006),
  ]);
  lamp.add(mesh(new THREE.TubeGeometry(cord, 80, 0.0026, 8), std('#232325', { roughness: 0.7 })));
}

/* ───────────── window ───────────── */
function windowDetails(scene, LEFT_X) {
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.72), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0, thickness: 0.004, ior: 1.5, transparent: true, opacity: 1 }));
  glass.rotation.y = Math.PI / 2; glass.position.set(LEFT_X - 0.07, 1.36, 0.37); glass.castShadow = false; scene.add(glass);
  const latch = mesh(new RoundedBoxGeometry(0.012, 0.04, 0.012, 2, 0.003), chrome); latch.position.set(LEFT_X - 0.028, 1.3, 0.37 + 0.02); scene.add(latch);
  // curtain rod
  const rodX = LEFT_X + 0.07;
  scene.add(cylBetween(v3(rodX, 1.84, 0.0), v3(rodX, 1.84, 1.02), 0.0065, chrome, 20));
  [0.0, 1.02].forEach(z => { const f = mesh(new THREE.SphereGeometry(0.013, 20, 14), chrome); f.position.set(rodX, 1.84, z); scene.add(f); });
  [0.04, 0.98].forEach(z => scene.add(cylBetween(v3(LEFT_X, 1.84, z), v3(rodX, 1.84, z), 0.004, chrome)));
  // sheer curtain gathered at the right of the window
  const W = 0.24, H = 0.98;
  const g = new THREE.PlaneGeometry(W, H, 48, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), y = p.getY(i);
    const fold = Math.sin((u / W) * Math.PI * 9) * 0.014 * (0.7 + 0.3 * Math.cos(y * 3));
    p.setXYZ(i, fold, y, u);
  }
  g.computeVertexNormals();
  const curtain = mesh(g, std('#f8f5ef', { roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }), true, true);
  curtain.position.set(rodX, 1.84 - H / 2, 0.85); scene.add(curtain);
  for (let i = 0; i < 9; i++) { const r = mesh(new THREE.TorusGeometry(0.009, 0.0016, 6, 16), chrome, false); r.rotation.y = Math.PI / 2; r.position.set(rodX, 1.84, 0.85 - W / 2 + (i * W) / 8); scene.add(r); }
}

/* ───────────── props ───────────── */
function props(scene, DESK_Y) {
  // mug
  const mug = new THREE.Group(); mug.position.set(0.2, DESK_Y, 0.31); mug.rotation.y = -0.7; scene.add(mug);
  const prof = [v3(0, 0, 0), v3(0.033, 0, 0), v3(0.037, 0.004, 0), v3(0.038, 0.09, 0), v3(0.0345, 0.0905, 0), v3(0.034, 0.01, 0), v3(0, 0.009, 0)].map(v => new THREE.Vector2(v.x, v.y));
  const ceramic = std('#f1ece3', { roughness: 0.32 });
  mug.add(mesh(new THREE.LatheGeometry(prof, 64), ceramic));
  const stripe = mesh(new THREE.CylinderGeometry(0.0382, 0.0382, 0.007, 64, 1, true), std('#8aa2b8', { roughness: 0.35 })); stripe.position.y = 0.072; mug.add(stripe);
  const coffee = mesh(new THREE.CircleGeometry(0.0342, 48), std('#3a281d', { roughness: 0.12 }), false); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.074; mug.add(coffee);
  const handle = mesh(new THREE.TorusGeometry(0.022, 0.0058, 14, 32, Math.PI), ceramic); handle.rotation.z = -Math.PI / 2; handle.position.set(0.037, 0.047, 0); mug.add(handle);

  // a short stack of books
  const books = new THREE.Group(); books.position.set(0.98, DESK_Y, 0.2); books.rotation.y = -0.12; scene.add(books);
  const pagesTex = (() => { const [c, x] = cnv(256, 64); x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 256, 64); for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(120,100,70,${0.05 + Math.random() * 0.08})`; x.fillRect(0, i, 256, 1); } return tex(c); })();
  const pages = std('#ffffff', { map: pagesTex, roughness: 0.95 });
  let y = 0;
  [['THE ODYSSEY', '#7e8a6e', 0.21, 0.15, 0.034, 0.05], ['LETTERS', '#a45a3f', 0.19, 0.135, 0.026, -0.08], ['POEMS', '#5c6676', 0.2, 0.14, 0.022, 0.03]].forEach(([title, col, w, d, h, rot]) => {
    const [c, x] = cnv(512, 80);
    x.fillStyle = col; x.fillRect(0, 0, 512, 80); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 6, 512, 3); x.fillRect(0, 71, 512, 3);
    x.fillStyle = '#efe6d2'; x.font = '600 38px "Courier Prime"'; x.textAlign = 'center'; x.letterSpacing = '6px'; x.fillText(title, 256, 52);
    const cover = std(col, { roughness: 0.7 });
    const b = mesh(new RoundedBoxGeometry(w, h, d, 2, 0.002), [pages, pages, cover, cover, std('#ffffff', { map: tex(c), roughness: 0.7 }), pages]);
    b.position.y = y + h / 2; b.rotation.y = rot; books.add(b); y += h;
  });

  // tape roll
  const tape = new THREE.Group(); tape.position.set(0.95, DESK_Y, 0.56); scene.add(tape);
  const tapeMat = new THREE.MeshPhysicalMaterial({ color: '#c8a46c', roughness: 0.25, transmission: 0.25, thickness: 0.02, side: THREE.DoubleSide });
  const outer = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.024, 64, 1, true), tapeMat); outer.position.y = 0.012; tape.add(outer);
  [0.0005, 0.0235].forEach(yy => { const r = mesh(new THREE.RingGeometry(0.031, 0.045, 64), tapeMat); r.rotation.x = -Math.PI / 2; r.position.y = yy; tape.add(r); });
  const core = mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.025, 48, 1, true), std('#bfa27a', { roughness: 0.9, side: THREE.DoubleSide })); core.position.y = 0.0125; tape.add(core);

  // a pencil lying in front of the typewriter
  const pencil = new THREE.Group(); pencil.position.set(-0.362, DESK_Y + 0.1, 0.244); pencil.rotation.set(0.12, 0, Math.PI / 2 + 0.14); // standing in the pen cup scene.add(pencil);
  const body = mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.15, 6), std('#2f3a4a', { roughness: 0.45 })); body.rotation.z = Math.PI / 2; pencil.add(body);
  const wood = mesh(new THREE.ConeGeometry(0.0042, 0.016, 6), std('#e3c79a', { roughness: 0.8 })); wood.rotation.z = -Math.PI / 2; wood.position.x = 0.083; pencil.add(wood);
  const lead = mesh(new THREE.ConeGeometry(0.0013, 0.005, 8), dark); lead.rotation.z = -Math.PI / 2; lead.position.x = 0.0905; pencil.add(lead);
  const ferrule = mesh(new THREE.CylinderGeometry(0.0044, 0.0044, 0.01, 12), chrome); ferrule.rotation.z = Math.PI / 2; ferrule.position.x = -0.08; pencil.add(ferrule);
  const eraser = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 12), std('#d58a86', { roughness: 0.9 })); eraser.rotation.z = Math.PI / 2; eraser.position.x = -0.089; pencil.add(eraser);
  return { books, tape };
}

/* ───────────── pinned paper on the wall ───────────── */
function pin(parent, x, y) {
  const head = mesh(new THREE.SphereGeometry(0.0055, 16, 12), std('#c0443a', { roughness: 0.3 })); head.position.set(x, y, 0.009); parent.add(head);
}
function wallPins(scene) {
  // a typed note
  const [c, x] = cnv(400, 520);
  x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, 400, 520);
  x.fillStyle = '#1f1e1c'; x.font = 'bold 26px "Courier Prime"'; x.fillText('THINGS TO TELL YOU', 34, 70);
  x.fillStyle = '#9b958b'; x.fillRect(34, 86, 332, 2);
  x.font = '24px "Courier Prime"'; x.fillStyle = '#2c2b29';
  ['1. the bakery reopened', '2. found your scarf', '3. new song (track 4)', '4. 19 more sleeps', '5. that dream again'].forEach((t, i) => x.fillText(t, 34, 140 + i * 50));
  x.fillStyle = '#b3261e'; x.fillText('— N', 300, 470);
  const note = mesh(new THREE.PlaneGeometry(0.095, 0.124), std('#ffffff', { map: tex(c), roughness: 0.9 }), true, true);
  const noteG = new THREE.Group(); noteG.position.set(-0.27, 1.21, 0); scene.add(noteG);
  note.position.z = 0.002; note.rotation.z = 0.035; noteG.add(note); pin(noteG, 0, 0.052);
  // a small instant photo
  const [pc, px] = cnv(340, 400);
  px.fillStyle = '#f6f4ef'; px.fillRect(0, 0, 340, 400);
  const g = px.createLinearGradient(0, 20, 0, 300); g.addColorStop(0, '#9cc0dc'); g.addColorStop(0.55, '#f2d7b4'); g.addColorStop(0.56, '#5f86a3'); g.addColorStop(1, '#3d5f7a');
  px.fillStyle = g; px.fillRect(20, 20, 300, 290);
  px.fillStyle = 'rgba(255,240,210,.9)'; px.beginPath(); px.arc(220, 160, 18, 0, 7); px.fill();
  px.fillStyle = 'rgba(40,40,50,.75)'; px.fillRect(120, 230, 8, 26); px.fillRect(134, 228, 8, 28);
  px.fillStyle = '#4a4642'; px.font = 'italic 26px "Courier Prime"'; px.fillText('us · summer', 30, 360);
  const photo = mesh(new THREE.PlaneGeometry(0.075, 0.088), std('#ffffff', { map: tex(pc), roughness: 0.6 }), true, true);
  const photoG = new THREE.Group(); photoG.position.set(0.25, 1.27, 0); scene.add(photoG);
  photo.position.z = 0.002; photo.rotation.z = -0.06; photoG.add(photo); pin(photoG, -0.002, 0.04);
  return { note: noteG, photo: photoG };
}
