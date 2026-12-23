// Büyük şehir: ızgara sokaklar, kaldırımlar, trafik ışıkları, dükkânlı binalar, benzinlik, tamirci, otopark, parklar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyMesh, makeEnv } from './world.js';
import * as TX from './citytex.js';
import { parkedFleet, liteSize, LITE_TYPES } from './carlite.js';

export const N = 11, CELL = 80, ROAD = 16, HALF = (N - 1) * CELL / 2;
export const line = i => -HALF + i * CELL;
export const nearestLine = v => Math.max(0, Math.min(N - 1, Math.round((v + HALF) / CELL)));

const SPECIAL = {
  '2,2': 'gas', '7,3': 'gas', '4,7': 'gas', '6,6': 'repair', '1,7': 'repair', '8,8': 'repair',
  '1,1': 'hide', '8,1': 'hide', '3,5': 'hide', '7,8': 'hide', '5,2': 'hide', '8,6': 'hide', '0,4': 'hide', '5,9': 'hide',
  '4,4': 'park', '2,6': 'park', '6,1': 'park', '5,5': 'lot', '8,3': 'lot', '2,8': 'lot',
};
const DRIVEWAY = ['gas', 'repair', 'hide', 'lot'];
const DAY = { sky: ['#3a78c9', '#d3e2ee', '#6a6f78'], sun: [0.45, 0.62, 0.35], sunColor: '#ffeccc', sunI: 3.5, hemi: ['#cfe0ff', '#5a5248', 0.85], fog: ['#c6d4e0', 0.0021], clouds: 0.42, ground: ['#3a3d44', '#8a8c90', '#55565c'], exposure: 0.98, mountain: ['#59616e', '#a9b4c2', 0] };
const NIGHT = { sky: ['#03040c', '#1d1638', '#05050a'], sun: [-0.3, 0.7, 0.4], sunColor: '#8fa8ff', sunI: 0.8, hemi: ['#8d8cd0', '#3a3038', 1.6], fog: ['#151229', 0.0036], clouds: 0.3, night: true, ground: ['#17181d', '#1d1e24', '#141418'], exposure: 1.3 };
const PARKED_COLORS = ['#e8e9ec', '#e8e9ec', '#15171c', '#8d939c', '#c6cad0', '#1d4f91', '#9b1b22', '#2f6b45', '#4a4e57', '#b9a98a'];
const STREETS = ['ATATÜRK CAD.', 'LALE SOK.', 'SAHİL YOLU', 'ÇINAR CAD.', 'MERKEZ', 'GÜL SOK.', 'İSTASYON CAD.', 'ZEYTİN SOK.'];

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const choose = a => a[Math.floor(rnd() * a.length)];

/* ---------- geometri hesapları ---------- */
// doğru parçası kutuyu nerede keser (0..1), kesmezse 1
function slab(ax, az, bx, bz, b) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[ax, bx - ax, b.x0, b.x1], [az, bz - az, b.z0, b.z1]]) {
    if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return 1; continue; }
    let a = (lo - p) / d, c = (hi - p) / d;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return 1;
  }
  return t0;
}

export class Colliders {
  constructor() { this.grid = new Map(); this.extra = []; }
  // low: alçak/ince engel; çarpılır ama görüşü ve kamerayı kesmez
  add(x0, z0, x1, z1, low = false) {
    const b = { x0, z0, x1, z1, low };
    for (let i = this.key(x0); i <= this.key(x1); i++) for (let j = this.key(z0); j <= this.key(z1); j++) {
      const k = i * 1000 + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b);
    }
    return b;
  }
  key(v) { return Math.floor((v + HALF) / 40); }
  near(x0, z0, x1, z1) {
    const out = new Set(this.extra);
    for (let i = this.key(Math.min(x0, x1)); i <= this.key(Math.max(x0, x1)); i++) for (let j = this.key(Math.min(z0, z1)); j <= this.key(Math.max(z0, z1)); j++) for (const b of this.grid.get(i * 1000 + j) || []) out.add(b);
    return out;
  }
  // iki nokta arasında ilk engel (0..1)
  ray(ax, az, bx, bz) {
    let t = 1;
    for (const b of this.near(ax, az, bx, bz)) if (!b.low) t = Math.min(t, slab(ax, az, bx, bz, b));
    return t;
  }
  // daireyi engellerin dışına it; her temas için geri çağır
  push(obj, ox, oz, r, onHit) {
    let cx = obj.x + ox, cz = obj.z + oz;
    for (const b of this.near(cx - r, cz - r, cx + r, cz + r)) {
      const px = Math.max(b.x0, Math.min(cx, b.x1)), pz = Math.max(b.z0, Math.min(cz, b.z1));
      let dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz), pen;
      if (d >= r) continue;
      if (d > 1e-4) { dx /= d; dz /= d; pen = r - d; }
      else {
        const sides = [[cx - b.x0, -1, 0], [b.x1 - cx, 1, 0], [cz - b.z0, 0, -1], [b.z1 - cz, 0, 1]].sort((a, c) => a[0] - c[0]);
        [, dx, dz] = sides[0]; pen = sides[0][0] + r;
      }
      obj.x += dx * pen; obj.z += dz * pen; cx += dx * pen; cz += dz * pen;
      onHit?.(dx, dz);
    }
  }
}

// aracı üç daire olarak engellerle çarpıştır; {impact, nx, nz} (n engele doğru)
export function carCollide(colliders, v, halfW, halfL, crashSpeed) {
  let worst = null;
  for (const k of [1, -1, 0]) {
    const o = k * (halfL - halfW), ox = Math.sin(v.yaw) * o, oz = Math.cos(v.yaw) * o;
    colliders.push(v, ox, oz, halfW, (nx, nz) => {
      const w = v.worldVel(), vn = w.x * nx + w.z * nz; // n engelden dışarı
      const impact = Math.max(0, -vn);
      if (!worst || impact > worst.impact) worst = { impact, nx: -nx, nz: -nz, crash: impact > crashSpeed };
      if (vn >= 0 || impact > crashSpeed) return;
      const tx = w.x - vn * nx, tz = w.z - vn * nz, keep = 1 - Math.min(0.2, impact * 0.012) - 0.003;
      v.setWorldVel(tx * keep - nx * vn * 0.22, tz * keep - nz * vn * 0.22);
      v.r = v.r * 0.75 + Math.max(-0.6, Math.min(0.6, (oz * nx - ox * nz) * impact * 0.035));
    });
  }
  return worst;
}

// trafik ışığı: 26 sn döngü, 'z' ekseni önce yanar
export function signalState(axis, t) {
  const p = (((t + (axis === 'x' ? 13 : 0)) % 26) + 26) % 26;
  return p < 10 ? 'g' : p < 12 ? 'y' : 'r';
}

/* ---------- malzemeler: bir kez üretilip saklanır ---------- */
const cache = new Map();
function materials(night) {
  if (cache.has(night)) return cache.get(night);
  const std = o => new THREE.MeshStandardMaterial(o);
  const road = TX.roadTextures(), puddle = night ? TX.puddleMap() : null;
  const roadMat = map => std({ map, normalMap: road.normal, normalScale: new THREE.Vector2(night ? 0.14 : 0.55, night ? 0.14 : 0.55), roughness: night ? 0.62 : 0.86, roughnessMap: puddle, metalness: night ? 0.3 : 0, envMapIntensity: night ? 1.1 : 0.4, color: night ? '#9a9cab' : '#ffffff' });
  const ground = (t, o = {}) => std({ map: t.map, normalMap: t.normal, roughness: night ? 0.6 : 0.9, envMapIntensity: night ? 0.8 : 0.4, color: night ? '#8b8d99' : '#ffffff', ...o });
  const styles = [['siva', '#cdb99a'], ['siva', '#d8d3c7'], ['tugla', '#9c533c'], ['cam', '#3f6784'], ['cam', '#4a6f68'], ['balkon', '#d9c48f'], ['balkon', '#cf9480'], ['beton', '#9b9c99']]
    .map(([kind, color]) => ({ kind, mat: TX.facadeMaterial(kind, color, night) }));
  const decal = (map, o) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, ...o });
  const leafMat = hue => std({ map: TX.leafTex(hue), alphaTest: 0.45, roughness: 0.75, envMapIntensity: 0.5, color: night ? '#7d8a86' : '#ffffff' });
  const unlit = (text, bg, sub) => new THREE.MeshBasicMaterial({ map: TX.signTex(text, bg, '#fff', sub), color: night ? '#ffffff' : '#d8d8d8' });
  const M = {
    styles,
    mid: roadMat(road.mid), cross: roadMat(road.cross), inter: roadMat(road.inter),
    walk: ground(TX.sidewalkTex()), paver: ground(TX.paverTex()), apron: ground(TX.concreteTex(), { color: night ? '#73757f' : '#b9b7b2' }),
    tarmac: std({ map: TX.plainAsphalt(), roughness: night ? 0.6 : 0.88, envMapIntensity: night ? 0.9 : 0.35, color: night ? '#8a8c99' : '#dcdcdc' }),
    grass: std({ map: TX.grassTex(), roughness: 0.98, envMapIntensity: 0.25, color: night ? '#56685a' : '#ffffff' }),
    ground: std({ map: TX.plainAsphalt(), roughness: 0.95, envMapIntensity: 0.3, color: night ? '#60626c' : '#b4b4b4' }),
    solid: std({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.5 }),
    metal: std({ vertexColors: true, roughness: 0.34, metalness: 0.82, envMapIntensity: 0.9 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(night ? 3.2 : 0.85) }),
    shop: TX.shopMaterial(night),
    rail: std({ map: TX.railTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.6 }),
    awnings: ['#b3261e', '#2f6b45', '#1d4f91'].map(c => std({ map: TX.awningTex(c), side: THREE.DoubleSide, roughness: 0.85, color: night ? '#8a8a92' : '#ffffff' })),
    shutter: std({ map: TX.shutterTex(), roughness: 0.55, metalness: 0.5 }),
    hazard: std({ map: TX.hazardTex(), roughness: 0.7 }),
    water: std({ color: '#2f6f86', roughness: 0.06, metalness: 0.75, envMapIntensity: 1.4 }),
    shade: decal(TX.shadeTex()),
    glow: decal(TX.glowTex(), { blending: THREE.AdditiveBlending }),
    trunk: std({ color: '#5a4332', roughness: 0.95 }),
    leaves: [leafMat(96), leafMat(74)],
    petrol: unlit('BENZİN', '#c4161c'), workshop: unlit('TAMİRCİ', '#1d4f91', 'KAPORTA • MOTOR • BOYA'), parking: unlit('P  OTOPARK', '#1565d8'),
    price: new THREE.MeshBasicMaterial({ map: TX.priceTex() }),
    streets: STREETS.map(s => new THREE.MeshBasicMaterial({ map: TX.signTex(s, '#14418c'), color: night ? '#9a9aa0' : '#d0d0d0' })),
    ads: [['HAYALET OIL', '#c4161c'], ['ANKA LASTİK', '#10151f'], ['POYRAZ TURBO', '#1565d8'], ['VOLTA ENERJİ', '#c98a00'], ['ZİRVE SAAT', '#0f7a6c'], ['OTEL BORA', '#7a1f8a']].map(([t, bg]) => unlit(t, bg)),
  };
  cache.set(night, M);
  return M;
}

// yapraklı ağaç: gövde, dallar ve yaprak kümesi kartları
let treeGeo = null;
function treeGeometry() {
  if (treeGeo) return treeGeo;
  const wood = [new THREE.CylinderGeometry(0.13, 0.22, 3.2, 8).translate(0, 1.6, 0)];
  for (const [a, tilt] of [[0.3, 0.6], [2.4, 0.7], [4.3, 0.55]]) wood.push(new THREE.CylinderGeometry(0.04, 0.1, 1.7, 5).translate(0, 0.85, 0).rotateZ(tilt).rotateY(a).translate(0, 2.6, 0));
  const cards = [], centre = new THREE.Vector3(0, 4.2, 0), v = new THREE.Vector3();
  let s = 911;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, u = r() * 2 - 1, k = Math.cbrt(r()), q = Math.sqrt(1 - u * u);
    const p = new THREE.Vector3(Math.cos(a) * q * 1.65 * k, u * 1.35 * k, Math.sin(a) * q * 1.65 * k).add(centre);
    const g = new THREE.PlaneGeometry(1.45, 1.45).toNonIndexed();
    g.rotateX((r() - 0.5) * 2.2); g.rotateY(r() * Math.PI * 2); g.rotateZ((r() - 0.5) * 1.2); g.translate(p.x, p.y, p.z);
    // normaller taç merkezinden dışarı: yumuşak, hacimli ışık
    const pos = g.attributes.position, n = g.attributes.normal;
    for (let j = 0; j < pos.count; j++) { v.fromBufferAttribute(pos, j).sub(centre); v.y += 0.6; v.normalize(); n.setXYZ(j, v.x, v.y, v.z); }
    const back = g.clone();
    for (const name of ['position', 'normal', 'uv']) {
      const at = back.attributes[name], size = at.itemSize;
      for (let t = 0; t < at.count; t += 3) for (let c = 0; c < size; c++) { const x = at.array[(t + 1) * size + c]; at.array[(t + 1) * size + c] = at.array[(t + 2) * size + c]; at.array[(t + 2) * size + c] = x; }
    }
    cards.push(g, back);
  }
  treeGeo = { wood: mergeGeometries(wood.map(g => g.toNonIndexed())), leaves: mergeGeometries(cards) };
  return treeGeo;
}

/* ---------- şehir ---------- */
export function buildCity(renderer, quality, night) {
  seed = 4242;
  const T = night ? NIGHT : DAY, lowQ = quality === 'dusuk';
  const M = materials(night);
  const scene = new THREE.Scene();
  const env = makeEnv(renderer, T);
  scene.environment = env.texture;
  scene.fog = new THREE.FogExp2(new THREE.Color(T.fog[0]), T.fog[1]);
  const sky = skyMesh(T, 1500); sky.renderOrder = -1; scene.add(sky);
  const sun = new THREE.DirectionalLight(T.sunColor, T.sunI);
  const sunDir = new THREE.Vector3(...T.sun).normalize();
  sun.castShadow = !lowQ;
  const sm = quality === 'yuksek' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 320 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]));

  const colliders = new Colliders(), stations = [], repairs = [], hides = [], lots = [], blocks = [], parked = [], trees = [];
  const own = []; // yalnızca bu şehre ait malzemeler
  const bucket = new Map();
  const put = (mat, geo) => { if (!bucket.has(mat)) bucket.set(mat, []); bucket.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
  const tint = new THREE.Color();
  const tinted = (color, geo) => {
    geo = geo.index ? geo.toNonIndexed() : geo;
    tint.set(color); if (night) tint.multiplyScalar(0.62);
    const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([tint.r, tint.g, tint.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  };
  // renk yazısı verilirse ortak boyalı (ya da metal) malzemeye eklenir
  const shape = (mat, geo, metal) => typeof mat === 'string' ? put(metal ? M.metal : M.solid, tinted(mat, geo)) : put(mat, geo);
  const boxAt = (mat, w, h, d, x, y, z, ry = 0, metal = false) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); shape(mat, g.translate(x, y, z), metal); };
  const cylAt = (mat, r0, r1, h, x, y, z, seg = 8, metal = false) => shape(mat, new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), metal);
  // dört köşeli yüzey; n yönüne bakacak şekilde sarılır
  function quad(mat, p, uv, n) {
    const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], vx = p[2][0] - p[0][0], vy = p[2][1] - p[0][1], vz = p[2][2] - p[0][2];
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
    const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap(i => p[i]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => n), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap(i => uv[i]), 2));
    put(mat, g);
  }
  // yatay zemin parçası; doku dünya koordinatına göre döşenir
  function ground(mat, x0, z0, x1, z1, y = 0, s = 4) {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
    quad(mat, [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], [[x0 / s, -z0 / s], [x0 / s, -z1 / s], [x1 / s, -z1 / s], [x1 / s, -z0 / s]], [0, 1, 0]);
  }
  const flatDecal = (mat, x, y, z, w, d) => quad(mat, [[x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2]], [[0, 1], [0, 0], [1, 0], [1, 1]], [0, 1, 0]);
  // dikey pano: merkez, baktığı yön
  function panel(mat, x, y, z, w, h, nx, nz, uv = [0, 0, 1, 1]) {
    const rx = nz * w / 2, rz = -nx * w / 2;
    quad(mat, [[x - rx, y - h / 2, z - rz], [x + rx, y - h / 2, z + rz], [x + rx, y + h / 2, z + rz], [x - rx, y + h / 2, z - rz]], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], [nx, 0, nz]);
  }

  ground(M.ground, -HALF - 240, -HALF - 240, HALF + 240, HALF + 240, -0.3, 16);

  /* ---------- yollar ---------- */
  const roadQuad = (mat, pts, uvs) => quad(mat, pts.map(([x, z]) => [x, 0, z]), uvs, [0, 1, 0]);
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) for (const axis of [0, 1]) {
    const f = axis ? [1, 0] : [0, 1];
    const node = axis ? [line(j), line(i)] : [line(i), line(j)];
    // d: kavşağa yaklaşan sürücünün yönü; u sürücünün sağı
    for (const [from, d] of [[8, [-f[0], -f[1]]], [72, f]]) {
      const r = [-d[1], d[0]], ex = node[0] + f[0] * from, ez = node[1] + f[1] * from;
      const at = (u, v) => [ex + r[0] * u - d[0] * v, ez + r[1] * u - d[1] * v];
      roadQuad(M.cross, [at(-8, 0), at(8, 0), at(8, 8), at(-8, 8)], [[0, 1], [1, 1], [1, 0], [0, 0]]);
    }
    const r = [-f[1], f[0]];
    const at = (u, s) => [node[0] + r[0] * u + f[0] * s, node[1] + r[1] * u + f[1] * s];
    roadQuad(M.mid, [at(-8, 16), at(8, 16), at(8, 64), at(-8, 64)], [[0, 1], [1, 1], [1, 4], [0, 4]]);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = line(i), z = line(j);
    roadQuad(M.inter, [[x - 8, z - 8], [x + 8, z - 8], [x + 8, z + 8], [x - 8, z + 8]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  /* ---------- bina ---------- */
  function building(x0, z0, x1, z1, h, street, forced) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const pool = h >= 36 ? M.styles.filter(s => s.kind === 'cam' || s.kind === 'beton') : M.styles.filter(s => s.kind !== 'cam');
    const style = forced || choose(pool);
    const faces = [['xm', [-1, 0], [x0, cz], d], ['xp', [1, 0], [x1, cz], d], ['zm', [0, -1], [cx, z0], w], ['zp', [0, 1], [cx, z1], w]];
    for (const [key, [nx, nz], [fx, fz], len] of faces) {
      const bays = Math.max(1, Math.round(len / 3));
      panel(style.mat, fx, h / 2, fz, len, h, nx, nz, [0, 0, bays / 4, h / 12]);
      // köşe pervazı ve korkuluk
      boxAt('#cfc9bd', Math.abs(nz) * (len + 0.3) + 0.3, 0.7, Math.abs(nx) * (len + 0.3) + 0.3, fx, h + 0.3, fz);
      // binanın dibinde yumuşak gölge
      const rx = nz, rz = -nx, e = 1.5;
      quad(M.shade, [[fx - rx * len / 2, 0.062, fz - rz * len / 2], [fx + rx * len / 2, 0.062, fz + rz * len / 2], [fx + rx * (len / 2 + e) + nx * e, 0.062, fz + rz * (len / 2 + e) + nz * e], [fx - rx * (len / 2 + e) + nx * e, 0.062, fz - rz * (len / 2 + e) + nz * e]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0]);
      if (!street?.[key]) { boxAt('#8a8781', 0.18, h - 0.6, 0.18, fx + nx * 0.12 + rx * (len / 2 - 1.5), h / 2, fz + nz * 0.12 + rz * (len / 2 - 1.5)); continue; }
      // zemin kat: dükkân vitrinleri, tente, silme
      const n = Math.max(1, Math.round(len / 6)), sw = len / n;
      for (let k = 0; k < n; k++) {
        const o = -len / 2 + (k + 0.5) * sw, sx = fx + rx * o + nx * 0.07, sz = fz + rz * o + nz * 0.07, cell = Math.floor(rnd() * 8), col = cell % 4, row = Math.floor(cell / 4);
        panel(M.shop, sx, 1.83, sz, sw, 3.56, nx, nz, [col / 4, 1 - (row + 1) / 2, (col + 1) / 4, 1 - row / 2]);
        if (rnd() < 0.3) {
          const aw = sw * 0.42, at = (side, out, y) => [sx + rx * side * aw + nx * out, y, sz + rz * side * aw + nz * out];
          quad(choose(M.awnings), [at(-1, 0.05, 3.0), at(1, 0.05, 3.0), at(1, 1.15, 2.55), at(-1, 1.15, 2.55)], [[0, 1], [sw / 2.4, 1], [sw / 2.4, 0], [0, 0]], [nx * 0.37, 0.93, nz * 0.37]);
        }
      }
      boxAt('#d5cfc2', Math.abs(nz) * len + 0.5, 0.28, Math.abs(nx) * len + 0.5, fx, 3.75, fz);
      // balkonlar (balkon kapılarının önünde)
      if (style.kind === 'balkon') {
        const bw = len / bays;
        for (let k = 1; k < bays; k += 2) for (let f = 2; f < Math.min(9, Math.floor(h / 3)); f++) {
          const o = -len / 2 + (k + 0.5) * bw, at = (side, out, y) => [fx + rx * (o + side) + nx * out, y, fz + rz * (o + side) + nz * out];
          const half = bw * 0.44, y = f * 3 + 0.02;
          boxAt('#dcd7cb', Math.abs(nz) * half * 2 + Math.abs(nx) * 1.05, 0.14, Math.abs(nx) * half * 2 + Math.abs(nz) * 1.05, fx + rx * o + nx * 0.52, y, fz + rz * o + nz * 0.52);
          quad(M.rail, [at(-half, 1.02, y + 0.07), at(half, 1.02, y + 0.07), at(half, 1.02, y + 1.0), at(-half, 1.02, y + 1.0)], [[0, 0], [half * 1.3, 0], [half * 1.3, 1], [0, 1]], [nx, 0, nz]);
          for (const s of [-half, half]) quad(M.rail, [at(s, 0, y + 0.07), at(s, 1.02, y + 0.07), at(s, 1.02, y + 1.0), at(s, 0, y + 1.0)], [[0, 0], [0.65, 0], [0.65, 1], [0, 1]], [rx * Math.sign(s), 0, rz * Math.sign(s)]);
        }
      }
    }
    ground('#57585d', x0, z0, x1, z1, h);
    // çatı: merdiven kulesi, su depoları, güneş ısıtıcısı, anten
    boxAt('#b9b4aa', 3.2, 2.6, 3, cx + (rnd() - 0.5) * w * 0.4, h + 1.3, cz + (rnd() - 0.5) * d * 0.4);
    if (w > 9 && d > 9) for (let k = 0; k < 1 + rnd() * 3; k++) {
      const x = x0 + 2 + rnd() * (w - 4), z = z0 + 2 + rnd() * (d - 4);
      if (h < 30 && rnd() < 0.6) { boxAt('#1c2a44', 1.9, 0.1, 1.3, x, h + 0.75, z, 0, true); shape('#e8eaec', new THREE.CylinderGeometry(0.34, 0.34, 1.9, 10).rotateZ(Math.PI / 2).translate(x, h + 1.25, z - 0.8), false); }
      else { cylAt(choose(['#e6e6e2', '#3d6fb5', '#8d9096']), 0.75, 0.75, 1.5, x, h + 1.35, z, 10); boxAt('#4a4d55', 1.2, 0.6, 1.2, x, h + 0.3, z); }
    }
    boxAt('#63666e', 0.07, 3.4, 0.07, cx - w * 0.3, h + 1.7, cz + d * 0.3, 0, true);
    // çatı reklamı
    if (street && rnd() < 0.09 && h < 44) {
      const key = ['zm', 'zp', 'xm', 'xp'].find(k => street[k]);
      if (key) { const [, [nx, nz], [fx, fz]] = faces.find(f => f[0] === key); panel(choose(M.ads), fx - nx * 0.5, h + 2.2, fz - nz * 0.5, 9, 2.2, nx, nz); for (const s of [-3.5, 3.5]) boxAt('#3a3d46', 0.15, 1.4, 0.15, fx + nz * s - nx * 0.6, h + 0.8, fz - nx * s - nz * 0.6, 0, true); }
    }
    colliders.add(x0, z0, x1, z1);
    blocks.push({ x0, z0, x1, z1 });
  }

  const tree = (x, z, s = 1) => {
    trees.push({ x, z, s: s * (0.85 + rnd() * 0.3), ry: rnd() * 6.3, v: rnd() < 0.65 ? 0 : 1 });
    colliders.add(x - 0.25, z - 0.25, x + 0.25, z + 0.25, true);
  };
  const bench = (x, z, ry) => {
    const at = (dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
    for (const [dz, y, h] of [[0, 0.47, 0.07], [-0.24, 0.8, 0.32]]) { const [px, pz] = at(0, dz); boxAt('#8a5a32', 1.8, h, dz ? 0.06 : 0.46, px, y, pz, ry); }
    for (const dx of [-0.75, 0.75]) { const [px, pz] = at(dx, -0.05); boxAt('#2c2f36', 0.08, 0.46, 0.44, px, 0.25, pz, ry, true); }
  };
  const car = (x, z, yaw) => {
    const type = choose(LITE_TYPES), size = liteSize(type);
    parked.push({ type, x, z, yaw, color: choose(PARKED_COLORS) });
    const along = Math.abs(Math.cos(yaw)) > 0.5, hw = size.W / 2 - 0.06, hl = size.L / 2 - 0.08;
    colliders.add(x - (along ? hw : hl), z - (along ? hl : hw), x + (along ? hw : hl), z + (along ? hl : hw), true);
  };
  const typeOf = (i, j) => SPECIAL[`${i},${j}`];

  /* ---------- yapı adaları ---------- */
  const W2 = 2.5; // kaldırım genişliği
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
    const x0 = line(i) + ROAD / 2, x1 = line(i + 1) - ROAD / 2, z0 = line(j) + ROAD / 2, z1 = line(j + 1) - ROAD / 2;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const type = typeOf(i, j) || (rnd() < 0.72 ? 'alley' : 'solid');
    const ix0 = x0 + W2, ix1 = x1 - W2, iz0 = z0 + W2, iz1 = z1 - W2;
    const gap = type === 'alley' ? 4.5 : DRIVEWAY.includes(type) ? 7 : 0;

    // kaldırım halkası ve bordür (giriş ağızları açık)
    for (const [a, b] of gap ? [[x0, cx - gap], [cx + gap, x1]] : [[x0, x1]]) { ground(M.walk, a, z0, b, iz0, 0.05); ground(M.walk, a, iz1, b, z1, 0.05); }
    for (const [a, b] of gap ? [[iz0, cz - gap], [cz + gap, iz1]] : [[iz0, iz1]]) { ground(M.walk, x0, a, ix0, b, 0.05); ground(M.walk, ix1, a, x1, b, 0.05); }
    const mouth = type === 'alley' ? M.paver : type === 'lot' || type === 'hide' ? M.tarmac : M.apron;
    if (gap) { ground(mouth, cx - gap, z0, cx + gap, iz0, 0.05); ground(mouth, cx - gap, iz1, cx + gap, z1, 0.05); ground(mouth, x0, cz - gap, ix0, cz + gap, 0.05); ground(mouth, ix1, cz - gap, x1, cz + gap, 0.05); }
    for (const [from, to] of gap ? [[0, 32 - gap], [32 + gap, 64]] : [[0, 64]]) {
      for (const [a, b, paint] of [[from, Math.min(to, 7), 1], [Math.max(from, 7), Math.min(to, 57), 0], [Math.max(from, 57), to, 1]]) {
        if (b - a < 0.05) continue;
        const m = (a + b) / 2, len = b - a;
        // köşelerde sarı-siyah bordür
        for (const [bx, bz, along] of [[x0 + m, z0 + 0.11, 1], [x0 + m, z1 - 0.11, 1], [x0 + 0.11, z0 + m, 0], [x1 - 0.11, z0 + m, 0]]) {
          if (paint) for (let k = 0; k < len; k += 1) { const s = a + k + 0.5 - m; boxAt(k % 2 ? '#e3b21c' : '#23252a', along ? 1 : 0.22, 0.11, along ? 0.22 : 1, bx + (along ? s : 0), 0.045, bz + (along ? 0 : s)); }
          else boxAt('#b9b8b2', along ? len : 0.22, 0.11, along ? 0.22 : len, bx, 0.045, bz);
        }
      }
    }

    const height = () => 12 + Math.floor(rnd() * rnd() * 9) * 6;
    if (type === 'alley') {
      const a = 4.5; // ara sokağın yarısı
      ground(M.paver, ix0, iz0, ix1, iz1, 0.05);
      for (const [ax0, ax1, sx] of [[ix0, cx - a, 'xm'], [cx + a, ix1, 'xp']]) for (const [az0, az1, sz] of [[iz0, cz - a, 'zm'], [cz + a, iz1, 'zp']]) building(ax0, az0, ax1, az1, height(), { [sx]: true, [sz]: true });
      for (let k = 0; k < 3; k++) { const s = rnd() < 0.5 ? -1 : 1, along = 10 + rnd() * 16; boxAt(choose(['#2f6b45', '#2a4d7a', '#55585f']), 1.1, 1.2, 1.7, cx + s * (a - 0.7), 0.66, cz + (rnd() < 0.5 ? -along : along)); }
    } else if (type === 'solid') {
      ground(M.apron, ix0, iz0, ix1, iz1, 0.05);
      building(ix0, iz0, ix1, iz1, 18 + Math.floor(rnd() * 10) * 6, { xm: true, xp: true, zm: true, zp: true });
    } else if (type === 'park') {
      const p = 2.5;
      for (const [a, b] of [[ix0, cx - p], [cx + p, ix1]]) for (const [c, d] of [[iz0, cz - p], [cz + p, iz1]]) ground(M.grass, a, c, b, d, 0.05, 8);
      ground(M.paver, cx - p, iz0, cx + p, iz1, 0.05); ground(M.paver, ix0, cz - p, cx - p, cz + p, 0.05); ground(M.paver, cx + p, cz - p, ix1, cz + p, 0.05);
      for (let k = 0; k < 26; k++) { const x = ix0 + 1.5 + rnd() * (ix1 - ix0 - 3), z = iz0 + 1.5 + rnd() * (iz1 - iz0 - 3); if (Math.abs(x - cx) > 6 && Math.abs(z - cz) > 6 && Math.hypot(x - cx - 12, z - cz - 12) > 7) tree(x, z, 1.3); }
      // fıskiyeli havuz
      cylAt('#c9c5ba', 4.2, 4.4, 0.6, cx + 12, 0.35, cz + 12, 24); const water = new THREE.CircleGeometry(3.7, 24).rotateX(-Math.PI / 2).translate(cx + 12, 0.67, cz + 12); put(M.water, water);
      cylAt('#c9c5ba', 0.35, 0.55, 1.9, cx + 12, 1.3, cz + 12); cylAt('#c9c5ba', 1.3, 0.5, 0.3, cx + 12, 2.35, cz + 12, 16);
      colliders.add(cx + 8.4, cz + 8.4, cx + 15.6, cz + 15.6, true);
      for (const [x, z, ry] of [[-3.4, -14, Math.PI / 2], [3.4, -22, -Math.PI / 2], [-3.4, 16, Math.PI / 2], [-16, 3.4, Math.PI], [18, -3.4, 0]]) bench(cx + x, cz + z, ry);
      for (let k = 0; k < 40; k++) boxAt(choose(['#d94a5a', '#f2c230', '#e8e4da', '#8a5ac4']), 0.22, 0.2, 0.22, cx - 14 + rnd() * 5, 0.15, cz - 14 + rnd() * 5);
    } else if (type === 'gas') {
      ground(M.apron, ix0, iz0, ix1, iz1, 0.05);
      boxAt('#eceae4', 26, 0.55, 18, cx, 5.45, cz); boxAt('#c4161c', 26.3, 0.3, 18.3, cx, 5.85, cz); boxAt('#ffb020', 26.34, 0.09, 18.34, cx, 5.62, cz);
      for (const sx of [-11, 11]) for (const sz of [-7, 7]) { boxAt('#c9ced6', 0.45, 5.2, 0.45, cx + sx, 2.6, cz + sz, 0, true); boxAt('#c4161c', 0.6, 0.9, 0.6, cx + sx, 0.45, cz + sz); colliders.add(cx + sx - 0.3, cz + sz - 0.3, cx + sx + 0.3, cz + sz + 0.3, true); }
      for (const sx of [-6, 6]) {
        boxAt('#b9b8b2', 1.5, 0.22, 6.4, cx + sx, 0.14, cz);
        for (const sz of [-1.8, 1.8]) {
          boxAt('#c4161c', 0.7, 1.5, 0.85, cx + sx, 0.98, cz + sz); boxAt('#eceae4', 0.76, 0.42, 0.92, cx + sx, 1.94, cz + sz); boxAt('#0d0f14', 0.73, 0.3, 0.5, cx + sx, 1.42, cz + sz);
          for (const s of [-1, 1]) { boxAt('#16181d', 0.07, 0.3, 0.12, cx + sx + s * 0.39, 1.1, cz + sz + 0.22); shape('#101114', new THREE.TorusGeometry(0.34, 0.025, 6, 14, Math.PI * 1.4).rotateY(Math.PI / 2).translate(cx + sx + s * 0.4, 0.86, cz + sz - 0.05), false); }
        }
        for (const sz of [-3.5, 3.5]) cylAt('#e3b21c', 0.11, 0.11, 0.9, cx + sx, 0.45, cz + sz);
        colliders.add(cx + sx - 0.5, cz - 2.4, cx + sx + 0.5, cz + 2.4, true);
      }
      for (let k = -3; k <= 3; k++) for (const z of [-4, 4]) { boxAt(M.lamp, 1.3, 0.06, 0.7, cx + k * 3.4, 5.15, cz + z); if (night) flatDecal(M.glow, cx + k * 3.4, 0.07, cz + z, 8, 8); }
      for (const s of [-1, 1]) panel(M.petrol, cx, 6.85, cz + s * 9, 8, 1.7, 0, s);
      // market ve fiyat direği
      building(cx - 9, iz1 - 8, cx + 9, iz1, 4.2, { zm: true }, M.styles[1]);
      boxAt('#c4161c', 2.6, 6.4, 0.35, ix0 + 4, 3.2, iz0 + 4); for (const s of [-1, 1]) panel(M.price, ix0 + 4, 4.1, iz0 + 4 + s * 0.19, 2.3, 3.45, 0, s); colliders.add(ix0 + 2.7, iz0 + 3.8, ix0 + 5.3, iz0 + 4.2, true);
      stations.push({ x: cx, z: cz, r: 13 });
    } else if (type === 'repair') {
      ground(M.apron, ix0, iz0, ix1, iz1, 0.05);
      building(ix0 + 4, cz + 10, ix1 - 4, iz1, 9, null, M.styles[2]);
      panel(M.workshop, cx, 6.6, cz + 9.86, 20, 3.8, 0, -1);
      for (const sx of [-9, 0, 9]) { boxAt('#2a2d34', 6.9, 4.2, 0.14, cx + sx, 2.1, cz + 9.96); panel(M.shutter, cx + sx, 2, cz + 9.86, 6.4, 3.9, 0, -1); }
      for (const sx of [-12, 12]) boxAt('#d9a521', 0.3, 0.02, 16, cx + sx, 0.062, cz);
      for (const [x, n] of [[-17, 5], [-15.6, 3], [17, 4]]) for (let k = 0; k < n; k++) shape('#16171a', new THREE.TorusGeometry(0.42, 0.17, 8, 16).rotateX(Math.PI / 2).translate(cx + x, 0.22 + k * 0.33, cz + 8.6), false);
      colliders.add(cx - 17.7, cz + 8, cx - 15, cz + 9.3, true); colliders.add(cx + 16.3, cz + 8, cx + 17.7, cz + 9.3, true);
      repairs.push({ x: cx, z: cz, r: 12 });
    } else if (type === 'hide') {
      // üç yanı duvarlı, üstü kapalı otopark
      ground(M.tarmac, ix0, iz0, ix1, iz1, 0.05);
      const side = (i + j) % 4, w = 17, t = 0.8, hx = cx, hz = cz;
      const walls = [[hx - w, hz - w, hx + w, hz - w + t], [hx + w - t, hz - w, hx + w, hz + w], [hx - w, hz + w - t, hx + w, hz + w], [hx - w, hz - w, hx - w + t, hz + w]];
      walls.forEach((b, k) => { if (k === side) return; boxAt('#9a9d9f', b[2] - b[0], 4.6, b[3] - b[1], (b[0] + b[2]) / 2, 2.3, (b[1] + b[3]) / 2); boxAt('#2a5d9c', b[2] - b[0] + 0.06, 0.5, b[3] - b[1] + 0.06, (b[0] + b[2]) / 2, 1.3, (b[1] + b[3]) / 2); colliders.add(...b);
        // havalandırma açıklıkları ve tabela
        const flat = k % 2 === 0, mx = (b[0] + b[2]) / 2, mz = (b[1] + b[3]) / 2, n = [[0, -1], [1, 0], [0, 1], [-1, 0]][k];
        for (let q = -13; q <= 13; q += 5.2) {
          const px = mx + (flat ? q : 0), pz = mz + (flat ? 0 : q);
          boxAt('#121419', flat ? 3.4 : t + 0.08, 1.15, flat ? t + 0.08 : 3.4, px, 3.15, pz);
          for (let v = -1.2; v <= 1.2; v += 0.6) boxAt('#5c6068', flat ? 0.08 : t + 0.14, 1.15, flat ? t + 0.14 : 0.08, px + (flat ? v : 0), 3.15, pz + (flat ? 0 : v), 0, true);
        }
        panel(M.parking, mx + n[0] * (t / 2 + 0.06), 2.05, mz + n[1] * (t / 2 + 0.06), 5, 1.05, n[0], n[1]);
      });
      boxAt('#3a3d44', w * 2 + 0.6, 0.55, w * 2 + 0.6, hx, 4.87, hz);
      for (const sx of [-6, 6]) for (const sz of [-6, 6]) { const px = hx + sx * 1.1, pz = hz + sz * 1.1; boxAt('#a7a9a8', 0.6, 4.6, 0.6, px, 2.3, pz); boxAt(M.hazard, 0.64, 1.1, 0.64, px, 0.55, pz); colliders.add(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3); }
      for (let k = -2; k <= 2; k++) { boxAt(M.lamp, 0.3, 0.06, 2.4, hx + k * 6, 4.56, hz); if (night) flatDecal(M.glow, hx + k * 6, 0.07, hz, 9, 12); }
      for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) boxAt('#dcdbd2', 0.1, 0.02, 4.6, hx + k * 3.2, 0.062, hz + s * 12.5);
      const dir = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
      panel(M.parking, hx + dir[0] * (w + 0.36), 4.88, hz + dir[1] * (w + 0.36), 7, 1.5, dir[0], dir[1]);
      hides.push({ x: hx, z: hz, r: w - 1 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) tree(hx + sx * 25, hz + sz * 25, 1.2);
    } else if (type === 'lot') {
      ground(M.tarmac, ix0, iz0, ix1, iz1, 0.05);
      for (let k = 0; k <= 16; k++) { const x = x0 + 3 + k * 3.2; for (const [a, b] of [[14, 19.5], [40, 45.5], [45.5, 51], [59, 64.5]]) boxAt('#dcdbd2', 0.12, 0.02, b - a, x, 0.062, line(j) + a); }
      boxAt('#e8e6df', 3, 2.5, 2.4, ix1 - 3, 1.3, iz0 + 3); boxAt('#1565d8', 3.4, 0.2, 2.8, ix1 - 3, 2.65, iz0 + 3); colliders.add(ix1 - 4.5, iz0 + 1.8, ix1 - 1.5, iz0 + 4.2);
      boxAt('#5a5e66', 0.15, 4, 0.15, ix0 + 0.8, 2, iz0 + 0.8, 0, true); for (const s of [-1, 1]) panel(M.parking, ix0 + 0.8, 4.3, iz0 + 0.8 + s * 0.09, 4, 1, 0, s);
      lots.push({ i, j, x: line(i), z: line(j) });
    }
  }

  /* ---------- sokak boyu: lambalar, ağaçlar, park etmiş araçlar, eşyalar ---------- */
  const lampPost = (x, z, ax, az) => {
    cylAt('#4b5058', 0.075, 0.14, 7.4, x, 3.7, z, 8, true); cylAt('#3a3e46', 0.2, 0.22, 0.5, x, 0.25, z, 8, true);
    boxAt('#4b5058', Math.abs(ax) * 1.9 + 0.1, 0.1, Math.abs(az) * 1.9 + 0.1, x + ax * 0.9, 7.38, z + az * 0.9, 0, true);
    boxAt('#3a3e46', 0.75, 0.16, 0.42, x + ax * 1.85, 7.36, z + az * 1.85, Math.abs(az) ? Math.PI / 2 : 0, true);
    boxAt(M.lamp, 0.55, 0.05, 0.3, x + ax * 1.85, 7.26, z + az * 1.85, Math.abs(az) ? Math.PI / 2 : 0);
    if (night) flatDecal(M.glow, x + ax * 3.4, 0.07, z + az * 3.4, 17, 17);
    colliders.add(x - 0.16, z - 0.16, x + 0.16, z + 0.16, true);
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) for (const axis of [0, 1]) {
    const at = (s, lat) => axis ? [line(j) + s, line(i) + lat] : [line(i) + lat, line(j) + s];
    const out = side => axis ? [0, side] : [side, 0];
    for (const [s, side] of [[24, 1], [56, -1]]) { const [x, z] = at(s, side * 8.55), [ox, oz] = out(side); lampPost(x, z, -ox, -oz); }
    for (const side of [-1, 1]) {
      // bu taraftaki yapı adası
      const bi = axis ? j : i + (side < 0 ? -1 : 0), bj = axis ? i + (side < 0 ? -1 : 0) : j;
      if (bi < 0 || bj < 0 || bi >= N - 1 || bj >= N - 1) continue;
      const special = typeOf(bi, bj), [ox, oz] = out(side), inward = Math.atan2(-ox, -oz);
      if (rnd() < 0.62) for (const s of [15, 32, 48, 65]) if (!DRIVEWAY.includes(special) || s < 25 || s > 55) { const [x, z] = at(s + rnd() * 2 - 1, side * 9.0); tree(x, z, 0.72); }
      if (rnd() < 0.5) { const [x, z] = at(19 + rnd() * 3, side * 9.9); bench(x, z, inward); }
      if (rnd() < 0.6) { const [x, z] = at(27 + rnd() * 2, side * 8.7); cylAt('#2f6b45', 0.27, 0.23, 0.85, x, 0.48, z, 10); cylAt('#1d2420', 0.3, 0.3, 0.07, x, 0.94, z, 10); colliders.add(x - 0.27, z - 0.27, x + 0.27, z + 0.27, true); }
      if (rnd() < 0.3) { const [x, z] = at(60, side * 8.6); cylAt('#c4161c', 0.15, 0.17, 0.62, x, 0.36, z); shape('#c4161c', new THREE.SphereGeometry(0.17, 8, 6).translate(x, 0.68, z), false); colliders.add(x - 0.17, z - 0.17, x + 0.17, z + 0.17, true); }
      if (special) continue; // girişlerin önü boş kalsın
      // otobüs durağı
      const stop = rnd() < 0.09;
      if (stop) {
        const box = (ds, lat, y, len, h, deep, color, metal) => { const [x, z] = at(56 + ds, side * lat); boxAt(color, axis ? len : deep, h, axis ? deep : len, x, y, z, 0, metal); };
        box(0, 9.6, 2.55, 4.2, 0.12, 1.6, '#2a5d9c'); box(0, 10.3, 1.35, 4, 2.1, 0.06, '#8fb4c8', true); for (const ds of [-2, 2]) box(ds, 9.0, 1.3, 0.1, 2.5, 0.1, '#c9ced6', true);
        const [x, z] = at(56, side * 9.95); bench(x, z, inward);
        const [px, pz] = at(54.6, side * 10.22); panel(choose(M.ads), px, 1.7, pz, 1.6, 0.8, -ox, -oz);
      }
      for (let k = 0; k < 8; k++) {
        const s = 19 + k * 6;
        if (rnd() > 0.3 || (stop && s > 46)) continue;
        const [x, z] = at(s + rnd() * 0.6 - 0.3, side * 6.78);
        // trafiğin aktığı yöne bakar
        car(x, z, axis ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side < 0 ? 0 : Math.PI));
      }
    }
  }

  /* ---------- trafik ışıkları ve sokak tabelaları ---------- */
  const lights = {};
  for (const axis of ['x', 'z']) { lights[axis] = {}; for (const k of ['r', 'y', 'g']) { lights[axis][k] = new THREE.MeshBasicMaterial(); own.push(lights[axis][k]); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = line(i), z = line(j);
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (i - d[0] < 0 || i - d[0] >= N || j - d[1] < 0 || j - d[1] >= N) continue;
      const r = [-d[1], d[0]], px = x + d[0] * 8.9 + r[0] * 8.9, pz = z + d[1] * 8.9 + r[1] * 8.9, axis = d[0] ? 'x' : 'z';
      cylAt('#3c4048', 0.09, 0.13, 5.6, px, 2.8, pz, 8, true);
      boxAt('#3c4048', Math.abs(r[0]) * 4.6 + 0.1, 0.11, Math.abs(r[1]) * 4.6 + 0.1, px - r[0] * 2.3, 5.45, pz - r[1] * 2.3, 0, true);
      for (const [hx, hy, hz] of [[px - r[0] * 4.6, 5.05, pz - r[1] * 4.6], [px - r[0] * 0.3, 3.2, pz - r[1] * 0.3]]) {
        boxAt('#15161a', d[0] ? 0.3 : 0.46, 1.18, d[0] ? 0.46 : 0.3, hx, hy, hz);
        [['r', 0.36], ['y', 0], ['g', -0.36]].forEach(([k, dy]) => {
          put(lights[axis][k], new THREE.CircleGeometry(0.135, 10).rotateY(Math.atan2(-d[0], -d[1])).translate(hx - d[0] * 0.16, hy + dy, hz - d[1] * 0.16));
          boxAt('#15161a', d[0] ? 0.2 : 0.34, 0.05, d[0] ? 0.34 : 0.2, hx - d[0] * 0.24, hy + dy + 0.16, hz - d[1] * 0.24);
        });
      }
      colliders.add(px - 0.16, pz - 0.16, px + 0.16, pz + 0.16, true);
    }
    // köşede sokak adı
    if (x < HALF && z < HALF) {
      const px = x + 9, pz = z + 9, name = M.streets[(i + j * 3) % M.streets.length];
      cylAt('#8d939c', 0.04, 0.04, 2.9, px, 1.45, pz, 6, true);
      for (const s of [-1, 1]) panel(name, px + 0.75, 2.75, pz + s * 0.015, 1.5, 0.38, 0, s);
    }
  }

  /* ---------- şehrin çevresi ---------- */
  const edge = HALF + ROAD / 2 + 1;
  for (const [x0, z0, x1, z1] of [[-edge - 4, -edge - 4, edge + 4, -edge], [-edge - 4, edge, edge + 4, edge + 4], [-edge - 4, -edge, -edge, edge], [edge, -edge, edge + 4, edge]]) {
    boxAt('#a5a7a6', x1 - x0, 1.3, z1 - z0, (x0 + x1) / 2, 0.65, (z0 + z1) / 2); boxAt(M.hazard, x1 - x0 + 0.04, 0.3, z1 - z0 + 0.04, (x0 + x1) / 2, 1.05, (z0 + z1) / 2); colliders.add(x0, z0, x1, z1);
  }
  for (let k = 0; k < 74; k++) {
    const a = k / 74 * Math.PI * 2, r = HALF + 80 + rnd() * 100, h = 24 + Math.floor(rnd() * 12) * 6, s = 24 + rnd() * 20;
    const x = Math.cos(a) * r * 1.25, z = Math.sin(a) * r * 1.25, style = choose(M.styles);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) panel(style.mat, x + nx * s / 2, h / 2, z + nz * s / 2, s, h, nx, nz, [0, 0, Math.round(s / 3) / 4, h / 12]);
    ground('#4c4e55', x - s / 2, z - s / 2, x + s / 2, z + s / 2, h);
  }

  /* ---------- birleştir: görünmeyen bölgeler çizilmesin ---------- */
  const CHUNK = 320, chunkOf = (x, z) => Math.floor((x + HALF) / CHUNK) * 100 + Math.floor((z + HALF) / CHUNK);
  const noCast = new Set([M.mid, M.cross, M.inter, M.walk, M.paver, M.apron, M.tarmac, M.grass, M.ground, M.shade, M.glow, M.shop, M.water, M.shutter, M.lamp, ...Object.values(lights.x), ...Object.values(lights.z)]);
  const heavy = new Set([...M.styles.map(s => s.mat), M.solid, M.metal, M.walk, M.shop, M.rail]);
  for (const [mat, list] of bucket) {
    const cells = new Map();
    for (const g of list) {
      g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3());
      const k = heavy.has(mat) ? chunkOf(c.x, c.z) : 0;
      if (!cells.has(k)) cells.set(k, []); cells.get(k).push(g);
    }
    const keep = mat.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    for (const geos of cells.values()) {
      for (const g of geos) for (const n of Object.keys(g.attributes)) if (!keep.includes(n)) g.deleteAttribute(n);
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      m.castShadow = !noCast.has(mat); m.receiveShadow = true; scene.add(m);
      if (mat === M.shade || mat === M.glow) m.renderOrder = 1;
      for (const g of geos) g.dispose();
    }
  }
  /* ağaçlar: örnekli çizim */
  {
    const geo = treeGeometry(), dummy = new THREE.Object3D(), cells = new Map();
    for (const t of trees) { const k = chunkOf(t.x, t.z) * 10 + t.v; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    for (const list of cells.values()) {
      for (const [g, mat] of [[geo.wood, M.trunk], [geo.leaves, M.leaves[list[0].v]]]) {
        const m = new THREE.InstancedMesh(g, mat, list.length);
        list.forEach((t, i) => { dummy.position.set(t.x, 0, t.z); dummy.rotation.y = t.ry; dummy.scale.set(t.s, t.s * (t.v ? 1.15 : 1), t.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
        m.castShadow = true; m.receiveShadow = true; scene.add(m);
      }
    }
  }
  const fleet = parkedFleet(scene, parked, night);
  const look = new THREE.Vector3();

  let time = 0, shown = '';
  const ON = { r: '#ff2418', y: '#ffb300', g: '#18ff6a' }, OFF = { r: '#2a0807', y: '#2a2005', g: '#062a14' };
  function paintLights() {
    const key = signalState('x', time) + signalState('z', time);
    if (key === shown) return;
    shown = key;
    for (const axis of ['x', 'z']) { const s = signalState(axis, time); for (const k of ['r', 'y', 'g']) lights[axis][k].color.set(k === s ? ON[k] : OFF[k]).multiplyScalar(k === s ? (night ? 3 : 1.6) : 1); }
  }
  paintLights();

  renderer.toneMappingExposure = T.exposure;
  return {
    scene, night, theme: night ? 'city' : 'coast', grip: night ? 0.96 : 1,
    colliders, stations, repairs, hides, lots, blocks,
    signal: axis => signalState(axis, time),
    update(dt, cam, focus, camera) {
      // bakılan yön; tepeden bakışta her yön çizilir
      time += dt; paintLights();
      camera?.getWorldDirection(look);
      const flat = Math.hypot(look.x, look.z);
      if (camera && flat > 0.6) fleet(cam.x, cam.z, look.x / flat, look.z / flat); else fleet(cam.x, cam.z, 0, 0);
      sky.position.copy(cam);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 140);
    },
    dispose() {
      // dokular ve ortak malzemeler sonraki şehir için saklanır; yalnızca bu sahneye ait olanlar silinir
      scene.traverse(o => {
        o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose();
        for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) m[k]?.dispose();
      });
      for (const m of own) m.dispose();
      sky.material.dispose();
      env.dispose();
    },
  };
}
