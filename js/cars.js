// Prosedürel 3 boyutlu araba modelleri: kesitlerden örülen gövde, cam kabin, jantlar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { faceTextures } from './faces.js';

/* ---------- kasa tipleri ---------- */
// top / bot / wid: [z(-1 arka .. +1 ön), değer]. cab: [arka cam dibi, tavan arka, tavan ön, ön cam dibi, tavan yüksekliği]
const BODIES = {
  hatch: { L: 4.05, W: 1.76, wb: 2.55, r: 0.32, fl: 0.02,
    top: [[-1, 0.86], [-0.95, 1.0], [-0.6, 1.02], [0, 0.99], [0.4, 0.95], [0.75, 0.83], [0.93, 0.72], [1, 0.6]],
    bot: [[-1, 0.42], [-0.9, 0.27], [0.88, 0.22], [1, 0.3]], cab: [-0.93, -0.72, 0.06, 0.44, 1.48], sp: 'lip' },
  sedan: { L: 4.65, W: 1.84, wb: 2.8, r: 0.33, fl: 0.02,
    top: [[-1, 0.88], [-0.95, 1.01], [-0.65, 1.04], [-0.2, 1.0], [0.38, 0.95], [0.75, 0.83], [0.93, 0.72], [1, 0.6]],
    bot: [[-1, 0.44], [-0.9, 0.28], [0.88, 0.21], [1, 0.3]], cab: [-0.62, -0.33, 0.07, 0.4, 1.43], sp: 'none' },
  suv: { L: 4.55, W: 1.92, wb: 2.75, r: 0.39, fl: 0.04,
    top: [[-1, 1.08], [-0.95, 1.24], [-0.5, 1.26], [0.2, 1.2], [0.42, 1.16], [0.8, 1.04], [0.94, 0.94], [1, 0.8]],
    bot: [[-1, 0.55], [-0.9, 0.38], [0.88, 0.33], [1, 0.45]], cab: [-0.96, -0.84, 0.1, 0.42, 1.78], sp: 'lip' },
  coupe: { L: 4.45, W: 1.84, wb: 2.65, r: 0.33, fl: 0.035,
    top: [[-1, 0.86], [-0.94, 0.98], [-0.6, 0.99], [-0.2, 0.96], [0.3, 0.9], [0.7, 0.77], [0.92, 0.66], [1, 0.52]],
    bot: [[-1, 0.4], [-0.9, 0.25], [0.88, 0.18], [1, 0.25]], cab: [-0.66, -0.28, 0.0, 0.36, 1.32], sp: 'lip' },
  tuner: { L: 4.55, W: 1.88, wb: 2.68, r: 0.34, fl: 0.05,
    top: [[-1, 0.9], [-0.94, 1.02], [-0.6, 1.0], [-0.2, 0.96], [0.3, 0.9], [0.7, 0.78], [0.92, 0.68], [1, 0.54]],
    bot: [[-1, 0.38], [-0.9, 0.23], [0.88, 0.16], [1, 0.22]], cab: [-0.68, -0.34, -0.01, 0.34, 1.33], sp: 'wing' },
  rally: { L: 4.15, W: 1.86, wb: 2.56, r: 0.34, fl: 0.075,
    top: [[-1, 0.9], [-0.95, 1.02], [-0.6, 1.02], [0, 0.99], [0.4, 0.95], [0.75, 0.83], [0.93, 0.73], [1, 0.58]],
    bot: [[-1, 0.44], [-0.9, 0.3], [0.88, 0.24], [1, 0.32]], cab: [-0.92, -0.66, 0.02, 0.4, 1.46], sp: 'wing', scoop: true },
  muscle: { L: 4.9, W: 1.94, wb: 2.88, r: 0.36, fl: 0.035,
    top: [[-1, 0.94], [-0.95, 1.04], [-0.65, 1.02], [-0.2, 0.98], [0.2, 0.96], [0.7, 0.92], [0.94, 0.85], [1, 0.72]],
    bot: [[-1, 0.42], [-0.9, 0.27], [0.88, 0.22], [1, 0.3]], cab: [-0.64, -0.36, -0.1, 0.18, 1.36], sp: 'lip', scoop: true },
  roadster: { L: 4.1, W: 1.84, wb: 2.45, r: 0.33, fl: 0.055,
    top: [[-1, 0.8], [-0.93, 0.92], [-0.55, 0.95], [-0.15, 0.86], [0.2, 0.84], [0.65, 0.76], [0.9, 0.62], [1, 0.46]],
    bot: [[-1, 0.36], [-0.9, 0.22], [0.88, 0.16], [1, 0.22]], cab: [-0.46, -0.28, -0.06, 0.24, 1.18], sp: 'lip' },
  sports: { L: 4.45, W: 1.9, wb: 2.55, r: 0.34, fl: 0.065,
    top: [[-1, 0.78], [-0.93, 0.94], [-0.6, 0.98], [-0.2, 0.92], [0.3, 0.84], [0.65, 0.74], [0.9, 0.62], [1, 0.46]],
    bot: [[-1, 0.36], [-0.9, 0.22], [0.88, 0.15], [1, 0.22]], cab: [-0.72, -0.26, 0.0, 0.37, 1.27], sp: 'lip' },
  gt: { L: 4.75, W: 1.94, wb: 2.8, r: 0.35, fl: 0.06,
    top: [[-1, 0.82], [-0.93, 0.96], [-0.6, 0.98], [-0.25, 0.93], [0.15, 0.9], [0.65, 0.82], [0.92, 0.68], [1, 0.52]],
    bot: [[-1, 0.37], [-0.9, 0.22], [0.88, 0.15], [1, 0.23]], cab: [-0.66, -0.36, -0.1, 0.22, 1.28], sp: 'lip' },
  gtrace: { L: 4.6, W: 2.0, wb: 2.68, r: 0.35, fl: 0.085,
    top: [[-1, 0.8], [-0.93, 0.92], [-0.6, 0.95], [-0.2, 0.9], [0.25, 0.84], [0.65, 0.73], [0.9, 0.6], [1, 0.42]],
    bot: [[-1, 0.28], [-0.9, 0.14], [0.88, 0.09], [1, 0.12]], cab: [-0.66, -0.3, -0.03, 0.34, 1.22], sp: 'gtwing', scoop: true },
  super: { L: 4.55, W: 2.0, wb: 2.68, r: 0.345, fl: 0.075,
    top: [[-1, 0.82], [-0.93, 0.93], [-0.6, 0.96], [-0.2, 0.9], [0.3, 0.78], [0.65, 0.66], [0.9, 0.54], [1, 0.4]],
    bot: [[-1, 0.34], [-0.9, 0.19], [0.88, 0.12], [1, 0.18]], cab: [-0.66, -0.18, 0.06, 0.48, 1.16], sp: 'lip', intake: true },
  hyper: { L: 4.65, W: 2.04, wb: 2.72, r: 0.35, fl: 0.095,
    top: [[-1, 0.74], [-0.93, 0.88], [-0.6, 0.96], [-0.25, 0.86], [0.25, 0.74], [0.6, 0.68], [0.88, 0.54], [1, 0.36]],
    bot: [[-1, 0.3], [-0.9, 0.16], [0.88, 0.1], [1, 0.15]], cab: [-0.7, -0.14, 0.1, 0.5, 1.14], sp: 'wing', intake: true },
  proto: { L: 4.75, W: 2.0, wb: 2.9, r: 0.35, fl: 0.11,
    top: [[-1, 0.7], [-0.93, 0.78], [-0.6, 0.84], [-0.2, 0.68], [0.3, 0.6], [0.65, 0.66], [0.9, 0.5], [1, 0.26]],
    bot: [[-1, 0.2], [-0.9, 0.1], [0.88, 0.07], [1, 0.09]], cab: [-0.42, -0.06, 0.14, 0.52, 1.06], sp: 'gtwing', intake: true, fin: true },
};
const WIDTH = [[-1, 0.84], [-0.97, 0.915], [-0.9, 0.965], [-0.62, 1], [-0.1, 0.95], [0.55, 0.985], [0.82, 0.955], [0.93, 0.915], [0.975, 0.875], [1, 0.81]];
// köşe yuvarlaklığı ve burun eğimi: [ön kavis, ön eğim, arka kavis, arka eğim] (metre)
const NOSE = { super: [0.34, 0.2, 0.16, 0.08], hyper: [0.36, 0.2, 0.16, 0.08], proto: [0.34, 0.16, 0.14, 0.06], muscle: [0.13, 0.03, 0.1, 0.04], suv: [0.16, 0.07, 0.1, 0.05], sports: [0.3, 0.15, 0.16, 0.08], gt: [0.28, 0.13, 0.16, 0.08] };
const SPORTY = ['coupe', 'tuner', 'sports', 'gt', 'super', 'hyper', 'gtrace', 'proto', 'roadster'];

// Aşımsız yumuşak eğri (monoton kübik)
function curve(keys) {
  const n = keys.length, m = new Array(n).fill(0), d = [];
  for (let i = 0; i < n - 1; i++) d[i] = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (x > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (x - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- geometri yardımcıları ---------- */
function gridGeo(rows, flip) {
  // rows[i][j] = [x,y,z]
  const nr = rows.length, nc = rows[0].length, pos = [], uv = [], idx = [];
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { pos.push(...rows[i][j]); uv.push(i / (nr - 1), j / (nc - 1)); }
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
    const a = i * nc + j, b = a + nc, c = b + 1, d = a + 1;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (Math.abs(pos[i * 3]) < 1e-4) {
    const l = Math.hypot(n.getY(i), n.getZ(i)) || 1;
    n.setXYZ(i, 0, n.getY(i) / l, n.getZ(i) / l);
  }
  return g.toNonIndexed();
}
let BOXSEG = 14; // hafif (trafik) modelde azaltılır
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d, w > 0.4 ? BOXSEG : 1).toNonIndexed();
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  return g;
};
const cyl = (r1, r2, h, seg, x, y, z, axis = 'y', open = false) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg, 1, open);
  if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g.toNonIndexed();
};

/* ---------- ortak malzemeler ---------- */
let M = null;
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function mats() {
  if (M) return M;
  const grille = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#050506'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a3d44'; g.lineWidth = 2;
    for (let x = -64; x < 192; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 64, 64); g.stroke(); g.beginPath(); g.moveTo(x + 64, 0); g.lineTo(x, 64); g.stroke(); }
  });
  const plate = canvasTex(256, 56, (g, w, h) => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b4fa8'; g.fillRect(0, 0, 28, h);
    g.fillStyle = '#111'; g.font = 'bold 38px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('34 HYL 01', w / 2 + 12, h / 2 + 2);
  });
  const shadow = canvasTex(128, 256, (g, w, h) => {
    g.filter = 'blur(14px)'; g.fillStyle = 'rgba(0,0,0,0.85)';
    g.beginPath(); g.roundRect(24, 28, w - 48, h - 56, 30); g.fill();
  });
  const glow = canvasTex(128, 256, (g, w, h) => {
    g.filter = 'blur(18px)'; g.strokeStyle = '#fff'; g.lineWidth = 22;
    g.beginPath(); g.roundRect(30, 36, w - 60, h - 72, 30); g.stroke();
  });
  M = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x101c26, metalness: 0.35, roughness: 0.02, clearcoat: 1, envMapIntensity: 0.9, transparent: true, opacity: 0.68, depthWrite: false }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.62, metalness: 0.2 }),
    black: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.35, metalness: 0.4 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.14, metalness: 1 }),
    grille: new THREE.MeshStandardMaterial({ map: grille, roughness: 0.5, metalness: 0.6 }),
    plate: new THREE.MeshStandardMaterial({ map: plate, roughness: 0.4 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x0e0e0f, roughness: 0.88 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x77797d, roughness: 0.35, metalness: 0.95 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd01018, roughness: 0.3, metalness: 0.5 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.25, metalness: 0.4 }),
    shadow: new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    glowTex: glow,
  };
  for (const [k, list] of Object.entries({ glass: ['glass'], metal: ['chrome', 'disc'], plate: ['plate'] })) for (const n of list) M[n].userData.kind = k;
  return M;
}
export function paintMaterial(color, finish = 'metalik') {
  const p = {
    metalik: { metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 },
    mat: { metalness: 0.3, roughness: 0.66, clearcoat: 0 },
    sedef: { metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.85, iridescenceIOR: 1.6 },
    krom: { metalness: 1, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0 },
  }[finish];
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), envMapIntensity: 1.25, side: THREE.DoubleSide, ...p });
}

/* ---------- tekerlek ---------- */
export function buildWheel(r, width, style, rimMat, side, ratio = 0.72) {
  const m = mats(), rr = r * ratio, hw = width / 2;
  const prof = [[rr, -hw * 0.82], [r * 0.86, -hw], [r * 0.965, -hw * 0.9], [r, -hw * 0.62], [r, -hw * 0.2], [r * 0.985, -hw * 0.16], [r, -hw * 0.12], [r, hw * 0.12], [r * 0.985, hw * 0.16], [r, hw * 0.2], [r, hw * 0.62], [r * 0.965, hw * 0.9], [r * 0.86, hw], [rr, hw * 0.82]];
  const tire = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 36); tire.rotateZ(Math.PI / 2);
  const s = side; // +1: dış yüz +x
  const rim = [], disc = [];
  const lip = new THREE.LatheGeometry([[rr * 0.86, -hw * 0.8], [rr * 0.9, hw * 0.55], [rr * 1.02, hw * 0.8], [rr * 1.0, hw * 0.86], [rr * 0.9, hw * 0.84], [rr * 0.84, hw * 0.55]].map(p => new THREE.Vector2(p[0], p[1])), 36);
  lip.rotateZ(-s * Math.PI / 2); rim.push(lip.toNonIndexed());
  const face = s * hw * 0.58;
  rim.push(cyl(r * 0.14, r * 0.17, 0.07, 14, face + s * 0.015, 0, 0, 'x'));
  const spoke = (ang, w, len0, len1, twist = 0, depth = 0.04) => {
    const g = new THREE.BoxGeometry(depth, len1 - len0, w);
    g.translate(0, (len0 + len1) / 2, 0); g.rotateX(ang + twist); g.translate(face, 0, 0);
    rim.push(g.toNonIndexed());
  };
  const R = rr * 0.9;
  if (style === 'five') for (let i = 0; i < 5; i++) { spoke(i * Math.PI * 0.4, r * 0.2, r * 0.1, R); }
  else if (style === 'multi') for (let i = 0; i < 10; i++) spoke(i * Math.PI * 0.2, r * 0.075, r * 0.1, R);
  else if (style === 'y') for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4; spoke(a, r * 0.13, r * 0.1, R * 0.55);
    for (const d of [-0.2, 0.2]) { const g = new THREE.BoxGeometry(0.038, R * 0.52, r * 0.07); g.translate(0, R * 0.25, 0); g.rotateX(d); g.translate(0, R * 0.5, 0); g.rotateX(a); g.translate(face, 0, 0); rim.push(g.toNonIndexed()); }
  } else if (style === 'mesh') { for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; for (const tw of [-0.28, 0.28]) spoke(a, r * 0.042, r * 0.12, R * 1.0, tw, 0.028); } }
  else {
    const d = new THREE.RingGeometry(r * 0.15, R * 0.98, 30, 1); d.rotateY(s * Math.PI / 2); d.translate(face - s * 0.012, 0, 0); rim.push(d.toNonIndexed());
    for (let i = 0; i < 12; i++) spoke(i * Math.PI / 6, r * 0.05, r * 0.3, R * 0.95, 0, 0.022);
  }
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4 + 0.3; rim.push(cyl(0.012, 0.012, 0.02, 6, face + s * 0.05, Math.cos(a) * r * 0.11, Math.sin(a) * r * 0.11, 'x')); }
  disc.push(cyl(rr * 0.74, rr * 0.74, 0.03, 28, s * hw * 0.12, 0, 0, 'x'));
  disc.push(cyl(rr * 0.28, rr * 0.28, 0.1, 14, s * hw * 0.12, 0, 0, 'x'));
  const back = new THREE.CircleGeometry(rr * 0.87, 30); back.rotateY(s * Math.PI / 2); back.translate(-s * hw * 0.35, 0, 0);

  const pivot = new THREE.Group(), spin = new THREE.Group();
  const add = (g, mat, parent) => { const me = new THREE.Mesh(g, mat); me.castShadow = true; parent.add(me); return me; };
  add(tire, m.tire, spin);
  add(mergeGeometries(rim), rimMat, spin);
  add(mergeGeometries(disc), m.disc, spin);
  add(back, m.black, spin);
  const cal = new THREE.TorusGeometry(rr * 0.6, rr * 0.11, 6, 12, 1.25); cal.rotateZ(1.3); cal.rotateY(Math.PI / 2); cal.scale(0.6, 1, 1); cal.translate(s * hw * 0.27, 0, 0);
  add(cal, m.caliper, pivot);
  pivot.add(spin);
  pivot.userData.spin = spin;
  return pivot;
}

/* ---------- gövde ---------- */
const stdMat = o => new THREE.MeshStandardMaterial(o);
export function buildCar(car, look = {}, opts = {}) {
  const m = mats(), B = BODIES[car.body], lite = !!opts.lite;
  BOXSEG = lite ? 3 : 14;
  const L = B.L, W = B.W, hl = L / 2, wr = B.r + 0.012, axF = B.wb / 2, axR = -B.wb / 2, tireW = 0.27 + (car.grip - 1) * 0.09;
  // burun ve kuyruk yüksekliği: tamponlar daha aşağıda, yüz daha dolgun
  const adjust = (keys, rear, front) => keys.map((k, i) => (i === 0 ? [k[0], k[1] + rear] : i === keys.length - 1 ? [k[0], k[1] + front] : k));
  const topC = curve(adjust(B.top, 0.05, 0.08)), widC = curve(WIDTH);
  const botRaw = curve(adjust(B.bot, -0.08, -0.07)), botC = z => Math.max(0.11, botRaw(z));
  const color = look.color || car.color;
  const paint = paintMaterial(color, look.finish || 'metalik');
  const rimMat = stdMat({ color: look.rimColor || '#c9ccd2', roughness: 0.22, metalness: 0.95 });
  const stripeMat = paintMaterial(look.stripeColor || (/^#(f|e|d)/i.test(color) ? '#111216' : '#f4f4f4'), 'metalik');

  /* burun ve kuyruğu yuvarlat: köşeler ve üst kenar geriye yatar */
  const [bowF, rakeF, bowR, rakeR] = NOSE[car.body] || [0.22, 0.1, 0.13, 0.06];
  const endInfo = z => ({ yb: botC(z), h: topC(z) - botC(z) });
  const eF = endInfo(1), eR = endInfo(-1);
  const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
  const warp = p => {
    const x = p[0], y = p[1];
    let z = p[2];
    const nx = Math.min(1.1, Math.abs(x) / (W / 2 * 0.84));
    const tf = smooth(z, hl - 0.62, hl);
    if (tf > 0) z -= tf * (bowF * nx ** 3 + rakeF * clamp((y - eF.yb) / eF.h, 0, 1) ** 2);
    const tr = smooth(-z, hl - 0.6, hl);
    if (tr > 0) z += tr * (bowR * nx ** 3 + rakeR * clamp((y - eR.yb) / eR.h, 0, 1) ** 2);
    return [x, y, z];
  };
  const grid = (rows, flip) => gridGeo(rows.map(r => r.map(warp)), flip);
  const warped = g => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const q = warp([p.getX(i), p.getY(i), p.getZ(i)]); p.setXYZ(i, ...q); }
    return g;
  };
  const bx = (...a) => warped(box(...a)), cy = (...a) => warped(cyl(...a));

  const bucket = new Map();
  const put = (mat, ...g) => { if (!bucket.has(mat)) bucket.set(mat, []); bucket.get(mat).push(...g); };
  const both = (mat, make) => { put(mat, make(1)); put(mat, make(-1)); };

  const axleBump = z => Math.exp(-(((z - axF) / 0.5) ** 2)) + Math.exp(-(((z - axR) / 0.55) ** 2));
  // kesit: z metre -> 10 noktalı yarım halka
  function ring(z) {
    const zn = clamp(z / hl, -1, 1);
    const yb = botC(zn), w = widC(zn) * W / 2 * (1 + B.fl * axleBump(z) - B.fl * 0.55);
    let arch = yb + 0.07;
    for (const a of [axF, axR]) { const dz = z - a, ra = wr + 0.065; if (Math.abs(dz) < ra) arch = Math.max(arch, wr + Math.sqrt(ra * ra - dz * dz)); }
    // çamurluklar kaputtan yumuşak bir kavisle yükselir
    let yt = topC(zn), ys = yt - 0.11, k = 0;
    yt = Math.max(yt, yb + 0.2);
    let fender = 0;
    for (const a of [axF, axR]) { const e = Math.exp(-(((z - a) / ((wr + 0.075) * 1.75)) ** 4)); k = Math.max(k, e); fender = Math.max(fender, (2 * wr + 0.11) * e); }
    ys = 0.5 * (ys + fender + Math.sqrt((ys - fender) ** 2 + 0.004));
    ys = Math.max(ys, arch + 0.04);
    const xi = Math.min(w - tireW - 0.07, w * 0.72);
    const haunch = B.fl * 0.2 * axleBump(z);
    const shoulderMix = lerp(0.8, 0.35, clamp((ys - yt + 0.08) * 6, 0, 1) * k);
    const scoopIn = 1 - 0.055 * (1 - k); // kapılardaki içbükey kıvrım
    return [[0, yb], [xi, yb], [xi, arch], [w * 0.962, arch], [w * scoopIn, lerp(arch, ys, 0.4)], [w * 0.988, lerp(arch, ys, 0.8)],
      [w * 0.915, ys], [w * 0.72, lerp(ys, yt, shoulderMix) + haunch], [w * 0.4, yt], [0, yt + 0.012]];
  }
  const N = lite ? 40 : 140, zs = [];
  for (let i = 0; i <= N; i++) zs.push(-hl + L * i / N);
  const rings = zs.map(ring);
  const strip = (from, to, side, i0 = 0, i1 = N) => grid(rings.slice(i0, i1 + 1).map((r, i) => r.slice(from, to + 1).map(p => [p[0] * side, p[1], zs[i0 + i]])), side > 0);
  const cab = B.cab, zc = i => cab[i] * hl;
  const open = car.body === 'roadster';
  const iA = Math.round((zc(0) + 0.08 + hl) / L * N), iZ = Math.round((zc(3) - 0.05 + hl) / L * N);
  both(m.trim, s => strip(0, 1, s)); both(m.trim, s => strip(1, 2, s)); both(m.trim, s => strip(2, 3, s));
  both(paint, s => strip(3, 4, s)); both(paint, s => strip(4, 6, s));
  both(paint, s => strip(6, 9, s, 0, iA));
  const iH0 = Math.min(N - 2, iZ + 2), iH1 = Math.max(iH0 + 1, Math.round((L - 0.3) / L * N));
  const hoodParts = [];
  if (opts.hood) {
    both(paint, s => strip(6, 7, s, iZ, N)); both(paint, s => strip(7, 9, s, iZ, iH0)); both(paint, s => strip(7, 9, s, iH1, N));
    for (const s of [1, -1]) hoodParts.push([paint, strip(7, 9, s, iH0, iH1)]);
  } else both(paint, s => strip(6, 9, s, iZ, N));
  both(paint, s => strip(6, 7, s, iA, iZ)); both(m.trim, s => strip(7, 9, s, iA, iZ));

  /* ön ve arka yüz: kavisli yüzey ve üstüne oturan far/ızgara/stop çizimi */
  function endFace(front) {
    const z = front ? hl : -hl, r = ring(z), dir = front ? 1 : -1;
    const rowsDef = [[r[1][0], r[1][1], 0], [r[3][0], r[3][1], 0], [r[4][0], r[4][1], 0], [r[5][0], r[5][1], 0], [r[6][0], r[6][1], 0], [r[7][0], r[7][1], 0], [r[8][0], r[8][1], 0.012]];
    const rows = [], K = lite ? 1 : 4;
    for (let i = 0; i < rowsDef.length - 1; i++) for (let k = 0; k < K; k++) rows.push(rowsDef[i].map((v, n) => lerp(v, rowsDef[i + 1][n], k / K)));
    rows.push(rowsDef[rowsDef.length - 1]);
    const COLS = lite ? 12 : 40, hw = r[5][0], yb = r[0][1], h = r[9][1] - yb;
    const make = off => rows.map(([w, y, crown]) => Array.from({ length: COLS + 1 }, (_, j) => { const s = j / COLS * 2 - 1; return [w * s, y + crown * (1 - Math.abs(s)), z + dir * off]; }));
    put(paint, grid(make(0), front));
    const t = faceTextures(car, front, hw, h);
    const mat = stdMat({ map: t.map, emissiveMap: t.light, emissive: 0xffffff, emissiveIntensity: front ? (opts.night ? 4 : 1.2) : 0.9, roughness: 0.14, metalness: 0.3, alphaTest: 0.4, envMapIntensity: 1.2 });
    const g = grid(make(0.007), front), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * hw), (p.getY(i) - yb) / h);
    put(mat, g);
    return { mat, hw, yb, h };
  }
  const nose = endFace(true), tail = endFace(false);
  const headMat = nose.mat, tailMat = tail.mat;

  // yüzeye oturan parça (şerit, kapı çizgisi, marşpiyel)
  function patch(z0, z1, u0, u1, side, off = 0.008, nz = 10, nu = 6) {
    const rows = [];
    for (let i = 0; i <= nz; i++) {
      const z = lerp(z0, z1, i / nz), r = ring(z), row = [];
      for (let j = 0; j <= nu; j++) {
        const u = lerp(u0, u1, j / nu), k = Math.min(8, Math.floor(u)), t = u - k;
        const x = lerp(r[k][0], r[k + 1][0], t), y = lerp(r[k][1], r[k + 1][1], t);
        const dx = r[k + 1][0] - r[k][0], dy = r[k + 1][1] - r[k][1], len = Math.hypot(dx, dy) || 1;
        row.push([(x + dy / len * off) * side, y - dx / len * off, z]);
      }
      rows.push(row);
    }
    return grid(rows, side > 0);
  }
  // kapı, kaput ve bagaj aralıkları
  const doorF = zc(3) - 0.2, doorR = zc(1) - 0.16, fourDoor = ['sedan', 'suv', 'hatch', 'rally'].includes(car.body);
  const doors = fourDoor ? [doorF, (doorF + doorR) / 2 - 0.05, doorR] : [doorF, lerp(doorF, doorR, 0.85)];
  if (!lite) for (const z of doors) both(m.black, s => patch(z, z + 0.011, 3.15, 6.0, s, 0.003, 1, 10));
  for (let i = 0; !lite && i < doors.length - 1; i++) {
    both(m.black, s => patch(doors[i + 1], doors[i], 3.16, 3.22, s, 0.004, 16, 1));
    both(paint, s => patch(doors[i + 1] + 0.1, doors[i + 1] + 0.26, 4.9, 5.12, s, 0.022, 3, 1));
    both(m.black, s => patch(doors[i + 1] + 0.11, doors[i + 1] + 0.25, 4.82, 4.9, s, 0.006, 3, 1));
  }
  if (!lite && zc(3) + 0.1 < hl - 0.4) both(m.black, s => patch(zc(3) + 0.06, hl - 0.2, 7.02, 7.06, s, 0.003, 30, 1));
  if (!lite && zc(0) - 0.1 > -hl + 0.3) both(m.black, s => patch(-hl + 0.14, zc(0) - 0.04, 7.02, 7.06, s, 0.003, 14, 1));
  // marşpiyel, yan hava girişi, çamurluk kenarı
  both(m.trim, s => patch(axR + wr + 0.08, axF - wr - 0.08, 2.9, 3.3, s, 0.022, lite ? 4 : 14, lite ? 1 : 2));
  if (B.intake) both(m.grille, s => patch(axR + wr + 0.1, axR + wr + 0.62, 3.6, 5.3, s, 0.01));
  const rugged = car.body === 'suv' || car.body === 'rally';
  for (const a of [axF, axR]) both(rugged ? m.trim : m.black, s => patch(a - wr - 0.07, a + wr + 0.07, 3.0, rugged ? 3.34 : 3.07, s, rugged ? 0.022 : 0.006, lite ? 10 : 28, 1));
  // sinyal ve yan reflektör
  both(m.chrome, s => patch(axF + wr + 0.12, axF + wr + 0.24, 4.6, 4.9, s, 0.006, 3, 1));
  // yarış şeridi
  if (look.stripe) {
    both(stripeMat, s => patch(-hl * 0.995, zc(0) - 0.02, 8.2, 8.8, s, 0.008, 24, 2));
    if (opts.hood) for (const s of [1, -1]) hoodParts.push([stripeMat, patch(zs[iH0], zs[iH1], 8.2, 8.8, s, 0.008, 30, 2)]);
    else both(stripeMat, s => patch(zc(3) + 0.02, hl * 0.995, 8.2, 8.8, s, 0.008, 40, 2));
  }

  /* tampon altı, egzoz, plaka */
  const noseBot = nose.yb, tw = tail.hw * 0.86, th = tail.h, ty = tail.yb;
  put(m.trim, bx(nose.hw * 1.75, 0.035, 0.22, 0, noseBot + 0.005, hl - 0.07)); // ön splitter
  put(m.trim, bx(tail.hw * 1.6, 0.05, 0.16, 0, ty + 0.01, -hl + 0.04));
  for (let i = -2; i <= 2; i++) put(m.black, bx(0.022, th * 0.2, 0.22, i * tw * 0.24, ty + 0.03, -hl + 0.06));
  put(m.plate, bx(0.5, 0.11, 0.012, 0, ty + th * 0.51, -hl - 0.014));
  if (car.cyl > 0) {
    const n = car.cyl >= 8 ? [-0.8, -0.58, 0.58, 0.8] : [-0.68, 0.68];
    for (const f of n) { put(m.chrome, cy(0.062, 0.062, 0.14, 16, f * tw, ty + th * 0.15, -hl - 0.015, 'z', true)); put(m.black, cy(0.048, 0.048, 0.1, 12, f * tw, ty + th * 0.15, -hl + 0.01, 'z')); }
  }
  if (B.scoop && !opts.hood) {
    const sz0 = zc(3) + (hl - zc(3)) * 0.45, sy0 = ring(sz0)[9][1];
    const hump = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); hump.scale(0.27, 0.085, 0.44); hump.translate(0, sy0 - 0.012, sz0); put(paint, hump);
    put(m.black, box(0.3, 0.036, 0.05, 0, sy0 + 0.035, sz0 + 0.36, 0.1));
  }
  if (B.fin) put(paint, bx(0.025, 0.34, 1.35, 0, topC(-0.6) + 0.14, -hl * 0.6));

  /* kabin: cam yüzeyi, direkler, çerçeveler */
  const beltAt = z => ring(z)[8][1] - 0.025;
  const H = Math.max(cab[4], beltAt(lerp(zc(1), zc(2), 0.5)) + 0.3);
  const roofC = curve([[zc(0), beltAt(zc(0))], [lerp(zc(0), zc(1), 0.55), lerp(beltAt(zc(0)), H, 0.68)], [zc(1), H - 0.025], [lerp(zc(1), zc(2), 0.5), H + 0.012],
    [zc(2), H - 0.03], [lerp(zc(2), zc(3), 0.5), lerp(H, beltAt(zc(3)), 0.46)], [zc(3), beltAt(zc(3))]]);
  const cabRing = z => {
    const r = ring(z), yb = beltAt(z), top = Math.max(roofC(z), yb + 0.004), k = clamp((top - yb) / (H - yb), 0, 1);
    const wbse = r[6][0] * 0.93, wt = wbse * lerp(0.98, 0.7, k);
    return [[wbse, yb], [lerp(wbse, wt, 0.45) + 0.025 * k, lerp(yb, top, 0.5)], [wt + 0.035 * k, top - 0.075 * k], [wt - 0.02, top - 0.014 * k], [wt * 0.6, top + 0.02 * k], [0, top + 0.035 * k]];
  };
  const G = lite ? 20 : 64, band = lite ? 1 : 2, gz = [];
  for (let i = 0; i <= G; i++) gz.push(lerp(zc(0), zc(3), i / G));
  const grings = gz.map(cabRing);
  const gstrip = (i0, i1, j0, j1, side) => grid(grings.slice(i0, i1 + 1).map((r, i) => r.slice(j0, j1 + 1).map(p => [p[0] * side, p[1], gz[i0 + i]])), side > 0);
  // yan yüzey: z0(v)..z1(v) arası, v alttan (0) üste (1)
  const sidePart = (z0, z1, side, mat, off = 0, v0 = 0, v1 = 1) => {
    const rows = [], NZ = lite ? 7 : 24, NV = lite ? 4 : 8;
    for (let i = 0; i <= NZ; i++) {
      const row = [];
      for (let j = 0; j <= NV; j++) {
        const v = lerp(v0, v1, j / NV), z = lerp(z0(v), z1(v), i / NZ), r = cabRing(z), k = v < 0.5 ? 0 : 1, t = v * 2 - k;
        row.push([(lerp(r[k][0], r[k + 1][0], t) + off) * side, lerp(r[k][1], r[k + 1][1], t), z]);
      }
      rows.push(row);
    }
    put(mat, grid(rows, side > 0));
  };
  const at = z => Math.round(clamp((z - zc(0)) / (zc(3) - zc(0)), 0, 1) * G);
  const iR = at(zc(1)), iF = at(zc(2));
  if (!open) {
    const cPillar = { sedan: [0.45, 0.98], coupe: [0.55, 1.05], hatch: [0.55, 1.2], suv: [0.7, 1.1], muscle: [0.75, 1.05], super: [0.7, 1.25], hyper: [0.75, 1.25], proto: [0.6, 1.1] }[car.body] || [0.55, 1.05];
    const rearEdge = v => lerp(zc(0), zc(1), lerp(cPillar[0], cPillar[1], v));
    const frontEdge = v => zc(3) - 0.12 - 0.1 * v;
    const zB = lerp(zc(1), zc(2), 0.4), twoWin = !['super', 'hyper', 'proto', 'sports'].includes(car.body);
    const trimMat = ['sedan', 'gt', 'coupe'].includes(car.body) ? m.chrome : m.black;
    for (const s of [1, -1]) {
      sidePart(() => zc(0), rearEdge, s, paint);
      sidePart(frontEdge, () => zc(3), s, paint);
      if (twoWin) { sidePart(rearEdge, () => zB, s, m.glass); sidePart(() => zB, () => zB + 0.085, s, m.black); sidePart(() => zB + 0.085, frontEdge, s, m.glass); }
      else sidePart(rearEdge, frontEdge, s, m.glass);
      // pencere çerçevesi
      sidePart(rearEdge, frontEdge, s, trimMat, 0.006, 0, 0.075);
      sidePart(rearEdge, frontEdge, s, m.black, 0.005, 0.93, 1);
      sidePart(v => rearEdge(v), v => rearEdge(v) + 0.022, s, m.black, 0.006);
      sidePart(v => frontEdge(v) - 0.022, frontEdge, s, m.black, 0.006);
    }
    both(paint, s => gstrip(0, G, 2, 3, s));
    both(m.glass, s => gstrip(0, iR, 3, 5, s));
    both(look.stripe ? stripeMat : paint, s => gstrip(iR, iF, 4, 5, s));
    both(paint, s => gstrip(iR, iF, 3, 4, s));
    both(m.glass, s => gstrip(iF, G, 3, 5, s));
    // cam kenarlarındaki siyah bantlar
    for (const [a, b] of [[iF, iF + band], [G - band, G], [iR - band, iR], [0, band]]) both(m.black, s => gstrip(a, b, 3, 5, s));
  } else {
    both(m.glass, s => gstrip(iF, G, 0, 5, s));
    both(m.black, s => gstrip(iF - 2, iF, 0, 5, s));
    both(m.chrome, s => { const t = new THREE.TorusGeometry(0.19, 0.03, 8, 16, Math.PI).toNonIndexed(); t.translate(s * 0.36, beltAt(zc(1) - 0.2) + 0.2, zc(1) - 0.2); return t; });
  }
  /* iç mekân: koltuklar, sürücü, direksiyon, gösterge paneli */
  if (!lite) {
    const zz = open ? zc(1) + 0.15 : lerp(zc(1), zc(2), 0.45), y = beltAt(zz), room = open ? 0.46 : Math.max(0.24, H - y - 0.05);
    for (const s of [1, -1]) {
      put(m.seat, box(0.4, room * 0.66, 0.13, s * 0.36, y + room * 0.24, zz - 0.2, -0.18), box(0.2, room * 0.2, 0.09, s * 0.36, y + room * 0.66, zz - 0.26, -0.1));
    }
    const head = new THREE.SphereGeometry(Math.min(0.12, room * 0.27), 16, 12).toNonIndexed(); head.translate(0.36, y + room * 0.62, zz - 0.06); put(m.helmet, head);
    put(m.black, box(0.2, 0.045, 0.05, 0.36, y + room * 0.63, zz + 0.055), box(0.34, room * 0.42, 0.18, 0.36, y + room * 0.2, zz - 0.08, -0.1));
    const wheelRing = new THREE.TorusGeometry(0.13, 0.022, 8, 22).toNonIndexed(); wheelRing.rotateX(-0.35); wheelRing.translate(0.36, y + 0.07, zz + 0.3); put(m.black, wheelRing);
    put(m.trim, box(W * 0.66, 0.07, 0.32, 0, beltAt(zc(3) - 0.35) - 0.01, zc(3) - 0.36, 0.1));
    if (!open) put(m.seat, box(W * 0.6, 0.04, 0.3, 0, beltAt(zc(1) - 0.1) + 0.02, zc(1) - 0.2));
  }
  // aynalar
  const mz = zc(3) - 0.2, my = beltAt(mz) + 0.07, mw = ring(mz)[6][0];
  both(m.black, s => box(0.2, 0.03, 0.08, s * (mw + 0.04), my - 0.04, mz));
  both(paint, s => { const g = new THREE.SphereGeometry(0.1, lite ? 8 : 16, lite ? 6 : 12).toNonIndexed(); g.scale(1.2, 0.66, 0.9); g.translate(s * (mw + 0.17), my + 0.01, mz); return g; });
  both(m.chrome, s => box(0.17, 0.08, 0.01, s * (mw + 0.17), my + 0.01, mz - 0.085));
  // silecekler ve anten
  if (!lite) put(m.black, box(0.55, 0.012, 0.025, 0.18, beltAt(zc(3) - 0.05) + 0.05, zc(3) - 0.05, 0, 0.14, 0), box(0.5, 0.012, 0.025, -0.42, beltAt(zc(3) - 0.05) + 0.05, zc(3) - 0.05, 0, 0.14, 0));
  if (!lite && (fourDoor || car.body === 'coupe' || car.body === 'gt')) put(m.black, box(0.035, 0.07, 0.2, 0, roofC(zc(1) + 0.12) + 0.07, zc(1) + 0.12));

  /* spoiler */
  const spoiler = !look.spoiler || look.spoiler === 'std' ? B.sp : look.spoiler;
  const sz = -hl * 0.88, sy = topC(-0.88), sw = ring(sz)[6][0] * 2;
  if (spoiler === 'lip') put(paint, bx(sw * 0.86, 0.035, 0.17, 0, sy + 0.025, -hl * 0.9, 0.22));
  if (spoiler === 'wing') { put(paint, bx(sw * 0.98, 0.035, 0.3, 0, sy + 0.22, sz, 0.1)); both(m.black, s => bx(0.035, 0.24, 0.12, s * sw * 0.3, sy + 0.09, sz)); both(paint, s => bx(0.025, 0.11, 0.32, s * sw * 0.49, sy + 0.23, sz)); }
  if (spoiler === 'gtwing') { put(m.black, bx(sw * 1.08, 0.03, 0.34, 0, sy + 0.42, sz - 0.08, 0.14), bx(sw * 1.08, 0.022, 0.1, 0, sy + 0.49, sz - 0.24, 0.3)); both(m.chrome, s => bx(0.04, 0.48, 0.09, s * sw * 0.26, sy + 0.2, sz, 0.3)); both(paint, s => bx(0.025, 0.2, 0.44, s * sw * 0.545, sy + 0.44, sz - 0.1)); }

  /* birleştir */
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const meshes = [];
  for (const [mat, list] of bucket) {
    const me = new THREE.Mesh(mergeGeometries(list), mat);
    me.castShadow = mat !== m.glass; me.receiveShadow = false; body.add(me); meshes.push(me);
  }
  const wheels = [];
  const tx = W / 2 - tireW / 2 - 0.035 + B.fl * 0.35;
  const ratio = SPORTY.includes(car.body) ? 0.76 : 0.69;
  const wheelAt = [[tx, axF, true], [-tx, axF, true], [tx, axR, false], [-tx, axR, false]];
  for (const [x, z, front] of lite ? [] : wheelAt) {
    const wh = buildWheel(wr, front ? tireW : tireW * 1.12, look.rim || car.rim, rimMat, Math.sign(x), ratio);
    wh.position.set(x, wr, z); wh.rotation.order = 'YXZ';
    wh.userData.front = front; wh.userData.baseY = wr;
    group.add(wh); wheels.push(wh);
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.35, L * 1.22), m.shadow);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; group.add(shadow);
  if (look.neon) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, L * 1.4), new THREE.MeshBasicMaterial({ map: m.glowTex, color: look.neon, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    g.rotation.x = -Math.PI / 2; g.position.y = 0.035; group.add(g);
  }
  // kaput: arka kenarından menteşeli ayrı grup ve altında motor yuvası
  let hood = null, bay = null;
  if (opts.hood) {
    const zH = zs[iH0], yH = rings[iH0][9][1], zF = zs[iH1];
    hood = new THREE.Group(); hood.position.set(0, yH, zH); body.add(hood);
    for (const [mat, geo] of hoodParts) { geo.translate(0, -yH, -zH); const me = new THREE.Mesh(geo, mat); me.castShadow = true; hood.add(me); meshes.push(me); }
    const floorY = Math.min(yH, rings[iH1][9][1]) - 0.26, bw = rings[Math.round((iH0 + iH1) / 2)][7][0] * 2;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.04, zF - zH), m.black); floor.position.set(0, floorY, (zH + zF) / 2); body.add(floor);
    bay = { y: floorY, z0: zH, z1: zF, w: bw, top: yH };
  }
  BOXSEG = 14;
  return { wheelAt, tireW, hood, bay, group, body, wheels, meshes, shadow, paint, tailMat, headMat, color, dims: { L, W, H, wr, wb: B.wb }, exhaust: [new THREE.Vector3(-tw * 0.68, ty + th * 0.15, -hl - 0.1), new THREE.Vector3(tw * 0.68, ty + th * 0.15, -hl - 0.1)] };
}

// Kaza hasarı: darbe noktasına yakın köşeleri içeri göçert
export function deformCar(model, point, radius = 1.3, depth = 0.45) {
  const v = new THREE.Vector3(), c = new THREE.Vector3(0, 0.6, 0);
  const noise = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
  for (const me of model.meshes) {
    const p = me.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = v.distanceTo(point);
      if (d > radius) continue;
      const k = (1 - d / radius) ** 1.4;
      const n = noise(Math.round(v.x * 9), Math.round(v.y * 9), Math.round(v.z * 9));
      const inward = c.clone().setZ(v.z * 0.6).sub(v).normalize();
      v.addScaledVector(inward, depth * k * (0.5 + n));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    p.needsUpdate = true;
    me.geometry.computeVertexNormals();
  }
}

export function disposeCar(model) {
  model.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  model.group.removeFromParent();
}
