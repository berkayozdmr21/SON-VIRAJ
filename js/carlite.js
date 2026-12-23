// Trafik ve park hâlindeki araçlar: oyuncunun arabasıyla aynı gövdenin hafif, tek parça sürümü.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCar, disposeCar } from './cars.js';
import { CARS } from './data.js';

export const LITE_TYPES = ['sedan', 'hatch', 'suv', 'coupe'];
const templates = new Map(), shared = new Map();
const std = o => new THREE.MeshStandardMaterial(o);
const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };

export const paintFor = color => once('paint' + color, () => std({ color, roughness: 0.27, metalness: 0.55, envMapIntensity: 1.3, side: THREE.DoubleSide }));
// cam, plastik, jant ve plaka tek çizimde: her birinin rengi ve pürüzü küçük bir şeritten okunur
const TRIM = [['dark', '#101114', 0.62, 0.2], ['metal', '#c4c9d0', 0.24, 0.95], ['glass', '#1b2835', 0.04, 0.92], ['plate', '#e9ebee', 0.4, 0]];
function trimMaterial() {
  const tex = (pick, srgb) => {
    const c = document.createElement('canvas'); c.width = TRIM.length * 4; c.height = 4;
    const g = c.getContext('2d');
    TRIM.forEach((t, i) => { g.fillStyle = pick(t); g.fillRect(i * 4, 0, 4, 4); });
    const out = new THREE.CanvasTexture(c); out.magFilter = out.minFilter = THREE.NearestFilter; out.generateMipmaps = false;
    if (srgb) out.colorSpace = THREE.SRGBColorSpace;
    return out;
  };
  const orm = tex(t => `rgb(0,${t[2] * 255 | 0},${t[3] * 255 | 0})`);
  return std({ map: tex(t => t[1], true), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, envMapIntensity: 1.2, side: THREE.DoubleSide });
}

function liteWheel(r, width, side) {
  const hw = width / 2, rr = r * 0.66, out = { dark: [], metal: [] };
  const flat = (g, x) => { g.rotateY(side * Math.PI / 2); g.translate(x, 0, 0); return g; };
  out.dark.push(new THREE.CylinderGeometry(r, r, width, 18, 1, true).rotateZ(Math.PI / 2));
  out.dark.push(flat(new THREE.RingGeometry(rr, r, 18), side * hw));
  out.dark.push(flat(new THREE.CircleGeometry(rr, 16), side * hw * 0.35));
  out.metal.push(flat(new THREE.RingGeometry(rr * 0.82, rr, 18), side * (hw + 0.006)));
  out.metal.push(flat(new THREE.CircleGeometry(rr * 0.24, 10), side * (hw + 0.012)));
  for (let i = 0; i < 5; i++) out.metal.push(flat(new THREE.PlaneGeometry(rr * 0.22, rr * 0.7).translate(0, rr * 0.52, 0).rotateZ(i * Math.PI * 0.4), side * (hw + 0.008)));
  return out;
}

function template(type) {
  if (templates.has(type)) return templates.get(type);
  const car = CARS.find(c => c.body === type);
  const model = buildCar(car, { color: '#ffffff' }, { lite: true });
  model.group.updateMatrixWorld(true);
  const lists = { paint: [], glass: [], dark: [], metal: [], plate: [], head: [], tail: [] };
  const clean = g => {
    g = g.index ? g.toNonIndexed() : g.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    return g;
  };
  model.body.traverse(o => {
    if (!o.isMesh) return;
    const k = o.material === model.paint ? 'paint' : o.material === model.headMat ? 'head' : o.material === model.tailMat ? 'tail' : o.material.userData.kind || 'dark';
    const g = clean(o.geometry); g.applyMatrix4(o.matrixWorld); lists[k].push(g);
  });
  for (const [x, z, front] of model.wheelAt) {
    const w = liteWheel(model.dims.wr, front ? model.tireW : model.tireW * 1.1, Math.sign(x));
    for (const [k, gs] of Object.entries(w)) for (const g of gs) lists[k].push(clean(g).translate(x, model.dims.wr, z));
  }
  const geo = {};
  const trim = [];
  TRIM.forEach(([k], i) => {
    for (const g of lists[k]) {
      const uv = new Float32Array(g.attributes.position.count * 2);
      for (let n = 0; n < uv.length; n += 2) { uv[n] = (i + 0.5) / TRIM.length; uv[n + 1] = 0.5; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); trim.push(g);
    }
    delete lists[k];
  });
  lists.trim = trim;
  for (const [k, list] of Object.entries(lists)) if (list.length) geo[k] = mergeGeometries(list);
  const out = { geo, W: model.dims.W, L: model.dims.L, H: model.dims.H, head: model.headMat, tail: model.tailMat, shadowGeo: model.shadow.geometry.clone().rotateX(-Math.PI / 2).translate(0, 0.03, 0), shadowMat: model.shadow.material };
  disposeCar(model);
  templates.set(type, out);
  return out;
}

// lamps: 'night' yanık farlar, 'day' gündüz, 'off' park hâli
function materialFor(t, type, kind, lamps, color) {
  if (kind === 'paint') return paintFor(color);
  if (kind === 'head' || kind === 'tail') return once(kind + type + lamps, () => {
    const m = (kind === 'head' ? t.head : t.tail).clone();
    m.emissiveIntensity = lamps === 'off' ? 0 : kind === 'head' ? (lamps === 'night' ? 3 : 0.5) : lamps === 'night' ? 2.2 : 0.6;
    return m;
  });
  return once('trim', trimMaterial);
}

export function liteCar(type, color, night = false) {
  const t = template(type), group = new THREE.Group();
  for (const [kind, g] of Object.entries(t.geo)) {
    const me = new THREE.Mesh(g, materialFor(t, type, kind, night ? 'night' : 'day', color));
    me.castShadow = kind === 'paint'; me.userData.shared = true; group.add(me);
  }
  const sh = new THREE.Mesh(t.shadowGeo, t.shadowMat); sh.userData.shared = true; group.add(sh);
  return { group, W: t.W, L: t.L, H: t.H };
}
export const liteSize = type => template(type);

// Park hâlindeki yüzlerce araç: yalnızca yakındakiler örnekli olarak çizilir
export function parkedFleet(scene, list, night) {
  const byType = new Map();
  for (const c of list) { if (!byType.has(c.type)) byType.set(c.type, []); byType.get(c.type).push(c); }
  const sets = [];
  for (const [type, cars] of byType) {
    const t = template(type);
    const make = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, cars.length); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; scene.add(m); return m; };
    const meshes = Object.entries(t.geo).map(([kind, g]) => ({ kind, mesh: make(g, kind === 'paint' ? paintFor('#ffffff') : materialFor(t, type, kind, night ? 'off' : 'day')) }));
    meshes.push({ kind: 'shadow', mesh: make(t.shadowGeo, t.shadowMat) });
    sets.push({ cars, meshes });
  }
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  let lx = 1e9, lz = 1e9, la = 0;
  return (x, z, fx, fz) => {
    const a = Math.atan2(fx, fz);
    if (Math.hypot(x - lx, z - lz) < 6 && Math.abs(Math.atan2(Math.sin(a - la), Math.cos(a - la))) < 0.12) return;
    lx = x; lz = z; la = a;
    for (const { cars, meshes } of sets) {
      let n = 0;
      for (const c of cars) {
        // arkada kalan ve görüş açısının dışındakiler atlanır
        const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
        if (d > 130 || ((fx || fz) && d > 14 && (dx * fx + dz * fz) / d < 0.45)) continue;
        dummy.position.set(c.x, 0, c.z); dummy.rotation.y = c.yaw; dummy.updateMatrix();
        for (const { kind, mesh } of meshes) { mesh.setMatrixAt(n, dummy.matrix); if (kind === 'paint') mesh.setColorAt(n, color.set(c.color)); }
        n++;
      }
      for (const { mesh } of meshes) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    }
  };
}
