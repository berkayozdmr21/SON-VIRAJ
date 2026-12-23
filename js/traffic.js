// Trafik: hafif araç modelleri; şehirde kavşaklardan döner, pistte iki yönde akar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N, CELL, ROAD, line } from './city.js';
import { liteCar, LITE_TYPES } from './carlite.js';

export const DENSITY = { yok: 0, az: 8, orta: 18, cok: 32 };
const LANE = 3, TURN = 10;
const STOP_AT = ROAD / 2 + 4.7; // dur çizgisinin kavşak merkezine uzaklığı
const COLORS = ['#d8dbe0', '#14161c', '#8d939c', '#1d4f91', '#9b1b22', '#2f6b45', '#e9e4d4', '#5b3a78'];
// yan profil (z, y): gövde, kabin, uzunluk
const TYPES = {
  sedan: { L: 4.5, body: [[-2.25, 0.4], [-2.22, 0.92], [-1.5, 1.0], [1.05, 0.96], [2.12, 0.78], [2.25, 0.42]], cab: [[-1.45, 0.96], [-0.85, 1.46], [0.45, 1.46], [1.2, 0.93]] },
  hatch: { L: 3.9, body: [[-1.95, 0.4], [-1.95, 0.98], [0.95, 0.98], [1.85, 0.76], [1.95, 0.42]], cab: [[-1.92, 0.95], [-1.6, 1.52], [0.25, 1.52], [1.05, 0.95]] },
  suv: { L: 4.6, body: [[-2.3, 0.5], [-2.28, 1.12], [1.15, 1.14], [2.2, 0.94], [2.3, 0.52]], cab: [[-2.24, 1.1], [-2.05, 1.82], [0.55, 1.8], [1.25, 1.12]] },
  van: { L: 4.9, body: [[-2.45, 0.45], [-2.45, 1.2], [1.6, 1.18], [2.4, 0.9], [2.45, 0.45]], cab: [[-2.42, 1.16], [-2.35, 2.2], [1.1, 2.18], [1.95, 1.14]] },
  taxi: null,
  bus: { L: 9.5, body: [[-4.75, 0.5], [-4.75, 1.35], [4.7, 1.35], [4.75, 0.5]], cab: [[-4.72, 1.3], [-4.68, 2.85], [4.45, 2.85], [4.72, 1.32]] },
};
TYPES.taxi = TYPES.sedan;

const cache = new Map(), mat = new Map();
const material = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!mat.has(key)) mat.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.45, ...o }));
  return mat.get(key);
};
function extrude(points, width, bevel) {
  const s = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1])));
  const d = width - bevel * 2;
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2);
  return g;
}
function parts(type) {
  if (cache.has(type)) return cache.get(type);
  const t = TYPES[type], W = type === 'bus' ? 2.3 : 1.85, hl = t.L / 2;
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const paint = [extrude(t.body, W, 0.12)];
  const top = Math.max(...t.cab.map(p => p[1]));
  paint.push(box(W * 0.84, 0.07, Math.abs(t.cab[2][0] - t.cab[1][0]), 0, top, (t.cab[1][0] + t.cab[2][0]) / 2));
  for (const z of type === 'bus' ? [-2.6, -0.8, 1, 2.8] : [(t.cab[1][0] + t.cab[2][0]) / 2]) paint.push(box(W * 0.95, top - t.cab[0][1], 0.1, 0, (top + t.cab[0][1]) / 2, z));
  const glass = [extrude(t.cab, W * 0.92, 0.06)];
  const black = [], rim = [], wz = type === 'bus' ? 3.2 : hl * 0.64, wr = type === 'bus' || type === 'van' || type === 'suv' ? 0.42 : 0.35;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    black.push(new THREE.CylinderGeometry(wr, wr, 0.28, 18).rotateZ(Math.PI / 2).translate(x * (W / 2 - 0.08), wr, z * wz).toNonIndexed());
    rim.push(new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, 0.02, 14).rotateZ(Math.PI / 2).translate(x * (W / 2 + 0.07), wr, z * wz).toNonIndexed());
  }
  black.push(box(W * 0.98, 0.18, t.L * 0.99, 0, 0.45, 0), box(0.2, 0.1, 0.16, W / 2 + 0.1, t.cab[0][1] + 0.08, t.cab[3][0] - 0.1), box(0.2, 0.1, 0.16, -W / 2 - 0.1, t.cab[0][1] + 0.08, t.cab[3][0] - 0.1));
  const head = [box(0.4, 0.13, 0.08, W * 0.3, 0.7, hl + 0.03), box(0.4, 0.13, 0.08, -W * 0.3, 0.7, hl + 0.03)];
  const tail = [box(0.4, 0.13, 0.08, W * 0.3, 0.82, -hl - 0.03), box(0.4, 0.13, 0.08, -W * 0.3, 0.82, -hl - 0.03)];
  const merge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)));
  const out = { paint: merge(paint), glass: merge(glass), black: merge(black), rim: merge(rim), head: merge(head), tail: merge(tail), W, L: t.L, H: top, top };
  cache.set(type, out);
  return out;
}

export function lowCar(type, color, night = false) {
  // binek araçlar oyuncunun arabasıyla aynı gövdeyi kullanır; minibüs ve otobüs burada çizilir
  const body = type === 'taxi' ? 'sedan' : type;
  const light = LITE_TYPES.includes(body) ? liteCar(body, type === 'taxi' ? '#f2b705' : color, night) : null;
  if (light) {
    if (type === 'taxi') { const s = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.25), material('#fff6c0', { emissive: '#ffd84a', emissiveIntensity: night ? 1.6 : 0.3 })); s.position.set(0, light.H + 0.08, -0.25); light.group.add(s); }
    return light;
  }
  const p = parts(type), g = new THREE.Group();
  const add = (geo, m, cast = true) => { const me = new THREE.Mesh(geo, m); me.castShadow = cast; me.userData.shared = true; g.add(me); };
  add(p.paint, material(type === 'taxi' ? '#f2b705' : color));
  add(p.glass, material('#10161f', { roughness: 0.05, metalness: 0.85 }), false);
  add(p.black, material('#101114', { roughness: 0.85, metalness: 0 }), false);
  add(p.rim, material('#b9bec6', { metalness: 0.9, roughness: 0.25 }), false);
  add(p.head, material('#f4f8ff', { emissive: '#f4f8ff', emissiveIntensity: night ? 2.6 : 0.3 }), false);
  add(p.tail, material('#8a0c14', { emissive: '#ff1f2e', emissiveIntensity: night ? 1.8 : 0.35 }), false);
  return { group: g, W: p.W, L: p.L };
}
const randomCar = night => {
  const r = Math.random();
  const type = r < 0.3 ? 'sedan' : r < 0.5 ? 'hatch' : r < 0.66 ? 'suv' : r < 0.75 ? 'coupe' : r < 0.85 ? 'taxi' : r < 0.94 ? 'van' : 'bus';
  return lowCar(type, COLORS[Math.floor(Math.random() * COLORS.length)], night);
};

// önünde engel var mı
function blocked(c, fx, fz, list) {
  for (const o of list) {
    if (o === c) continue;
    const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz;
    if (f > 0 && f < c.model.L / 2 + (o.model?.L || 4.5) / 2 + 2 + c.v * 0.7 && Math.abs(dx * fz - dz * fx) < 2.1) return o;
  }
  return null;
}

/* ---------- şehir trafiği ---------- */
const lane = (a, b, s) => {
  const ax = line(a[0]), az = line(a[1]), dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]);
  return { x: ax + dx * s - dz * LANE, z: az + dz * s + dx * LANE, dx, dz };
};
const neighbors = n => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [n[0] + d[0], n[1] + d[1]]).filter(p => p[0] >= 0 && p[0] < N && p[1] >= 0 && p[1] < N);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

export class CityTraffic {
  constructor(scene, count, night, signal = null) {
    this.cars = []; this.signal = signal;
    for (let i = 0; i < count; i++) {
      const model = randomCar(night); scene.add(model.group);
      const c = { model, v: 0, cruise: model.L > 6 ? 8 : 9 + Math.random() * 5, x: 0, z: 0, yaw: 0, stop: 0, ox: 0, oz: 0 };
      this.cars.push(c);
    }
    this.placed = false;
  }
  spawn(c, px, pz, min, max) {
    for (let k = 0; k < 40; k++) {
      const a = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)], nb = neighbors(a), b = nb[Math.floor(Math.random() * nb.length)];
      const p = lane(a, b, TURN + Math.random() * (CELL - 2 * TURN)), d = Math.hypot(p.x - px, p.z - pz);
      if (d < min || (d > max && k < 30) || this.cars.some(o => o !== c && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      c.a = a; c.b = b; c.seg = { line: true, len: CELL - 2 * TURN };
      c.u = Math.hypot(p.x - lane(a, b, TURN).x, p.z - lane(a, b, TURN).z);
      c.v = c.cruise; c.ox = c.oz = 0; c.stop = 0;
      this.pose(c, 0);
      return;
    }
  }
  nextSegment(c) {
    if (c.seg.line) {
      let options = neighbors(c.b).filter(p => !same(p, c.a));
      if (!options.length) options = [c.a];
      // çoğunlukla düz git
      const straight = options.find(p => p[0] - c.b[0] === c.b[0] - c.a[0] && p[1] - c.b[1] === c.b[1] - c.a[1]);
      const n = straight && Math.random() < 0.6 ? straight : options[Math.floor(Math.random() * options.length)];
      const p0 = lane(c.a, c.b, CELL - TURN), p2 = lane(c.b, n, TURN);
      const dot = (p2.x - p0.x) * p0.dx + (p2.z - p0.z) * p0.dz;
      const p1 = same(n, c.a) ? { x: line(c.b[0]) + p0.dx * 6, z: line(c.b[1]) + p0.dz * 6 } : Math.abs(p0.dx * p2.dx + p0.dz * p2.dz) > 0.5 ? { x: (p0.x + p2.x) / 2, z: (p0.z + p2.z) / 2 } : { x: p0.x + p0.dx * dot, z: p0.z + p0.dz * dot };
      c.next = n;
      c.seg = { line: false, p0, p1, p2, len: Math.hypot(p1.x - p0.x, p1.z - p0.z) * 0.5 + Math.hypot(p2.x - p1.x, p2.z - p1.z) * 0.5 + Math.hypot(p2.x - p0.x, p2.z - p0.z) * 0.5 };
    } else {
      c.a = c.b; c.b = c.next; c.seg = { line: true, len: CELL - 2 * TURN };
    }
  }
  pose(c, dt) {
    let x, z, tx, tz;
    if (c.seg.line) { const p = lane(c.a, c.b, TURN + c.u); x = p.x; z = p.z; tx = p.dx; tz = p.dz; }
    else {
      const { p0, p1, p2 } = c.seg, t = Math.min(1, c.u / c.seg.len), m = 1 - t;
      x = m * m * p0.x + 2 * m * t * p1.x + t * t * p2.x; z = m * m * p0.z + 2 * m * t * p1.z + t * t * p2.z;
      tx = 2 * m * (p1.x - p0.x) + 2 * t * (p2.x - p1.x); tz = 2 * m * (p1.z - p0.z) + 2 * t * (p2.z - p1.z);
    }
    c.ox *= Math.max(0, 1 - dt * 0.7); c.oz *= Math.max(0, 1 - dt * 0.7);
    c.x = x + c.ox; c.z = z + c.oz; c.yaw = Math.atan2(tx, tz);
    c.model.group.position.set(c.x, 0.02, c.z); c.model.group.rotation.y = c.yaw;
  }
  update(dt, player) {
    if (!this.placed) { this.placed = true; for (const c of this.cars) this.spawn(c, player.x, player.z, 30, 190); }
    for (const c of this.cars) {
      if (Math.hypot(c.x - player.x, c.z - player.z) > 260) { this.spawn(c, player.x, player.z, 130, 220); continue; }
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const ahead = c.stop < 4 ? blocked(c, fx, fz, this.cars) : null;
      const byPlayer = blocked(c, fx, fz, [player]);
      const jam = byPlayer || ahead;
      let target = jam ? 0 : c.seg.line ? c.cruise : Math.min(c.cruise, 7);
      // kırmızı ya da sarıda dur çizgisinde bekle
      // oyuncunun arkasında kalan da bekler, kuyruk iç içe girmez
      let waiting = !!byPlayer || !!ahead?.wait;
      if (this.signal && c.seg.line) {
        const light = this.signal(c.b[0] !== c.a[0] ? 'x' : 'z');
        const gap = CELL - TURN - STOP_AT - c.model.L / 2 - c.u;
        if (light !== 'g' && gap > -0.6 && (light === 'r' || gap > c.v * c.v / 16)) {
          target = Math.min(target, Math.sqrt(2 * 5 * Math.max(0, gap)));
          if (gap < 10) waiting = true;
        }
      }
      c.wait = waiting;
      c.v += THREE.MathUtils.clamp(target - c.v, -12 * dt, 3.5 * dt);
      // ışıkta ya da kuyrukta beklemek tıkanma sayılmaz
      c.stop = waiting ? 0 : c.v < 0.5 ? c.stop + dt : c.stop > 4 && c.v < 5 ? c.stop : 0;
      c.u += c.v * dt;
      if (c.u >= c.seg.len) { c.u -= c.seg.len; this.nextSegment(c); }
      this.pose(c, dt);
      // uzaktakiler çizilmesin (telefon performansı)
      c.model.group.visible = Math.hypot(c.x - player.x, c.z - player.z) < 140;
    }
  }
  dispose() { for (const c of this.cars) c.model.group.removeFromParent(); }
}

/* ---------- pist trafiği: sağ şerit ileri, sol şerit geri ---------- */
export class TrackTraffic {
  constructor(scene, track, count, night) {
    this.track = track; this.cars = [];
    for (let i = 0; i < count; i++) {
      const model = randomCar(night); scene.add(model.group);
      const dir = i % 2 ? -1 : 1;
      this.cars.push({ model, dir, s: track.wrapS((i + 1) / (count + 1) * track.length), d: -dir * 3.5, v: 0, cruise: 11 + Math.random() * 8, x: 0, z: 0, yaw: 0, ox: 0, oz: 0 });
    }
  }
  update(dt, player) {
    const t = this.track;
    for (const c of this.cars) {
      const a = t.at(c.s), p = t.pos(c.s, c.d);
      c.x = p.x + c.ox; c.z = p.z + c.oz; c.yaw = a.th + (c.dir < 0 ? Math.PI : 0);
      c.ox *= Math.max(0, 1 - dt * 0.7); c.oz *= Math.max(0, 1 - dt * 0.7);
      const jam = blocked(c, Math.sin(c.yaw), Math.cos(c.yaw), [player, ...this.cars]);
      c.v += THREE.MathUtils.clamp((jam ? 0 : c.cruise) - c.v, -12 * dt, 3.5 * dt);
      c.s = t.wrapS(c.s + c.dir * c.v * dt);
      c.model.group.position.set(c.x, p.y + 0.02, c.z);
      c.model.group.rotation.set(-Math.atan(a.slope) * c.dir, c.yaw, 0, 'YXZ');
    }
  }
  dispose() { for (const c of this.cars) c.model.group.removeFromParent(); }
}
