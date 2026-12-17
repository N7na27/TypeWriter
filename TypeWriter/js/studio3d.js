// "Studio" desk: Justin's setup. White laminate desk on a black steel frame,
// a hanging two-drawer pedestal, a monitor on a stand, a slim white LED bar
// lamp, a black desk mat and AirPods-Max-style headphones.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...o });
function mesh(g, m, cast = true, rec = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = rec; return x; }
function cylBetween(a, b, r, mat, seg = 16) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
  return m;
}
function laminateTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#ece6da'; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 512, a = 0.025 + Math.random() * 0.05;
    x.strokeStyle = `rgba(150,128,96,${a})`; x.lineWidth = 0.6 + Math.random() * 1.6;
    x.beginPath(); x.moveTo(0, y); for (let px = 0; px <= 1024; px += 64) x.lineTo(px, y + Math.sin(px / 140 + i) * 3); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildStudio({ scene, DESK_Y, bulbMat }) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const white = std('#f1eee8', { roughness: 0.5 });
  const steelBlack = std('#1d1d1f', { roughness: 0.45, metalness: 0.6 });
  const topMat = std('#ffffff', { roughness: 0.55, map: laminateTexture() });

  /* frame: square black legs + rails (desk top itself is shared, only its material changes) */
  const legH = DESK_Y - 0.035;
  [[-0.88, 0.05], [-0.88, 0.74]].forEach(([x, z]) => { const l = mesh(new THREE.BoxGeometry(0.03, legH, 0.03), steelBlack); l.position.set(x, legH / 2, z); g.add(l); });
  const railB = mesh(new THREE.BoxGeometry(1.7, 0.035, 0.02), steelBlack); railB.position.set(-0.04, DESK_Y - 0.055, 0.04); g.add(railB);
  const railS = mesh(new THREE.BoxGeometry(0.02, 0.035, 0.66), steelBlack); railS.position.set(-0.88, DESK_Y - 0.055, 0.395); g.add(railS);
  const foot = mesh(new THREE.BoxGeometry(0.02, 0.03, 0.66), steelBlack); foot.position.set(-0.88, 0.05, 0.395); g.add(foot);

  /* pedestal with two drawers on the right */
  const PX = 0.9, PW = 0.4, PT = DESK_Y - 0.035, PB = 0.29, PD = 0.72;
  const ped = mesh(new THREE.BoxGeometry(PW, PT - PB, PD), white); ped.position.set(PX, (PT + PB) / 2, 0.39); g.add(ped);
  const dh = (PT - PB - 0.02) / 2;
  for (let i = 0; i < 2; i++) {
    const y = PT - 0.01 - dh / 2 - i * (dh + 0.006);
    const front = mesh(new RoundedBoxGeometry(PW - 0.012, dh - 0.004, 0.02, 2, 0.003), white); front.position.set(PX, y, 0.39 + PD / 2 + 0.008); g.add(front);
    const bar = mesh(new RoundedBoxGeometry(0.26, 0.016, 0.012, 2, 0.004), steelBlack); bar.position.set(PX, y + 0.01, 0.39 + PD / 2 + 0.03); g.add(bar);
    [-0.12, 0.12].forEach(o => { const p = mesh(new THREE.BoxGeometry(0.014, 0.012, 0.014), steelBlack); p.position.set(PX + o, y + 0.01, 0.39 + PD / 2 + 0.02); g.add(p); });
  }
  const pedLeg = mesh(new THREE.BoxGeometry(0.03, legH, 0.03), steelBlack); pedLeg.position.set(PX + PW / 2 - 0.02, legH / 2, 0.05); g.add(pedLeg);

  /* curved monitor on a stand */
  const mon = new THREE.Group(); mon.position.set(0.3, DESK_Y, 0.1); g.add(mon);
  const MW = 0.7, MH = 0.4, CURVE = 0.3; // ends bend toward you by CURVE * x²
  const bend = geo => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + CURVE * x * x); } geo.computeVertexNormals(); return geo; };
  const base = mesh(new RoundedBoxGeometry(0.26, 0.012, 0.18, 3, 0.005), steelBlack); base.position.y = 0.006; mon.add(base);
  const neck = mesh(new RoundedBoxGeometry(0.055, 0.22, 0.016, 2, 0.006), steelBlack); neck.position.set(0, 0.11, -0.035); neck.rotation.x = -0.08; mon.add(neck);
  const panel = mesh(bend(new THREE.BoxGeometry(MW, MH, 0.02, 64, 1, 1)), std('#151516', { roughness: 0.5, metalness: 0.3 }));
  panel.position.set(0, 0.095 + MH / 2, -0.005); mon.add(panel);
  const screen = mesh(bend(new THREE.PlaneGeometry(MW - 0.014, MH - 0.022, 64, 1)), new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 }), false, true);
  screen.position.set(0, 0.095 + MH / 2 + 0.004, 0.0055); mon.add(screen);

  /* headphones (over-ear, silver), laid flat: cups face-down, band flat behind them */
  const hp = new THREE.Group(); hp.position.set(0.74, DESK_Y + 0.003, 0.6); hp.rotation.y = 0.35; g.add(hp);
  const alu = std('#d6d7d9', { metalness: 0.85, roughness: 0.32 });
  const knit = std('#e7e6e2', { roughness: 1 });
  const shiny = std('#eceef0', { metalness: 1, roughness: 0.15 });
  const R = 0.088, BZ = -0.075; // band radius, band centre (behind the cups)
  [-1, 1].forEach(s => {
    const cupG = new THREE.Group(); cupG.position.set(s * R, 0, 0); cupG.rotation.y = s * 0.12; hp.add(cupG);
    const cushion = mesh(new RoundedBoxGeometry(0.068, 0.024, 0.084, 5, 0.011), knit); cushion.position.y = 0.012; cupG.add(cushion);
    const shell = mesh(new RoundedBoxGeometry(0.074, 0.028, 0.09, 5, 0.012), alu); shell.position.y = 0.036; cupG.add(shell);
    hp.add(cylBetween(v3(s * R, 0.03, -0.045), v3(s * R, 0.018, BZ + 0.004), 0.0022, shiny));
    const hinge = mesh(new THREE.SphereGeometry(0.005, 16, 12), alu); hinge.position.set(s * R, 0.03, -0.047); hp.add(hinge);
  });
  const crown = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 24), alu); crown.position.set(R + 0.02, 0.05, -0.03); hp.add(crown);
  const band = mesh(new THREE.TorusGeometry(R, 0.0035, 10, 48, Math.PI), shiny); band.rotation.x = -Math.PI / 2; band.position.set(0, 0.018, BZ); hp.add(band);
  const canopyG = new THREE.TorusGeometry(R - 0.006, 0.006, 10, 48, Math.PI); canopyG.scale(1, 1, 2.2);
  const canopy = mesh(canopyG, std('#cfd0d2', { roughness: 0.75 })); canopy.rotation.x = -Math.PI / 2; canopy.position.set(0, 0.014, BZ); hp.add(canopy);

  /* slim white LED bar lamp, clamped at the back left */
  const lampG = new THREE.Group(); g.add(lampG);
  const lw = std('#f4f3f0', { roughness: 0.35, metalness: 0.1 });
  const clamp = mesh(new RoundedBoxGeometry(0.05, 0.05, 0.06, 2, 0.006), lw); clamp.position.set(-0.6, DESK_Y + 0.02, 0.05); lampG.add(clamp);
  const jaw = mesh(new RoundedBoxGeometry(0.05, 0.012, 0.06, 2, 0.004), lw); jaw.position.set(-0.6, DESK_Y - 0.05, 0.05); lampG.add(jaw);
  const screw = cylBetween(v3(-0.6, DESK_Y - 0.1, 0.05), v3(-0.6, DESK_Y - 0.045, 0.05), 0.004, steelBlack); lampG.add(screw);
  const q0 = v3(-0.6, DESK_Y + 0.045, 0.05), q1 = v3(-0.6, 1.22, 0.06);
  lampG.add(cylBetween(q0, q1, 0.009, lw, 24));
  const knuckle = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 24), lw); knuckle.rotation.x = Math.PI / 2; knuckle.position.copy(q1); lampG.add(knuckle);
  const h0 = q1.clone().add(v3(0.01, 0.0, 0.03)), h1 = v3(-0.12, 1.33, 0.27);
  const hd = new THREE.Vector3().subVectors(h1, h0), hlen = hd.length();
  const head = new THREE.Group(); head.position.copy(h0).addScaledVector(hd, 0.5);
  head.quaternion.setFromUnitVectors(v3(1, 0, 0), hd.clone().normalize()); lampG.add(head);
  const bar = mesh(new RoundedBoxGeometry(hlen, 0.012, 0.03, 3, 0.005), lw, false, false); head.add(bar);
  const led = mesh(new THREE.PlaneGeometry(hlen - 0.03, 0.016), bulbMat, false, false); led.rotation.x = Math.PI / 2; led.position.y = -0.0062; head.add(led);
  const lightPos = head.position.clone().add(v3(0, -0.03, 0));

  return {
    group: g, topMat, screen,
    lamp: { pos: lightPos, aim: v3(-0.12, DESK_Y, 0.4), angle: 0.95 },
  };
}
