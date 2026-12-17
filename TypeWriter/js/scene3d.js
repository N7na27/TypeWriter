// The desk, in real 3D. Units are metres; the desk top is at y = 0.75,
// the back wall is the plane z = 0, the window is in the left wall (x = -0.9).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as geo from './geo.js';
import { drawPaper, fontsReady } from './paper-canvas.js';
import { addDetails } from './details3d.js';
import { buildTypewriter, TW_BODY } from './typewriter3d.js';
import { buildStudio } from './studio3d.js';

const DESK_Y = 0.75;
const SLOT_Y = 1.115;          // centre line of the wall slot
const PAPER_Z = 0.031;         // paper hangs just in front of the plate
const M_PER_PX = 0.00027;      // a 300 px receipt is ~80 mm wide
const HANG_MAX = 0.3;          // longest visible hanging length
const LEFT_X = -0.9;

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const VIEWS = {
  home:       { pos: v3(0.06, 1.17, 1.27), target: v3(0.06, 0.96, 0.2) },
  typewriter: { pos: v3(-0.08, 1.07, 0.82), target: v3(-0.08, 0.83, 0.32) },
  plate:      { pos: v3(0, 1.2, 0.5),     target: v3(0, 1.06, 0) },
  box:        { pos: v3(0.66, 1.06, 0.88), target: v3(0.66, 0.8, 0.32) },
  camera:     { pos: v3(0.33, 0.96, 0.86), target: v3(0.33, 0.79, 0.44) },
  clocks:     { pos: v3(0.65, 1.36, 0.6), target: v3(0.65, 1.35, 0) },
};
const HOME_TARGET = VIEWS.home.target.clone(), HOME_OFFSET = VIEWS.home.pos.clone().sub(VIEWS.home.target);
const LABELS = { typewriter: 'write', camera: 'photobooth', box: 'our box', plate: 'the slot', clocks: 'time' };

const PHASES = {
  morning: { sky: ['#a9c8e6', '#f6dfc0'], sun: '#ffa85c', si: 3.5, dir: [-0.9, 0.33, 0.5],  hemi: 0.9,  env: 0.35, bg: '#e7e2d9', disc: [0.75, 0.32] },
  day:     { sky: ['#86b6e2', '#e4eef6'], sun: '#ffb062', si: 3.9, dir: [-0.8, 0.62, 0.18], hemi: 1.15, env: 0.55,  bg: '#ebe6de', disc: [0.45, 0.78] },
  golden:  { sky: ['#e39a65', '#f7d6a0'], sun: '#ffa962', si: 3.4, dir: [-0.95, 0.24, 0.08], hemi: 0.7, env: 0.3,  bg: '#e6d9c6', disc: [0.3, 0.25] },
  dusk:    { sky: ['#56649a', '#df9f88'], sun: '#f5946e', si: 1.0, dir: [-1, 0.12, 0.02],   hemi: 0.4,  env: 0.18, bg: '#b8aeb0', disc: [0.25, 0.1] },
  night:   { sky: ['#0f1530', '#2c3456'], sun: '#9db2e6', si: 0.45, dir: [-0.8, 0.6, 0.3],  hemi: 0.16, env: 0.07, bg: '#3a3a44', disc: [0.6, 0.7], moon: true },
};

/* ───────────── small helpers ───────────── */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
function mesh(g, m, cast = true, receive = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = receive; return x; }
function texFrom(c, repeat) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function cylBetween(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 20), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
  return m;
}
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ───────────── procedural textures ───────────── */
function plasterTexture() {
  const [c, x] = cnv(512, 512);
  x.fillStyle = '#efebe4'; x.fillRect(0, 0, 512, 512);
  const d = x.getImageData(0, 0, 512, 512);
  for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 10; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  x.putImageData(d, 0, 0);
  return texFrom(c, [3, 2]);
}
function woodTexture() {
  const [c, x] = cnv(2048, 512);
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#e6d6bd'); g.addColorStop(1, '#ead9c1');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  const r = rng(7);
  for (let i = 0; i < 260; i++) {
    const y = r() * 512, amp = 2 + r() * 6, f = 0.002 + r() * 0.004, ph = r() * 6;
    x.strokeStyle = `rgba(${150 + r() * 30},${110 + r() * 20},${70},${0.04 + r() * 0.07})`;
    x.lineWidth = 0.6 + r() * 1.8; x.beginPath();
    for (let px = 0; px <= 2048; px += 16) { const yy = y + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, yy) : x.moveTo(px, yy); }
    x.stroke();
  }
  return texFrom(c, [1, 1]);
}
function brushedTexture(w = 1024, h = 512, base = '#d9dcdf') {
  const [c, x] = cnv(w, h);
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const r = rng(3);
  for (let i = 0; i < 1800; i++) {
    const y = r() * h, l = 40 + r() * 400, xs = r() * w;
    x.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.03 + r() * 0.07})`;
    x.lineWidth = 0.5 + r(); x.beginPath(); x.moveTo(xs, y); x.lineTo(xs + l, y); x.stroke();
  }
  return [c, x];
}

/* ───────────── the scene ───────────── */
export async function createScene(canvas, h) {
  await fontsReady();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ebe6de');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
  camera.position.copy(VIEWS.home.pos);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(VIEWS.home.target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  // shift + drag (or right-drag / two-finger drag) slides the whole view
  controls.enablePan = true; controls.screenSpacePanning = true; controls.panSpeed = 0.8; controls.zoomToCursor = true;
  controls.minDistance = 0.2; controls.maxDistance = 1.5;
  controls.minAzimuthAngle = -0.75; controls.maxAzimuthAngle = 0.75;
  controls.minPolarAngle = 0.95; controls.maxPolarAngle = 1.72;
  controls.rotateSpeed = 0.45; controls.zoomSpeed = 0.9;
  controls.update();
  // Shift held → the left button slides the view instead of turning it
  let shiftHeld = false;
  const setPanMode = on => { controls.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; canvas.style.cursor = on ? 'move' : ''; };
  addEventListener('keydown', e => { if (e.key === 'Shift') { shiftHeld = true; setPanMode(true); } });
  addEventListener('keyup', e => { if (e.key === 'Shift') { shiftHeld = false; setPanMode(false); } });
  addEventListener('blur', () => { shiftHeld = false; setPanMode(false); });
  canvas.addEventListener('pointerdown', e => setPanMode(e.shiftKey || shiftHeld), { capture: true });

  /* lights */
  const hemi = new THREE.HemisphereLight('#e9edf2', '#cfc6b8', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3df', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  sun.target.position.set(0, 0.95, 0.2);
  scene.add(sun, sun.target);

  /* room */
  const wallMat = std('#ece7df', { roughness: 0.95, map: plasterTexture() });
  scene.add(mesh(new THREE.BoxGeometry(4.2, 2.8, 0.1), wallMat)).children.at(-1).position.set(1.2, 1.4, -0.05);
  const ls = new THREE.Shape(); ls.moveTo(-0.1, 0); ls.lineTo(2.6, 0); ls.lineTo(2.6, 2.8); ls.lineTo(-0.1, 2.8); ls.closePath();
  const hole = new THREE.Path(); hole.moveTo(0.06, 1.0); hole.lineTo(0.68, 1.0); hole.lineTo(0.68, 1.72); hole.lineTo(0.06, 1.72); hole.closePath();
  ls.holes.push(hole);
  const lg = new THREE.ExtrudeGeometry(ls, { depth: 0.12, bevelEnabled: false }); lg.rotateY(-Math.PI / 2);
  const leftWall = mesh(lg, wallMat); leftWall.position.x = LEFT_X; scene.add(leftWall);
  // window frame
  const frameMat = std('#fbfaf7', { roughness: 0.55 });
  const fx = LEFT_X - 0.05, zc = 0.37, zw = 0.62, yc = 1.36, yh = 0.72;
  [[0.07, 0.04, zw, fx, 1.72 - 0.02, zc], [0.07, 0.04, zw, fx, 1.02, zc], [0.07, yh, 0.04, fx, yc, 0.08], [0.07, yh, 0.04, fx, yc, 0.66],
   [0.035, yh, 0.028, fx, yc, zc], [0.035, 0.028, zw, fx, 1.42, zc]].forEach(([w, hh, d, x, y, z]) => {
    const m = mesh(new RoundedBoxGeometry(w, hh, d, 2, 0.006), frameMat); m.position.set(x, y, z); scene.add(m);
  });
  const sill = mesh(new RoundedBoxGeometry(0.14, 0.026, 0.74, 2, 0.008), frameMat); sill.position.set(LEFT_X + 0.03, 0.99, zc); scene.add(sill);
  // sky outside
  const [skyC, skyX] = cnv(512, 512);
  const skyTex = texFrom(skyC);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  sky.position.set(-3.2, 1.6, 0.4); sky.rotation.y = Math.PI / 2; scene.add(sky);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 48), new THREE.MeshBasicMaterial({ color: '#fff6dc', toneMapped: false, transparent: true }));
  disc.rotation.y = Math.PI / 2; scene.add(disc);
  // floor
  const floor = mesh(new THREE.PlaneGeometry(8, 8), std('#cbbfa9', { roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // ceiling, so sunlight only enters through the window
  const ceiling = mesh(new THREE.BoxGeometry(5, 0.1, 4), wallMat); ceiling.position.set(1.4, 2.85, 1.8); scene.add(ceiling);
  // skirting
  const skirt = mesh(new THREE.BoxGeometry(4.2, 0.08, 0.015), frameMat); skirt.position.set(1.2, 0.04, 0.008); scene.add(skirt);

  /* desk */
  const woodMat = std('#ffffff', { roughness: 0.6, map: woodTexture() });
  const top = mesh(new RoundedBoxGeometry(2.12, 0.035, 0.78, 3, 0.008), woodMat); top.position.set(0.15, DESK_Y - 0.0175, 0.39); scene.add(top);
  const sideR = mesh(new THREE.BoxGeometry(0.03, DESK_Y - 0.035, 0.74), woodMat); sideR.position.set(1.18, (DESK_Y - 0.035) / 2, 0.39); scene.add(sideR);
  const modesty = mesh(new THREE.BoxGeometry(2.05, 0.42, 0.02), woodMat); modesty.position.set(0.15, DESK_Y - 0.25, 0.03); scene.add(modesty);

  const hitRoots = [];
  function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
  const hittable = (obj, name) => { obj.userData.hit = name; hitRoots.push(obj); return obj; };

  /* metals */
  const alu = std('#e4e6e8', { metalness: 0.85, roughness: 0.32 });
  const chrome = std('#f2f3f4', { metalness: 1, roughness: 0.15 });
  const black = std('#1c1c1e', { roughness: 0.6 });

  /* slot plate */
  const plate = hittable(new THREE.Group(), 'plate'); plate.position.set(0, 1.13, 0); scene.add(plate);
  const plateBody = mesh(new RoundedBoxGeometry(0.3, 0.13, 0.024, 4, 0.012), alu); plateBody.position.z = 0.012; plate.add(plateBody);
  const [plateC, plateX] = cnv(1200, 520);
  const plateTex = texFrom(plateC);
  const plateFace = mesh(new THREE.PlaneGeometry(0.285, 0.1235), std('#ffffff', { map: plateTex, metalness: 0.8, roughness: 0.35 }), false, true);
  plateFace.position.z = 0.0242; plate.add(plateFace);
  const slot = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.019, 0.016, 3, 0.009), new THREE.MeshBasicMaterial({ color: '#040404' }));
  slot.position.set(0, SLOT_Y - 1.13, 0.0185); plate.add(slot);
  const ledMat = new THREE.MeshStandardMaterial({ color: '#6d6258', emissive: '#000000', roughness: 0.3 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 16, 12), ledMat); led.position.set(0.122, 0.047, 0.025); plate.add(led);
  const ledLight = new THREE.PointLight('#ff6a40', 0, 0.25, 2); ledLight.position.set(0.122, 0.047, 0.04); plate.add(ledLight);
  [[-0.135, 0.053], [0.135, -0.053], [-0.135, -0.053]].forEach(([x, y]) => {
    const s = mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.002, 16), chrome); s.rotation.x = Math.PI / 2; s.position.set(x, y, 0.0248); plate.add(s);
  });
  let plateLabel = '';
  function drawPlate(label) {
    plateLabel = label;
    const [bc] = brushedTexture(1200, 520, '#dcdfe2');
    plateX.drawImage(bc, 0, 0);
    plateX.fillStyle = '#6f7378'; plateX.font = '500 30px "IBM Plex Mono"'; plateX.textAlign = 'center';
    plateX.letterSpacing = '9px';
    plateX.fillText(label.toUpperCase(), 600, 108);
    plateX.letterSpacing = '0px';
    // engraved rim around the slot
    plateX.strokeStyle = 'rgba(0,0,0,.25)'; plateX.lineWidth = 6;
    const rr = (x, y, w, hh, r) => { plateX.beginPath(); plateX.roundRect(x, y, w, hh, r); plateX.stroke(); };
    rr(140, 268, 920, 104, 52);
    plateX.strokeStyle = 'rgba(255,255,255,.6)'; plateX.lineWidth = 3; rr(144, 274, 912, 100, 50);
    plateTex.needsUpdate = true;
  }
  drawPlate('waiting for your person');

  /* plaque */
  const [plqC, plqX] = cnv(1024, 360);
  const plqTex = texFrom(plqC);
  const bronze = std('#6e6450', { metalness: 0.7, roughness: 0.4 });
  const plaque = mesh(new THREE.BoxGeometry(0.24, 0.085, 0.012), [bronze, bronze, bronze, bronze, std('#ffffff', { map: plqTex, metalness: 0.55, roughness: 0.45 }), bronze]);
  plaque.position.set(0, 1.315, 0.006); scene.add(plaque);
  function drawPlaque(initials) {
    const g = plqX.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, '#3b3631'); g.addColorStop(1, '#25211d');
    plqX.fillStyle = g; plqX.fillRect(0, 0, 1024, 360);
    plqX.strokeStyle = '#c4b28f'; plqX.lineWidth = 22; plqX.strokeRect(11, 11, 1002, 338);
    plqX.strokeStyle = '#6e6450'; plqX.lineWidth = 6; plqX.strokeRect(26, 26, 972, 308);
    plqX.textAlign = 'center'; plqX.fillStyle = '#000'; plqX.font = '150px "Pinyon Script"';
    plqX.fillText('with love', 512, 212); plqX.fillStyle = '#e8d8b1'; plqX.fillText('with love', 512, 206);
    plqX.font = '500 30px "IBM Plex Mono"'; plqX.letterSpacing = '14px'; plqX.fillStyle = '#b9a888';
    plqX.fillText((initials || '').toUpperCase(), 512, 290); plqX.letterSpacing = '0px';
    plqTex.needsUpdate = true;
  }
  drawPlaque('');

  /* clocks */
  const clocks = hittable(new THREE.Group(), 'clocks'); scene.add(clocks);
  // number clocks: a small white block with a dark glass display
  const faces = [0.54, 0.76].map(x => {
    const g = new THREE.Group(); g.position.set(x, 1.38, 0); clocks.add(g);
    const body = mesh(new RoundedBoxGeometry(0.19, 0.1, 0.03, 4, 0.01), std('#f4f2ee', { roughness: 0.45 })); body.position.z = 0.015; g.add(body);
    const [fc, fxx] = cnv(1024, 448); const ft = texFrom(fc);
    const face = mesh(new THREE.PlaneGeometry(0.174, 0.076), new THREE.MeshPhysicalMaterial({ map: ft, emissiveMap: ft, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.12, clearcoat: 1 }), false, true);
    face.position.z = 0.0305; g.add(face);
    return { fc, fxx, ft };
  });
  const [ovC, ovX] = cnv(1024, 80); const ovT = texFrom(ovC);
  const ovPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.033), new THREE.MeshStandardMaterial({ map: ovT, transparent: true, roughness: 1 }));
  ovPlane.position.set(0.65, 1.295, 0.001); scene.add(ovPlane);
  function drawClock(f, info) {
    const x = f.fxx, W = 1024, H = 448;
    x.fillStyle = '#121214'; x.fillRect(0, 0, W, H);
    const sheen = x.createLinearGradient(0, 0, W, H); sheen.addColorStop(0, 'rgba(255,255,255,.06)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = sheen; x.fillRect(0, 0, W, H);
    x.textAlign = 'center';
    x.fillStyle = '#8f8a82'; x.font = '500 38px "IBM Plex Mono"'; x.letterSpacing = '10px';
    x.fillText(`${(info?.label || '').toUpperCase()} · ${(info?.city || '—').toUpperCase()}`, W / 2, 78);
    if (info?.tz) {
      const { h: hh, m, s } = geo.localParts(Date.now(), info.tz);
      x.letterSpacing = '6px'; x.font = '500 220px "IBM Plex Mono"';
      x.fillStyle = 'rgba(244,234,214,.06)'; x.fillText('88:88', W / 2, 300); // unlit segments
      x.fillStyle = '#f6ecd8'; x.fillText(`${String(hh).padStart(2, '0')}${s % 2 ? ' ' : ':'}${String(m).padStart(2, '0')}`, W / 2, 300);
      const day = new Intl.DateTimeFormat('en-GB', { timeZone: info.tz, weekday: 'short', day: 'numeric', month: 'short' }).format(Date.now());
      x.fillStyle = '#8f8a82'; x.font = '500 36px "IBM Plex Mono"'; x.letterSpacing = '6px';
      x.fillText(`${geo.tzAbbr(Date.now(), info.tz)} · ${day}`.toUpperCase(), W / 2, 392);
    } else {
      x.fillStyle = '#6d6862'; x.font = '500 60px "IBM Plex Mono"'; x.letterSpacing = '6px'; x.fillText('NOT HERE YET', W / 2, 270);
    }
    x.letterSpacing = '0px'; f.ft.needsUpdate = true;
  }
  function drawOverlap(text) {
    ovX.clearRect(0, 0, 1024, 80); ovX.textAlign = 'center'; ovX.fillStyle = '#5d5955'; ovX.font = 'italic 40px "Courier Prime"';
    ovX.fillText(text || '', 512, 52); ovT.needsUpdate = true;
  }

  /* lamp */
  const lampMetal = std('#dadde0', { metalness: 0.9, roughness: 0.28 });
  const lamp = new THREE.Group(); scene.add(lamp);
  const lbase = mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.02, 64), lampMetal); lbase.position.set(-0.62, DESK_Y + 0.01, 0.27); lamp.add(lbase);
  const p0 = v3(-0.62, DESK_Y + 0.02, 0.27), p1 = v3(-0.69, 1.12, 0.19), p2 = v3(-0.45, 1.25, 0.29);
  lamp.add(cylBetween(p0, p1, 0.0055, lampMetal), cylBetween(p1, p2, 0.0055, lampMetal));
  lamp.add(cylBetween(p0.clone().add(v3(0.012, 0, 0)), p1.clone().add(v3(0.012, 0, 0)), 0.002, chrome));
  [p0, p1, p2].forEach(p => { const j = mesh(new THREE.SphereGeometry(0.011, 20, 16), lampMetal); j.position.copy(p); lamp.add(j); });
  const lampAim = v3(-0.2, DESK_Y, 0.38);
  const dir = new THREE.Vector3().subVectors(lampAim, p2).normalize();
  const coneG = new THREE.ConeGeometry(0.078, 0.13, 48, 1, true); coneG.translate(0, -0.065, 0);
  const shade = mesh(coneG, std('#2e3033', { metalness: 0.45, roughness: 0.42, side: THREE.DoubleSide }));
  shade.position.copy(p2); shade.quaternion.setFromUnitVectors(v3(0, -1, 0), dir); lamp.add(shade);
  const cap = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.03, 32), std('#2e3033', { metalness: 0.45, roughness: 0.42 }));
  cap.position.copy(p2); cap.quaternion.copy(shade.quaternion); lamp.add(cap);
  const rimG = new THREE.TorusGeometry(0.0775, 0.003, 10, 64); rimG.rotateX(Math.PI / 2); rimG.translate(0, -0.13, 0);
  const rimM = mesh(rimG, chrome); rimM.position.copy(p2); rimM.quaternion.copy(shade.quaternion); lamp.add(rimM);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff7e6', emissive: '#ffd79a', emissiveIntensity: 0, roughness: 0.2 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 18), bulbMat); bulb.position.copy(p2).addScaledVector(dir, 0.085); lamp.add(bulb);
  const spot = new THREE.SpotLight('#ffd6a0', 0, 3, 0.72, 0.6, 2);
  spot.position.copy(p2).addScaledVector(dir, 0.06); spot.target.position.copy(lampAim);
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0006; spot.shadow.normalBias = 0.01;
  scene.add(spot, spot.target);

  /* pen cup */
  const cup = new THREE.Group(); cup.position.set(-0.37, DESK_Y, 0.25); scene.add(cup);
  const ceramic = std('#efe9de', { roughness: 0.45, side: THREE.DoubleSide });
  const cupBody = mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.1, 40, 1, true), ceramic); cupBody.position.y = 0.05; cup.add(cupBody);
  const cupBottom = mesh(new THREE.CircleGeometry(0.031, 40), ceramic); cupBottom.rotation.x = -Math.PI / 2; cupBottom.position.y = 0.004; cup.add(cupBottom);
  const band = mesh(new THREE.CylinderGeometry(0.0342, 0.0338, 0.008, 40, 1, true), std('#8aa2b8', { roughness: 0.5 })); band.position.y = 0.07; cup.add(band);
  [['#2f3a4a', -0.012, -0.004, 0.17, 0.25], ['#c2a36b', 0.006, 0.01, 0.16, -0.1], ['#8aa2b8', 0.012, -0.01, 0.15, -0.3]].forEach(([c, x, z, len, tilt]) => {
    const a = v3(x, 0.01, z), b = v3(x + Math.sin(tilt) * len, 0.01 + Math.cos(tilt) * len, z + 0.02);
    cup.add(cylBetween(a, b, 0.0035, std(c, { roughness: 0.5 })));
  });

  /* typewriter */
  const tw = hittable(new THREE.Group(), 'typewriter'); tw.position.set(-0.08, DESK_Y, 0.33); tw.rotation.y = 0.04; scene.add(tw);
  const twModel = buildTypewriter(tw);

  /* photobooth camera */
  const cam = hittable(new THREE.Group(), 'camera'); cam.position.set(0.33, DESK_Y, 0.46); cam.rotation.y = -0.22; scene.add(cam);
  const camSilver = std('#e8eaec', { metalness: 0.85, roughness: 0.3 });
  const cbody = mesh(new RoundedBoxGeometry(0.135, 0.078, 0.046, 4, 0.012), camSilver); cbody.position.y = 0.039; cam.add(cbody);
  const leather = mesh(new RoundedBoxGeometry(0.137, 0.036, 0.0475, 3, 0.006), std('#262628', { roughness: 0.95 })); leather.position.y = 0.035; cam.add(leather);
  const lensRing = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 48), camSilver); lensRing.rotation.x = Math.PI / 2; lensRing.position.set(-0.012, 0.037, 0.034); cam.add(lensRing);
  const lensIn = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.026, 48), black); lensIn.rotation.x = Math.PI / 2; lensIn.position.set(-0.012, 0.037, 0.035); cam.add(lensIn);
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#1d2836', roughness: 0.04, metalness: 0.3, clearcoat: 1 });
  const lensGlass = mesh(new THREE.SphereGeometry(0.016, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassM); lensGlass.rotation.x = Math.PI / 2; lensGlass.position.set(-0.012, 0.037, 0.046); lensGlass.scale.y = 0.35; cam.add(lensGlass);
  const dial = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 32), camSilver); dial.position.set(0.035, 0.083, 0); cam.add(dial);
  const shutter = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.007, 20), std('#b8402f', { roughness: 0.4 })); shutter.position.set(0.012, 0.081, 0.004); cam.add(shutter);
  const vf = mesh(new THREE.BoxGeometry(0.03, 0.014, 0.004), std('#2b2d30', { roughness: 0.2, metalness: 0.3 })); vf.position.set(0.038, 0.062, 0.0235); cam.add(vf);

  const extras = addDetails({ scene, tw, cam, lamp, lampPts: { p0, p1, p2, dir }, DESK_Y, LEFT_X });

  // models built in Blender live in models/*.glb; hosts that can't serve .glb get the same file base64-wrapped in JSON
  function loadModel(name, done, failed = () => {}) {
    new GLTFLoader().load(new URL(`../models/${name}.glb`, import.meta.url).href, done, undefined, () =>
      fetch(new URL(`../models/${name}.glb.json`, import.meta.url)).then(r => r.json())
        .then(j => new GLTFLoader().parse(Uint8Array.from(atob(j.glb), c => c.charCodeAt(0)).buffer, '', done, failed)).catch(failed));
  }
  /* Justin's desk gets the X-T50 (modelled in Blender, models/xt50.glb); the classic desk keeps the film camera */
  const camClassic = new THREE.Group(); [...cam.children].forEach(c => camClassic.add(c)); cam.add(camClassic);
  const camXT = new THREE.Group(); camXT.visible = false; cam.add(camXT);
  const placeXT = g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // normalise to the real X-T50 size: the body (top plate, without the strap rings) is 123.8 mm wide; centred, sitting on the desk
    g.scene.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g.scene);
    let plate = null; g.scene.traverse(o => { if (!plate && /^Top.?plate/i.test(o.name)) plate = o; });
    const bodyW = plate ? new THREE.Box3().setFromObject(plate).getSize(new THREE.Vector3()).x : b.getSize(new THREE.Vector3()).x * 123.8 / 140.4;
    const k = 0.1238 / bodyW;
    g.scene.scale.setScalar(k);
    g.scene.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k);
    camXT.add(g.scene);
  };
  const xtFailed = () => { camXT.userData.failed = true; camXT.visible = false; camClassic.visible = true; };
  loadModel('xt50', placeXT, xtFailed);

  /* desk styles: 'classic' (the original) and 'studio' (Justin's setup) */
  const studio = buildStudio({ scene, DESK_Y, bulbMat });
  const classicOnly = [lamp, sideR, modesty, extras.books, extras.tape];
  // wall pieces: on the studio desk they sit behind the LED lamp, left of the monitor
  const WALL = {
    classic: { dx: 0, note: [-0.27, 1.21], photo: [0.25, 1.27] },
    studio: { dx: -0.32, note: [-0.6, 1.2], photo: [-0.07, 1.3] },
  };
  const plateView = { pos: VIEWS.plate.pos.clone(), target: VIEWS.plate.target.clone() };
  // on the studio desk the clocks live on the monitor screen
  const [scrC, scrX] = cnv(1400, 800); const scrT = texFrom(scrC);
  studio.screen.material = new THREE.MeshPhysicalMaterial({ map: scrT, emissiveMap: scrT, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 });
  hittable(studio.screen, 'clocks');
  const clockView = { pos: VIEWS.clocks.pos.clone(), target: VIEWS.clocks.target.clone() };
  function drawScreen(me, them, overlap) {
    const x = scrX, W = 1400, H = 800;
    const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1c2430'); bg.addColorStop(0.55, '#2c3340'); bg.addColorStop(1, '#3d3a3f');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const glow = x.createRadialGradient(W * 0.8, H * 0.15, 20, W * 0.8, H * 0.15, 700); glow.addColorStop(0, 'rgba(255,196,150,.22)'); glow.addColorStop(1, 'rgba(255,196,150,0)');
    x.fillStyle = glow; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(W / 2 - 1, 210, 2, 300);
    [[me, W * 0.25], [them, W * 0.75]].forEach(([info, cx]) => {
      x.textAlign = 'center';
      x.fillStyle = 'rgba(240,233,220,.7)'; x.font = '500 36px "IBM Plex Mono"'; x.letterSpacing = '10px';
      x.fillText(`${(info?.label || '').toUpperCase()} · ${(info?.city || '—').toUpperCase()}`, cx, 220);
      if (info?.tz) {
        const { h: hh, m } = geo.localParts(Date.now(), info.tz);
        x.fillStyle = '#f6efe2'; x.font = '300 190px "IBM Plex Mono"'; x.letterSpacing = '4px';
        x.fillText(`${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`, cx, 410);
        const day = new Intl.DateTimeFormat('en-GB', { timeZone: info.tz, weekday: 'short', day: 'numeric', month: 'short' }).format(Date.now());
        x.fillStyle = 'rgba(240,233,220,.6)'; x.font = '400 34px "IBM Plex Mono"'; x.letterSpacing = '3px';
        x.fillText(`${day} · ${geo.tzAbbr(Date.now(), info.tz)}`, cx, 480);
      } else { x.fillStyle = 'rgba(240,233,220,.45)'; x.font = '400 60px "IBM Plex Mono"'; x.letterSpacing = '6px'; x.fillText('not here yet', cx, 390); }
    });
    x.letterSpacing = '0px'; x.textAlign = 'center'; x.fillStyle = 'rgba(246,239,226,.85)'; x.font = 'italic 46px "Courier Prime"';
    x.fillText(overlap || '', W / 2, 640);
    scrT.needsUpdate = true;
  }
  function placeWall(st) {
    clocks.visible = ovPlane.visible = st === 'classic';
    if (st === 'studio') { VIEWS.clocks.pos.set(0.3, 1.08, 0.75); VIEWS.clocks.target.set(0.3, 1.04, 0.1); }
    else { VIEWS.clocks.pos.copy(clockView.pos); VIEWS.clocks.target.copy(clockView.target); }
    const w = WALL[st];
    plate.position.x = w.dx; plaque.position.x = w.dx; hangRoot.position.x = w.dx;
    extras.note.position.set(w.note[0], w.note[1], 0); extras.photo.position.set(w.photo[0], w.photo[1], 0);
    VIEWS.plate.pos.copy(plateView.pos).x += w.dx; VIEWS.plate.target.copy(plateView.target).x += w.dx;
  }
  const classicLamp = { pos: spot.position.clone(), aim: lampAim.clone(), angle: spot.angle };
  let deskStyle = 'classic';
  function setDeskStyle(style) {
    style = style === 'studio' ? 'studio' : 'classic';
    if (style === deskStyle) return;
    deskStyle = style;
    const st = style === 'studio';
    classicOnly.forEach(o => (o.visible = !st));
    studio.group.visible = st;
    camXT.visible = st && !camXT.userData.failed; camClassic.visible = !camXT.visible;
    top.material = st ? studio.topMat : woodMat;
    placeWall(style);
    lastSec = -1;
    const L = st ? studio.lamp : classicLamp;
    spot.position.copy(L.pos); spot.target.position.copy(L.aim); spot.angle = L.angle; spot.target.updateMatrixWorld();
  }

  /* acrylic box */
  const BW = 0.32, BH = 0.17, BD = 0.24, BT = 0.006;
  const box = hittable(new THREE.Group(), 'box'); box.position.set(0.66, DESK_Y, 0.33); scene.add(box);
  const acryl = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0.0, thickness: 0.004, ior: 1.49, metalness: 0, specularIntensity: 1, envMapIntensity: 1.4 });
  const edgeMat = new THREE.LineBasicMaterial({ color: '#f4f8fa', transparent: true, opacity: 0.95 });
  [[BW, BT, BD, 0, BT / 2, 0], [BW, BH, BT, 0, BH / 2, BD / 2], [BW, BH, BT, 0, BH / 2, -BD / 2], [BT, BH, BD, -BW / 2, BH / 2, 0], [BT, BH, BD, BW / 2, BH / 2, 0]]
    .forEach(([w, hh, d, x, y, z]) => {
      const g = new THREE.BoxGeometry(w, hh, d);
      const p = mesh(g, acryl, false, true); p.position.set(x, y, z); box.add(p);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat); e.position.copy(p.position); box.add(e);
    });
  // polished acrylic edges catch the light; this is what makes clear plastic readable
  const rimMat = new THREE.MeshStandardMaterial({ color: '#eef6f4', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.75 });
  const e = 0.0045;
  [[BW, e, e, 0, BH, BD / 2], [BW, e, e, 0, BH, -BD / 2], [e, e, BD, -BW / 2, BH, 0], [e, e, BD, BW / 2, BH, 0],
   [e, BH, e, -BW / 2, BH / 2, BD / 2], [e, BH, e, BW / 2, BH / 2, BD / 2], [e, BH, e, -BW / 2, BH / 2, -BD / 2], [e, BH, e, BW / 2, BH / 2, -BD / 2],
   [BW, e, e, 0, e / 2, BD / 2]].forEach(([w, hh, d, x, y, z]) => { const r = mesh(new THREE.BoxGeometry(w, hh, d), rimMat, false, false); r.position.set(x, y, z); box.add(r); });
  const boxPanels = [...box.children];
  loadModel('storage_box', g => {
    const clear = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0.03, thickness: 0.006, ior: 1.49, metalness: 0, specularIntensity: 1, envMapIntensity: 2.0, attenuationColor: '#e3f0f1', attenuationDistance: 0.5, side: THREE.DoubleSide });
    g.scene.traverse(o => { if (o.isMesh) { o.material = clear; o.castShadow = false; o.receiveShadow = false; } });
    boxPanels.forEach(o => box.remove(o));
    box.add(g.scene);
    tape.position.z = BD / 2 - 0.0028 + 0.0008;
  });
  const boxItems = new THREE.Group(); box.add(boxItems);
  const [tapeC, tapeX] = cnv(640, 150); const tapeT = texFrom(tapeC);
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.028), new THREE.MeshStandardMaterial({ map: tapeT, transparent: true, roughness: 0.9 }));
  tape.position.set(-0.04, 0.075, BD / 2 + BT / 2 + 0.0008); tape.rotation.z = -0.04; box.add(tape);
  function drawTape(text) {
    tapeX.clearRect(0, 0, 640, 150);
    tapeX.fillStyle = 'rgba(239,230,214,.94)';
    tapeX.beginPath(); tapeX.moveTo(10, 8); tapeX.lineTo(630, 18); tapeX.lineTo(622, 75); tapeX.lineTo(636, 140); tapeX.lineTo(14, 132); tapeX.lineTo(4, 75); tapeX.closePath(); tapeX.fill();
    tapeX.fillStyle = '#b5506a'; tapeX.font = 'bold 54px "Courier Prime"'; tapeX.textAlign = 'center'; tapeX.fillText(text, 320, 92);
    tapeT.needsUpdate = true;
  }
  drawTape('ours · 0');

  /* hanging paper */
  const clip = new THREE.Plane(v3(0, -1, 0), SLOT_Y);
  const hangRoot = new THREE.Group(); scene.add(hangRoot);
  const hanging = new Map(); // id -> { mesh, len }
  const imgCache = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
    imgCache.set(src, p); return p;
  }
  async function paperMesh(item) {
    const img = item.kind === 'photo' ? await loadImg(item.image) : null;
    const { canvas: pc, w, h: ph } = drawPaper(item, h.info(item), item.kind === 'letter' ? 'envelope' : 'hang', img);
    const wm = w * M_PER_PX, full = ph * M_PER_PX, len = Math.min(full, HANG_MAX);
    let tc = pc;
    if (len < full) { const [cc, cx] = cnv(pc.width, Math.round(pc.height * (len / full))); cx.drawImage(pc, 0, 0); tc = cc; }
    const g = new THREE.PlaneGeometry(wm, len, 1, 24); g.translate(0, -len / 2, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const d = -pos.getY(i); pos.setZ(i, d * d * 0.28); }
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: texFrom(tc), roughness: 0.88, side: THREE.DoubleSide, clippingPlanes: [clip], transparent: true });
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, clippingPlanes: [clip], side: THREE.DoubleSide });
    m.userData.paperId = item.id;
    return { mesh: m, len };
  }
  let hangOrder = [];
  const creating = new Map(), torn = new Set();
  async function setHanging(items, printingId) {
    const ids = items.slice(-4).map(i => i.id);
    for (const [id, e] of hanging) if (!ids.includes(id)) { hangRoot.remove(e.mesh); hanging.delete(id); }
    for (const it of items.slice(-4)) {
      if (hanging.has(it.id)) continue;
      if (!creating.has(it.id)) creating.set(it.id, paperMesh(it));
      const e = await creating.get(it.id);
      creating.delete(it.id);
      if (hanging.has(it.id) || torn.has(it.id)) continue;
      hanging.set(it.id, e); hangRoot.add(e.mesh);
      e.mesh.position.y = it.id === printingId ? SLOT_Y + e.len : SLOT_Y;
    }
    hangOrder = ids;
    ids.forEach((id, idx) => {
      const e = hanging.get(id); if (!e) return;
      const k = ids.length - 1 - idx, r = rng(hash(id));
      e.base = { x: k ? (r() - 0.5) * 0.02 : 0, rz: (r() - 0.5) * (k ? 0.06 : 0.015) };
      e.mesh.position.x = e.base.x; e.mesh.position.z = PAPER_Z + idx * 0.0016; e.mesh.rotation.z = e.base.rz;
      e.front = k === 0 && id !== printingId;
    });
  }
  async function print(item, ms) {
    await setHanging(h.hangingItems(), item.id);
    const e = hanging.get(item.id); if (!e) return;
    const steps = Math.max(10, Math.round(e.len / 0.004));
    await tween(ms, t => { const s = Math.floor(t * steps) / steps; e.mesh.position.y = SLOT_Y + e.len * (1 - s); });
    e.mesh.position.y = SLOT_Y;
  }

  /* box contents */
  const KIND = {
    note: [0.055, 0.1, '#fbfaf6'], sticky: [0.062, 0.062, '#f0dd8f'], journal: [0.08, 0.105, '#f1ede4'],
    letter: [0.1, 0.065, '#e6d9bf'], photo: [0.04, 0.12, '#f5f3ee'],
  };
  const texLoader = new THREE.TextureLoader();
  function setBox(items) {
    drawTape(`ours · ${items.length} piece${items.length === 1 ? '' : 's'}`);
    boxItems.clear();
    items.slice(-48).forEach((it, i) => {
      const r = rng(hash(it.id)), [w, d, col] = KIND[it.kind] || KIND.note;
      const mat = std(col, { roughness: 0.9 });
      if (it.kind === 'photo' && it.image) { mat.map = texLoader.load(it.image); mat.map.colorSpace = THREE.SRGBColorSpace; mat.color.set('#ffffff'); }
      const s = mesh(new THREE.BoxGeometry(w, 0.0009, d), mat);
      s.position.set((r() - 0.5) * (BW - 0.09), BT + 0.001 + i * 0.0016 + r() * 0.002, (r() - 0.5) * (BD - 0.09));
      s.rotation.set((r() - 0.5) * 0.08, r() * Math.PI * 2, (r() - 0.5) * 0.08);
      boxItems.add(s);
    });
  }

  /* state + phases */
  let ledState = 'idle', typingUntil = 0, lampOn = false, lampLevel = 0;
  function setPhase(name) {
    const p = PHASES[name] || PHASES.day;
    const g = skyX.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, p.sky[0]); g.addColorStop(1, p.sky[1]);
    skyX.fillStyle = g; skyX.fillRect(0, 0, 512, 512);
    if (p.moon) { skyX.fillStyle = '#fff'; const r = rng(11); for (let i = 0; i < 80; i++) skyX.fillRect(r() * 512, r() * 300, 1.5, 1.5); }
    skyTex.needsUpdate = true;
    sun.color.set(p.sun); sun.intensity = p.si;
    sun.position.copy(sun.target.position).add(v3(...p.dir).normalize().multiplyScalar(6));
    hemi.intensity = p.hemi; scene.environmentIntensity = p.env;
    scene.background.set(p.bg);
    disc.material.color.set(p.moon ? '#eef1f8' : p.sun);
    disc.scale.setScalar(p.moon ? 0.55 : 1);
    disc.position.set(-3.15, 0.9 + p.disc[1] * 1.6, 0.4 + (p.disc[0] - 0.5) * 2.2);
  }
  setPhase('day');

  /* camera moves */
  let flying = false, awayShown = false;
  function tween(ms, fn) {
    return new Promise(res => { const t0 = performance.now(); const step = now => { const t = Math.min(1, (now - t0) / ms); fn(t); t < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  }
  async function flyTo(name, ms = 900) {
    const v = VIEWS[name]; if (!v) return;
    flying = true; controls.enabled = false;
    const p0 = camera.position.clone(), t0 = controls.target.clone();
    await tween(ms, t => { const e = ease(t); camera.position.lerpVectors(p0, v.pos, e); controls.target.lerpVectors(t0, v.target, e); camera.lookAt(controls.target); });
    flying = false; controls.enabled = true; controls.update();
  }

  /* resize */
  function resize() {
    const w = innerWidth, hh = innerHeight;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    const hfov = THREE.MathUtils.degToRad(80);
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)), 44, 80);
    camera.updateProjectionMatrix();
    // narrow / portrait windows: step back from the desk so the whole desk still fits
    const atHome = camera.position.distanceTo(VIEWS.home.pos) < 0.05;
    const back = THREE.MathUtils.clamp(Math.tan(hfov / 2) / (Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect), 1, 1.9);
    VIEWS.home.pos.copy(HOME_TARGET).add(HOME_OFFSET.clone().multiplyScalar(back));
    controls.maxDistance = Math.max(1.5, HOME_OFFSET.length() * back + 0.1);
    if (atHome || !resized) { camera.position.copy(VIEWS.home.pos); controls.update(); }
    resized = true;
  }
  let resized = false;
  resize(); addEventListener('resize', resize);

  /* picking, hover, tearing */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  ray.params.Line.threshold = 0;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const papers = [...hanging.values()].map(x => x.mesh);
    const hits = ray.intersectObjects([...papers, ...hitRoots], true).filter(x => x.object.isMesh && shown(x.object) && !(x.object.material.clippingPlanes && x.point.y > SLOT_Y));
    for (const hit of hits) {
      if (hit.object.userData.paperId) return { paper: hit.object.userData.paperId };
      let o = hit.object; while (o && !o.userData.hit) o = o.parent;
      if (o) return { name: o.userData.hit };
    }
    return null;
  }
  const tip = document.getElementById('tip');
  let down = null, drag = null;
  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY };
    const p = pick(e);
    if (p?.paper && hanging.get(p.paper)?.front) {
      drag = { id: p.paper, y0: e.clientY, moved: 0 };
      controls.enabled = false; canvas.setPointerCapture(e.pointerId); h.onGrab?.();
      e.stopImmediatePropagation();
    }
  }, true);
  canvas.addEventListener('pointermove', e => {
    if (drag) {
      const ent = hanging.get(drag.id); if (!ent) return;
      const dy = Math.max(0, e.clientY - drag.y0); drag.moved = Math.max(drag.moved, Math.abs(dy));
      const pull = (dy < 60 ? dy * 0.5 : 30 + (dy - 60) * 0.15) * 0.0007;
      ent.mesh.position.y = SLOT_Y - pull; ent.mesh.rotation.z = ent.base.rz + dy * 0.0005;
      if (dy > 95) tearIt(drag.id);
      return;
    }
    const p = !flying && pick(e);
    const label = p ? (p.paper ? (hanging.get(p.paper)?.front ? 'pull down to tear' : '') : LABELS[p.name]) : '';
    canvas.style.cursor = p && label ? (p.paper ? 'grab' : 'pointer') : 'default';
    if (tip) { tip.textContent = label; tip.style.opacity = label ? 1 : 0; tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`; }
  });
  canvas.addEventListener('pointerup', e => {
    if (drag) {
      const ent = hanging.get(drag.id);
      if (ent && !drag.torn) {
        const y0 = ent.mesh.position.y;
        tween(260, t => { ent.mesh.position.y = y0 + (SLOT_Y - y0) * ease(t); ent.mesh.rotation.z = ent.base.rz; });
        if (drag.moved < 5) h.onPaperTap?.();
      }
      drag = null; controls.enabled = !flying; down = null; return;
    }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
      const p = pick(e);
      if (p?.name) h.onPick?.(p.name);
    }
    down = null;
  });
  canvas.addEventListener('dblclick', e => { if (!pick(e)) flyTo('home'); });
  async function tearIt(id) {
    if (!drag || drag.torn) return;
    drag.torn = true;
    const ent = hanging.get(id);
    h.onTearStart?.();
    hanging.delete(id); torn.add(id); hangOrder = hangOrder.filter(x => x !== id);
    const y0 = ent.mesh.position.y;
    ent.mesh.material.clippingPlanes = []; ent.mesh.customDepthMaterial = undefined;
    tween(450, t => { ent.mesh.position.y = y0 - t * 0.25; ent.mesh.position.z += 0.002; ent.mesh.rotation.z += 0.01; ent.mesh.material.opacity = 1 - t; })
      .then(() => hangRoot.remove(ent.mesh));
    h.onTear?.(id);
  }

  /* loop */
  let lastSec = -1;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const t = clock.getElapsedTime();
    if (!flying) {
      controls.update();
      // keep the view inside the room: move camera and target together so panning just stops at the edge
      const tg = controls.target, c = THREE.MathUtils.clamp;
      const d = new THREE.Vector3(c(tg.x, -0.75, 1.0) - tg.x, c(tg.y, 0.6, 1.7) - tg.y, c(tg.z, 0, 0.7) - tg.z);
      const cp = camera.position;
      d.x += c(cp.x + d.x, -0.8, 1.15) - (cp.x + d.x); d.y += c(cp.y + d.y, 0.35, 2.6) - (cp.y + d.y); d.z += c(cp.z + d.z, 0.12, 3) - (cp.z + d.z);
      if (d.lengthSq()) { tg.add(d); cp.add(d); }
    }
    // lamp fades on/off
    lampLevel += ((lampOn ? 1 : 0) - lampLevel) * 0.08;
    spot.intensity = lampLevel * 3.5; bulbMat.emissiveIntensity = lampLevel * 3;
    // slot light
    const typing = performance.now() < typingUntil;
    let col = '#000000', inten = 0;
    if (ledState === 'incoming') { col = '#ff5a3a'; inten = Math.sin(t * 18) > 0 ? 3 : 0.2; }
    else if (typing) { col = '#ffb050'; inten = 1 + Math.sin(t * 31) * Math.sin(t * 13) * 1.5; }
    else if (ledState === 'mail') { col = '#ff5a3a'; inten = 2 + Math.sin(t * 2.5) * 0.6; }
    else if (ledState === 'online') { col = '#ffb050'; inten = 1.4; }
    ledMat.emissive.set(col); ledMat.emissiveIntensity = Math.max(0, inten);
    ledLight.color.set(col); ledLight.intensity = Math.max(0, inten) * 0.006;
    // clocks once a second
    const sec = Math.floor(Date.now() / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      const info = h.clockInfo?.() || {};
      if (deskStyle === 'studio') drawScreen(info.me, info.them, info.overlap);
      else { drawClock(faces[0], info.me); drawClock(faces[1], info.them); drawOverlap(info.overlap); }
    }
    const away = camera.position.distanceTo(VIEWS.home.pos) > 0.15;
    if (away !== awayShown) { awayShown = away; h.onAway?.(away); }
    renderer.render(scene, camera);
  });

  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') window.__desk = { scene, camera, controls, spot, bulbMat, get lamp() { return [lampOn, lampLevel]; } };
  return {
    setPhase,
    setLamp(on) { lampOn = on; },
    setDeskStyle,
    // typewriter body colour: blue, white, yellow, red or black
    setTypewriterColor(name) {
      const c = { blue: TW_BODY, white: '#ecebe5', yellow: '#e6c25a', red: '#c0463a', black: '#2a2a2d' }[name] || TW_BODY;
      twModel.setColor(c);
    },
    setLed(s) { ledState = s; },
    typing() { typingUntil = performance.now() + 1800; },
    setPlate(label, initials) { if (label !== plateLabel) drawPlate(label); drawPlaque(initials); },
    setHanging: (items, printingId) => setHanging(items, printingId),
    print,
    setBox,
    async bump() { const y0 = box.position.y; await tween(160, t => (box.position.y = y0 - Math.sin(t * Math.PI) * 0.004)); box.position.y = y0; },
    flyTo,
    home: () => flyTo('home'),
    nudgePaper() { const id = hangOrder.at(-1), e = hanging.get(id); if (!e) return; tween(500, t => (e.mesh.rotation.z = e.base.rz + Math.sin(t * Math.PI * 4) * 0.04 * (1 - t))); },
  };
}
