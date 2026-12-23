// Serbest sürüş modları: gezinti, park, zamana karşı, polisten kaçış.
import * as THREE from 'three';
import { CARS, MAPS, buildSpec } from './data.js';
import { buildWorld } from './world.js';
import { buildCity, carCollide, line, nearestLine, N, CELL, HALF } from './city.js';
import { CityTraffic, TrackTraffic, DENSITY, lowCar } from './traffic.js';
import { buildCar, disposeCar, deformCar } from './cars.js';
import { Vehicle, Wreck, wallCollide } from './physics.js';
import { Effects } from './effects.js';
import { drawGauge, drawCare, setAction } from './hud.js';
import { care, applyDamage, powerFactor, gripFactor, damageFromHit, burn, isElectric } from './care.js';
import { startRaceAudio, updateRaceAudio, stopRaceAudio, updateSiren, stopSiren, sfx } from './audio.js';
import { ROAD_HALF } from './track.js';
import { addPit, inPit } from './pits.js';

const $ = id => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const RANGE = 7500; // bir depoyla yaklaşık metre

export const DELIVERY = {
  kolay: { name: 'KOLAY', color: '#37d67a', avg: 10, prize: 4000, traffic: 'az' },
  orta: { name: 'ORTA', color: '#ffc233', avg: 13.5, prize: 9000, traffic: 'orta' },
  zor: { name: 'ZOR', color: '#ff7a2f', avg: 17, prize: 18000, traffic: 'orta' },
  imkansiz: { name: 'İMKANSIZ', color: '#ff2d55', avg: 21, prize: 40000, traffic: 'cok' },
};
export const POLICE = {
  kolay: { name: 'KOLAY', color: '#37d67a', count: 2, speed: 27, sight: 70, hide: 8, prize: 5000, desc: '2 ekip, yavaş' },
  orta: { name: 'ORTA', color: '#ffc233', count: 3, speed: 33, sight: 90, hide: 11, prize: 12000, desc: '3 ekip' },
  zor: { name: 'ZOR', color: '#ff7a2f', count: 5, speed: 40, sight: 110, hide: 14, prize: 25000, desc: '5 hızlı ekip' },
  imkansiz: { name: 'İMKANSIZ', color: '#ff2d55', count: 7, speed: 48, sight: 140, hide: 18, prize: 60000, desc: '7 ekip, çok hızlı' },
};
export const PARK_LEVELS = [
  { name: 'Burun önde, boş alan', row: 3, slot: 9, yaw: 0, fill: 0.25 },
  { name: 'Burun önde, iki araç arası', row: 3, slot: 6, yaw: 0, fill: 1 },
  { name: 'Geri geri park', row: 0, slot: 8, yaw: 0, fill: 0.6 },
  { name: 'Geri geri, iki araç arası', row: 1, slot: 10, yaw: Math.PI, fill: 1 },
  { name: 'Paralel park', row: 'p', slot: 3, yaw: 0, fill: 1 },
  { name: 'Dar alanda geri park (60 sn)', row: 0, slot: 4, yaw: 0, fill: 1, limit: 60, narrow: true },
];

export class Drive {
  constructor({ renderer, mode, mapKey = 'sehirbuyuk', diff = 'kolay', level = 0, traffic = 'az', car, mine, settings, onEnd, onShop, onToast, onPark }) {
    Object.assign(this, { renderer, mode, mapKey, diffKey: diff, level, car, mine, settings, onEnd, onShop, onToast, onPark });
    care(mine);
    this.input = { steer: 0, throttle: 0, brake: 0, nitro: false, handbrake: false };
    this.t = 0; this.time = 0; this.stateT = 0; this.shake = 0; this.ended = false; this.pitting = false;
    this.camMode = mode === 'park' ? 1 : settings.cam || 0;
    this.isCity = mode !== 'free' || mapKey === 'sehirbuyuk';
    this.live = mode === 'delivery' || mode === 'police'; // süre ve takip durmaz
    const night = mode === 'police';
    if (this.isCity) this.world = buildCity(renderer, settings.quality, night);
    else {
      this.world = buildWorld(MAPS.find(m => m.key === mapKey), renderer, settings.quality);
      this.track = this.world.track;
      const L = this.track.length;
      this.pits = [addPit(this.world.scene, this.track, L * 0.3, 'fuel'), addPit(this.world.scene, this.track, L * 0.65, 'repair')];
    }
    this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 2600);
    this.fx = new Effects(this.scene, this.world.theme);
    this.police = [];
    this.setup(traffic);
    startRaceAudio(car.cyl);
    this.buildHud();
    this.camYaw = this.v.yaw; this.updateCamera(1);
  }

  /* ---------- kurulum ---------- */
  buildPlayer(x, z, yaw) {
    const { car, mine } = this;
    if (this.player) disposeCar(this.player.model);
    const model = buildCar(car, mine.look, { night: this.world.night });
    applyDamage(model, mine.damage);
    this.scene.add(model.group);
    const spec = buildSpec(car, mine.up);
    this.baseSpec = { power: spec.power, grip: spec.grip };
    const v = new Vehicle(spec, this.world.grip);
    v.x = x; v.z = z; v.yaw = yaw;
    this.v = v;
    this.player = { model, v, spec, hint: -1 };
    if (this.world.night) {
      const sp = new THREE.SpotLight(0xdbe8ff, 500, 90, 0.55, 0.6, 1.7);
      sp.position.set(0, 0.9, 1.9); sp.target.position.set(0, -0.2, 18);
      model.group.add(sp, sp.target);
    }
    if (this.track) { const l = this.track.locate(x, z); this.player.hint = l.i; this.loc = l; }
    this.posePlayer();
  }

  setup(traffic) {
    const night = this.world.night;
    this.state = 'play';
    if (!this.isCity) {
      const p = this.track.pos(10, -3.5);
      this.buildPlayer(p.x, p.z, p.a.th);
      this.traffic = new TrackTraffic(this.scene, this.track, DENSITY[traffic], night);
      return;
    }
    if (this.mode === 'free') {
      this.buildPlayer(line(5) - 3, line(4) + 30, 0);
      this.traffic = new CityTraffic(this.scene, DENSITY[traffic], night, this.world.signal);
    } else if (this.mode === 'park') {
      this.setupParking();
    } else if (this.mode === 'delivery') {
      this.setupDelivery();
    } else if (this.mode === 'police') {
      const cfg = this.cfg = POLICE[this.diffKey];
      this.buildPlayer(line(5) - 3, line(5) + 30, 0);
      this.traffic = new CityTraffic(this.scene, 12, night, this.world.signal);
      for (let i = 0; i < cfg.count; i++) this.addPolice(i);
      this.evade = 0; this.arrest = 0; this.state = 'count';
    }
  }

  setupParking() {
    const lv = this.lv = PARK_LEVELS[this.level], lot = this.world.lots.find(l => l.i === 5 && l.j === 5);
    const rows = [{ z: 16.75, yaw: Math.PI }, { z: 42.75, yaw: 0 }, { z: 48.25, yaw: Math.PI }, { z: 61.75, yaw: 0 }];
    const colors = ['#d8dbe0', '#14161c', '#8d939c', '#1d4f91', '#9b1b22', '#2f6b45'], types = ['sedan', 'hatch', 'suv'];
    const extra = this.world.colliders.extra;
    this.parked = [];
    let seed = this.level * 31 + 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const park = (x, z, yaw) => {
      const m = lowCar(types[Math.floor(rnd() * 3)], colors[Math.floor(rnd() * 6)], this.world.night);
      m.group.position.set(x, 0.02, z); m.group.rotation.y = yaw; this.scene.add(m.group); this.parked.push(m.group);
      const hw = 0.86, hl = m.L / 2 - 0.1;
      extra.push({ x0: x - hw, x1: x + hw, z0: z - hl, z1: z + hl });
    };
    const slotX = i => lot.x + 11 + 3 + 1.6 + i * 3.2;
    const narrow = lv.narrow ? 0.28 : 0;
    let target;
    rows.forEach((row, r) => {
      for (let i = 0; i < 16; i++) {
        const isTarget = lv.row === r && lv.slot === i;
        if (isTarget) { target = { x: slotX(i), z: lot.z + row.z, yaw: lv.yaw }; continue; }
        const beside = lv.row === r && Math.abs(lv.slot - i) === 1;
        // paralel parkta yanaşma şeridi boş kalsın
        if (lv.row === 'p' && i < 3) continue;
        if (beside ? lv.fill < 0.5 : rnd() > lv.fill * 0.75) continue;
        park(slotX(i) + (beside ? Math.sign(lv.slot - i) * narrow : 0), lot.z + row.z, row.yaw);
      }
    });
    if (lv.row === 'p') {
      const x = lot.x + 12.6;
      for (let i = 0; i < 6; i++) { const z = lot.z + 17 + i * 6.4; if (i === lv.slot) target = { x, z, yaw: 0, any: false }; else park(x, z + (i === lv.slot - 1 ? -0.1 : i === lv.slot + 1 ? 0.1 : 0), 0); }
    }
    this.target = target;
    const start = lv.row === 'p' ? [lot.x + 15.6, lot.z + 12, 0] : [lot.x + 16, lot.z + [27, 30, 30, 55][lv.row], Math.PI / 2];
    this.buildPlayer(...start);
    // hedef kutusu
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#29d3ff', transparent: true, opacity: 0.35, depthWrite: false });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 5).rotateX(-Math.PI / 2), mat); pad.position.y = 0.06; g.add(pad);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' })); arrow.position.set(0, 0.1, 1.2); arrow.scale.y = 0.15; g.add(arrow);
    g.position.set(target.x, 0, target.z); g.rotation.y = target.yaw; this.scene.add(g);
    this.marker = { group: g, mat };
    this.hold = 0; this.strikes = 0; this.hitCool = 0;
    this.traffic = new CityTraffic(this.scene, 0, this.world.night);
  }

  setupDelivery() {
    const cfg = this.cfg = DELIVERY[this.diffKey];
    const rand = () => 1 + Math.floor(Math.random() * (N - 2));
    let a, b;
    do { a = [rand(), rand()]; b = [rand(), rand()]; } while (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 9);
    const dir = Math.sign(b[1] - a[1]) || 1;
    this.buildPlayer(line(a[0]) - dir * 3, line(a[1]) + dir * 18, dir > 0 ? 0 : Math.PI);
    this.dest = { x: line(b[0]), z: line(b[1]) };
    const length = (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) * CELL;
    this.limit = Math.round(length / cfg.avg + 8);
    this.traffic = new CityTraffic(this.scene, DENSITY[cfg.traffic], this.world.night, this.world.signal);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 60, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#37d67a', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    beacon.position.set(this.dest.x, 30, this.dest.z); this.scene.add(beacon); this.beacon = beacon;
    this.state = 'count';
  }

  addPolice(i) {
    const model = buildCar(CARS[2], { color: '#f4f6f8', stripe: true, stripeColor: '#1565d8', rim: 'five', rimColor: '#1b1c20' }, { night: true });
    const H = model.dims.H;
    const bar = new THREE.Group();
    const lamp = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c) });
    const red = lamp('#ff1020'), blue = lamp('#1040ff');
    const add = (m, x) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), m); b.position.x = x; bar.add(b); };
    add(red, 0.28); add(blue, -0.28); bar.position.set(0, H + 0.09, -0.3); model.body.add(bar);
    this.scene.add(model.group);
    const spots = [[5, 4], [4, 4], [6, 4], [5, 3], [4, 5], [6, 5], [5, 7]];
    const [a, b] = spots[i];
    const p = { model, red, blue, x: line(a) - 3, z: line(b) + (i === 0 ? 45 : 20), yaw: 0, v: 0, seen: true, node: null, stuck: 0, prev: null };
    this.police.push(p);
  }

  buildHud() {
    $('raceBoxes').hidden = true; $('info').hidden = false; $('navArrow').hidden = true; $('evadeBox').hidden = true;
    const names = { free: 'GEZİNTİ', park: 'PARK', delivery: 'ZAMANA KARŞI', police: 'POLİSTEN KAÇ' };
    $('infoTitle').textContent = names[this.mode];
    setAction(null);
  }
  msg(text, cls = 'show', ms = 0) {
    const el = $('msg'); el.textContent = text; el.className = text ? cls : '';
    clearTimeout(this.msgTimer);
    if (ms) this.msgTimer = setTimeout(() => { el.className = ''; }, ms);
  }

  posePlayer() {
    const v = this.v, m = this.player.model;
    let y = 0, pitch = 0;
    if (this.track) {
      const loc = this.track.locate(v.x, v.z, this.player.hint); this.player.hint = loc.i; this.loc = loc; y = loc.y;
      pitch = -Math.atan(loc.a.slope * (Math.sin(v.yaw) * loc.a.tx + Math.cos(v.yaw) * loc.a.tz));
    }
    v.y = y;
    m.group.position.set(v.x, y + 0.02, v.z);
    m.group.rotation.set(pitch, v.yaw, 0, 'YXZ');
    m.body.rotation.set(v.pitch, 0, v.roll);
    for (const w of m.wheels) { w.userData.spin.rotation.x = v.wheelRot; if (w.userData.front) w.rotation.y = v.steer; }
    m.tailMat.emissiveIntensity = v.braking ? 4.5 : 0.7;
  }

  /* ---------- hasar ve kaza ---------- */
  hit(impact, nx, nz) {
    if (this.hitCool > this.t || impact < 2) return;
    this.hitCool = this.t + 0.25;
    const v = this.v, m = this.player.model;
    sfx.bump(impact); this.shake = Math.max(this.shake, Math.min(0.6, impact * 0.035));
    this.fx.sparks(new THREE.Vector3(v.x + nx * m.dims.W * 0.55, v.y + 0.55, v.z + nz * m.dims.W * 0.55), 0, 0, Math.min(18, impact * 2), v.y);
    if (this.mode === 'park') {
      this.strikes++; this.mine.damage = Math.min(100, this.mine.damage + 2);
      this.msg(this.strikes >= 3 ? 'ÇOK ÇARPTIN!' : `ÇARPTIN! (${this.strikes}/3)`, 'show crash small', 1200);
      if (this.strikes >= 3) this.finish(false, '3 kez çarptın');
      return;
    }
    const add = damageFromHit(impact);
    if (!add) return;
    this.mine.damage = Math.min(100, this.mine.damage + add);
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    deformCar(m, new THREE.Vector3((nx * c - nz * s) * m.dims.W / 2, 0.65, (nx * s + nz * c) * m.dims.L / 2), 0.9, Math.min(0.22, 0.03 + impact * 0.01));
  }

  crash(impact, nx, nz) {
    if (this.state !== 'play') return;
    this.state = 'crashed'; this.stateT = 0;
    const v = this.v, m = this.player.model, w = v.worldVel(), vn = w.x * nx + w.z * nz;
    const vel = new THREE.Vector3(w.x - nx * Math.max(0, vn) * 1.3, 2.4 + Math.min(6, impact * 0.15), w.z - nz * Math.max(0, vn) * 1.3).multiply(new THREE.Vector3(0.8, 1, 0.8));
    const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)), left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const frontal = fwd.x * nx + fwd.z * nz, hitLeft = Math.sign(left.x * nx + left.z * nz) || 1;
    deformCar(m, new THREE.Vector3((left.x * nx + left.z * nz) * m.dims.W / 2, 0.65, frontal * m.dims.L / 2), 1.7, 0.55);
    m.body.rotation.set(0, 0, 0); m.shadow.visible = false; m.headMat.emissiveIntensity = 0.1;
    const open = this.track || { locate: (x, z) => ({ i: 0, y: 0, a: { x, z, nx: 1, nz: 0 } }) };
    this.wreck = new Wreck(m.group, m.dims, vel, open, this.player.hint, (p, k) => { this.fx.sparks(p, this.wreck.v.x, this.wreck.v.z, Math.min(30, k * 4), p.y); sfx.thud(k); });
    this.wreck.w.copy(fwd).multiplyScalar(hitLeft * (3 + Math.random() * 3)); this.wreck.w.addScaledVector(left, frontal * 2.2);
    const at = new THREE.Vector3(v.x + nx * 0.9, v.y + 0.7, v.z + nz * 0.9);
    this.fx.shatter(at, vel, m.color, v.y); this.fx.sparks(at, vel.x, vel.z, 50, v.y);
    this.mine.damage = 100;
    this.shake = 1; sfx.crash(); stopRaceAudio();
    this.msg('KAZA!', 'show crash');
    $('hud').classList.add('cinematic'); setAction(null);
  }
  // tamirden sonra olduğu yerde devam
  recover() {
    const v = this.v;
    let x = v.x, z = v.z, yaw = v.yaw;
    if (this.wreck) {
      const p = this.player.model.group.position;
      if (this.track) { const l = this.track.locate(p.x, p.z); const q = this.track.pos(l.s, -3.5); x = q.x; z = q.z; yaw = q.a.th; }
      else {
        const i = nearestLine(p.x), j = nearestLine(p.z);
        if (Math.abs(p.x - line(i)) < Math.abs(p.z - line(j))) { x = line(i) - 3; z = p.z; yaw = 0; } else { x = p.x; z = line(j) + 3; yaw = Math.PI / 2; }
      }
      this.wreck = null; this.state = 'play'; $('hud').classList.remove('cinematic'); this.msg('', '');
      startRaceAudio(this.car.cyl);
    }
    this.buildPlayer(x, z, yaw);
    this.camYaw = yaw;
  }

  finish(won, reason, extra = {}) {
    if (this.ended) return;
    this.ended = true; stopSiren(); setAction(null);
    this.onEnd({ mode: this.mode, won, reason, time: this.time, ...extra });
  }

  /* ---------- polis ---------- */
  updatePolice(dt) {
    const v = this.v, C = this.world.colliders, cfg = this.cfg;
    let seen = false, nearest = 999, closest = 0;
    for (const p of this.police) {
      const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz);
      nearest = Math.min(nearest, d);
      p.seen = d < 12 || (d < cfg.sight && C.ray(p.x, p.z, v.x, v.z) >= 1);
      if (p.seen) { seen = true; this.lastSeen = { x: v.x, z: v.z }; }
      if (d < 7.5) closest++;
    }
    for (const p of this.police) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      let goal;
      if (p.seen && d < 55 && C.ray(p.x, p.z, v.x, v.z) >= 1) { const w = v.worldVel(), lead = Math.min(1, d / 40); goal = { x: v.x + w.x * lead * 0.6, z: v.z + w.z * lead * 0.6 }; p.node = null; }
      else {
        const target = seen ? this.lastSeen : p.roam || this.lastSeen || { x: v.x, z: v.z };
        if (!seen && Math.hypot(target.x - p.x, target.z - p.z) < 14) p.roam = { x: line(Math.floor(Math.random() * N)), z: line(Math.floor(Math.random() * N)) };
        if (seen) p.roam = null;
        // sokak ızgarasında kavşaktan kavşağa ilerle
        if (!p.node || Math.hypot(p.node.x - p.x, p.node.z - p.z) < 9) {
          const i = nearestLine(p.x), j = nearestLine(p.z), ti = nearestLine(target.x), tj = nearestLine(target.z);
          if (Math.abs(p.x - line(i)) > 12) p.node = { x: line(i), z: line(j) };
          else if (Math.abs(p.z - line(j)) > 12) p.node = { x: line(i), z: line(j) };
          else {
            const goX = ti !== i && (tj === j || Math.abs(ti - i) >= Math.abs(tj - j));
            p.node = goX ? { x: line(i + Math.sign(ti - i)), z: line(j) } : tj !== j ? { x: line(i), z: line(j + Math.sign(tj - j)) } : { x: target.x, z: target.z };
          }
        }
        goal = p.node;
      }
      const want = Math.atan2(goal.x - p.x, goal.z - p.z), diff = wrap(want - p.yaw);
      const max = cfg.speed * (p.seen ? 1 : 0.6);
      let speed = Math.abs(diff) > 0.6 ? Math.max(9, max * 0.3) : max;
      if (p.node && goal === p.node && Math.hypot(goal.x - p.x, goal.z - p.z) < 25 && Math.abs(diff) < 0.6) speed = Math.min(speed, 20);
      // yaklaşınca çarpmak yerine hızını uydurup sıkıştırır
      if (d < 32) speed = Math.min(speed, v.speed + Math.max(1.5, (d - 4) * 0.42));
      if (this.state !== 'play') speed = 0;
      if (p.back > 0) { p.back -= dt; speed = -7; }
      p.v += clamp(speed - p.v, -30 * dt, (6 + cfg.speed * 0.16) * dt);
      p.yaw += clamp(diff, -2.6 * dt, 2.6 * dt) * (p.v < 0 ? -1 : 1) * Math.min(1, Math.abs(p.v) / 4 + 0.3);
      p.x += Math.sin(p.yaw) * p.v * dt; p.z += Math.cos(p.yaw) * p.v * dt;
      let bumped = false;
      for (const k of [1.3, -1.3]) C.push(p, Math.sin(p.yaw) * k, Math.cos(p.yaw) * k, 1.0, () => { bumped = true; });
      if (bumped) p.v *= 1 - Math.min(0.9, dt * 6);
      p.stuck = Math.abs(p.v) < 2 && this.state === 'play' && d > 9 ? p.stuck + dt : 0;
      if (p.stuck > 1.2) { p.back = 1; p.node = null; p.stuck = 0; }
      for (const o of this.police) if (o !== p) { const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz); if (od < 2.6 && od > 0.01) { p.x += ox / od * (2.6 - od) * 0.5; p.z += oz / od * (2.6 - od) * 0.5; } }
      const g = p.model.group; g.position.set(p.x, 0.02, p.z); g.rotation.y = p.yaw;
      for (const w of p.model.wheels) w.userData.spin.rotation.x += p.v * dt / 0.34;
      const flash = Math.floor(this.t * 7) % 2;
      p.red.color.setRGB(flash ? 5 : 0.25, 0, 0); p.blue.color.setRGB(0, 0, flash ? 0.25 : 6);
    }
    updateSiren(this.state === 'play' ? clamp(1.2 - nearest / 110, 0.08, 1) : 0);
    if (this.state !== 'play') return;

    const hidden = this.world.hides.some(h => Math.abs(v.x - h.x) < h.r && Math.abs(v.z - h.z) < h.r);
    this.evade = seen ? 0 : this.evade + dt * (hidden ? 2.2 : 1);
    this.arrest = closest && v.speed < 3.5 ? this.arrest + dt * Math.min(2, closest) : Math.max(0, this.arrest - dt * 2);
    $('evadeBox').hidden = false;
    $('evadeBox').className = this.arrest > 0.3 ? 'danger' : seen ? 'seen' : hidden ? 'hidden' : '';
    $('evadeText').textContent = this.arrest > 0.3 ? 'YAKALANIYORSUN, KAÇ!' : seen ? 'GÖRÜLÜYORSUN' : hidden ? 'SAKLANIYORSUN' : 'İZİNİ KAYBETTİRİYORSUN';
    $('evadeFill').style.width = (this.arrest > 0.3 ? this.arrest / 2.5 : Math.min(1, this.evade / cfg.hide)) * 100 + '%';
    if (this.arrest >= 2.5) { this.msg('YAKALANDIN!', 'show crash'); this.finish(false, 'Polis seni yakaladı'); }
    else if (this.evade >= cfg.hide) { this.msg('KAÇTIN!', 'show go'); this.finish(true, 'Polisin izini kaybettirdin', { prize: cfg.prize }); }
  }

  // diğer araçlarla temas
  collideCars(list, heavy) {
    const v = this.v, dims = this.player.model.dims;
    for (const o of list) {
      if (Math.abs(o.x - v.x) > 9 || Math.abs(o.z - v.z) > 9) continue;
      const oL = o.model.L || o.model.dims.L, oW = o.model.W || o.model.dims.W;
      const R = (dims.W + oW) * 0.5;
      let best = null;
      for (const a of [1, -1]) for (const b of [1, 0, -1]) {
        const ax = v.x + Math.sin(v.yaw) * dims.L * 0.27 * a, az = v.z + Math.cos(v.yaw) * dims.L * 0.27 * a;
        const bx = o.x + Math.sin(o.yaw) * (oL / 2 - 0.9) * b, bz = o.z + Math.cos(o.yaw) * (oL / 2 - 0.9) * b;
        const d = Math.hypot(ax - bx, az - bz);
        if (d < R && d > 0.01 && (!best || R - d > best.pen)) best = { pen: R - d, nx: (ax - bx) / d, nz: (az - bz) / d };
      }
      if (!best) continue;
      const { nx, nz, pen } = best;
      v.x += nx * pen * 0.7; v.z += nz * pen * 0.7;
      if (heavy) { o.x -= nx * pen * 0.3; o.z -= nz * pen * 0.3; } else { o.ox = (o.ox || 0) - nx * pen * 0.8; o.oz = (o.oz || 0) - nz * pen * 0.8; }
      const w = v.worldVel(), ox = Math.sin(o.yaw) * o.v, oz = Math.cos(o.yaw) * o.v;
      const rel = (w.x - ox) * nx + (w.z - oz) * nz;
      if (rel >= 0) continue;
      const impact = -rel;
      if (impact > (heavy ? 32 : 21)) { this.crash(impact, -nx, -nz); return; }
      const j = -rel * (heavy ? 0.55 : 0.75);
      v.setWorldVel(w.x + nx * j, w.z + nz * j);
      o.v *= 0.4;
      if (!heavy && impact > 4 && (this.hornT || 0) < this.t) { sfx.horn(); this.hornT = this.t + 2; }
      // polis hafif dokunuşta az hasar verir
      this.hit(heavy ? impact * 0.55 : impact, -nx, -nz);
    }
  }

  /* ---------- ana döngü ---------- */
  startCountdown() {}
  nextCamera() { this.camMode = (this.camMode + 1) % 5; if (this.mode !== 'park') this.settings.cam = this.camMode > 3 ? 0 : this.camMode; }

  update(realDt) {
    realDt = Math.min(realDt, 0.05);
    const slow = this.state === 'crashed' && this.stateT < 1.6 ? 0.35 : 1, dt = realDt * slow;
    this.t += realDt; this.stateT += realDt;
    const v = this.v, mine = this.mine, m = this.player.model;

    if (this.state === 'count') {
      const n = Math.floor(this.stateT);
      if (n !== this.count && n <= 2) { this.count = n; this.msg(String(3 - n), 'show count'); sfx.beep(false); }
      if (this.stateT >= 3) { this.state = 'play'; this.stateT = 0; this.msg(this.mode === 'police' ? 'KAÇ!' : 'BAŞLA!', 'show go', 1000); sfx.beep(true); }
    }
    if (this.state === 'play') this.time += dt;

    if (this.state === 'crashed') {
      this.wreck.update(dt);
      const p = m.group.position;
      // enkaz binaların içine girmesin
      if (this.isCity) { const o = { x: p.x, z: p.z }; this.world.colliders.push(o, 0, 0, 1.4, (nx, nz) => { const k = this.wreck.v.x * nx + this.wreck.v.z * nz; if (k < 0) { this.wreck.v.x -= nx * k * 1.4; this.wreck.v.z -= nz * k * 1.4; } }); this.wreck.p.x += o.x - p.x; this.wreck.p.z += o.z - p.z; }
      if (Math.random() < dt * 25) this.fx.darkSmoke(p.clone().add(new THREE.Vector3(0, 0.7, 0)), 1);
      if (this.stateT > 4.5) {
        if (this.live) this.finish(false, 'Araban hurdaya döndü');
        else if (!this.pitting) { this.msg('', ''); setAction('🔧 ÇEKİCİ ÇAĞIR VE TAMİR ET', () => this.onShop('repair')); }
      }
    } else {
      const dry = mine.fuel <= 0, broken = mine.damage >= 100;
      let inp = this.input;
      if (this.state === 'count' || this.ended || this.pitting) inp = { steer: 0, throttle: 0, brake: this.pitting || this.ended ? (v.u > 0.8 ? 1 : 0) : 0, nitro: false, handbrake: true };
      else if (dry || broken) inp = { ...inp, throttle: 0, nitro: false, brake: v.u > 0.8 ? inp.brake : 0 };
      if (this.pitting) { v.u *= 1 - Math.min(1, dt * 5); }
      this.player.spec.power = this.baseSpec.power * powerFactor(mine.damage);
      this.player.spec.grip = this.baseSpec.grip * gripFactor(mine.damage);
      const offroad = this.track && Math.abs(this.loc.d) > ROAD_HALF + 0.4;
      v.surface = this.world.grip * (offroad ? 0.78 : 1);
      const steps = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < steps; i++) {
        v.step(dt / steps, inp, this.settings.assist);
        if (i % 2 && i !== steps - 1) continue;
        let hit;
        if (this.track) { const loc = this.track.locate(v.x, v.z, this.player.hint); hit = wallCollide(v, loc, m.dims.W / 2, m.dims.L / 2, 20); }
        else hit = carCollide(this.world.colliders, v, m.dims.W / 2, m.dims.L / 2, this.mode === 'park' ? 99 : 19);
        if (hit?.crash && this.state === 'play') { this.posePlayer(); this.crash(hit.impact, hit.nx, hit.nz); break; }
        if (hit && hit.impact > 1.5) this.hit(hit.impact, hit.nx, hit.nz);
      }
      if (this.state !== 'crashed') {
        this.posePlayer();
        mine.fuel = Math.max(0, mine.fuel - burn(v, dt, RANGE));
      }
    }

    const me = { x: v.x, z: v.z, v: v.speed, model: { L: m.dims.L } };
    this.traffic?.update(dt, me);
    if (this.state === 'play' && !this.ended) { this.collideCars(this.traffic?.cars || [], false); this.collideCars(this.police, true); }
    if (this.mode === 'police') this.updatePolice(dt);
    if (this.mode === 'park') this.updatePark(dt);
    if (this.mode === 'delivery') this.updateDelivery(dt);
    if (this.state === 'play' && !this.ended) this.updateContext();

    /* efektler */
    if (this.state !== 'crashed') {
      m.group.updateMatrixWorld();
      if (v.slip > 0.22) {
        const rear = [2, 3].map(i => m.wheels[i].getWorldPosition(new THREE.Vector3()).setY(v.y));
        rear.forEach((p, i) => { if (this.lastRear) this.fx.skidSegment(this.lastRear[i], p); if (Math.random() < dt * 40 * v.slip) this.fx.tyreSmoke(p, v.slip); });
        this.lastRear = rear;
      } else this.lastRear = null;
      if (mine.damage > 55 && Math.random() < dt * (mine.damage - 45) * 0.12) this.fx.darkSmoke(m.group.localToWorld(new THREE.Vector3(0, 0.9, m.dims.L * 0.35)), 0.4);
      if (v.boost) { const dir = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)); for (const e of m.exhaust) this.fx.flame(m.group.localToWorld(e.clone()), dir); }
    }

    this.updateCamera(realDt);
    this.fx.update(dt, this.renderer.domElement.height, this.camera.fov);
    this.world.update(dt, this.camera.position, m.group.position, this.camera);
    this.updateHud();
    if (this.state !== 'crashed') updateRaceAudio({ rpm: v.rpm, throttle: v.throttle, slip: v.slip, speed: v.speed, boost: v.boost, rivalDist: 999, rivalRpm: 2500, turbo: this.player.spec.turbo });
  }

  // yerine göre ortadaki düğme ve uyarılar
  updateContext() {
    const v = this.v, mine = this.mine, el = isElectric(this.car);
    if (this.pitting) { setAction(null); return; }
    const inZone = (zones, kind) => this.track ? this.pits.some(p => p.kind === kind && inPit(p, this.loc)) : zones.some(z => Math.abs(v.x - z.x) < z.r && Math.abs(v.z - z.z) < z.r);
    const slow = v.speed < 2.5;
    let label = null, kind = null;
    if (inZone(this.world.stations, 'fuel') && mine.fuel < 0.97) { label = slow ? (el ? '⚡ ŞARJ ET' : '⛽ BENZİN AL') : 'Dur ve doldur'; kind = slow ? 'fuel' : null; }
    else if (inZone(this.world.repairs, 'repair') && mine.damage > 1) { label = slow ? '🔧 TAMİR ET' : 'Dur ve tamir ettir'; kind = slow ? 'repair' : null; }
    else if (mine.fuel <= 0 && v.speed < 1) {
      if (this.live) { this.finish(false, el ? 'Şarjın bitti, yolda kaldın' : 'Benzinin bitti, yolda kaldın'); return; }
      label = el ? '🔋 YOL YARDIMI ÇAĞIR' : '⛽ BİDONLA BENZİN GETİR'; kind = 'can';
    } else if (mine.damage >= 100 && v.speed < 1) {
      if (this.live) { this.finish(false, 'Araban hurdaya döndü'); return; }
      label = '🔧 ÇEKİCİ ÇAĞIR VE TAMİR ET'; kind = 'repair';
    }
    setAction(label, kind ? () => this.onShop(kind) : null);
    if (mine.fuel <= 0 && !this.dryShown) { this.dryShown = true; this.msg(el ? 'ŞARJ BİTTİ!' : 'BENZİN BİTTİ!', 'show crash small', 2500); }
    if (mine.fuel > 0) this.dryShown = false;
    if (mine.fuel < 0.2 && mine.fuel > 0 && !this.lowShown) { this.lowShown = true; this.onToast(el ? 'Şarj azaldı, istasyona git' : 'Benzin azaldı, benzinliğe git'); }
    if (mine.fuel > 0.2) this.lowShown = false;
  }

  updatePark(dt) {
    const v = this.v, t = this.target, lv = this.lv;
    if (this.state !== 'play' || this.ended) return;
    const d = Math.hypot(v.x - t.x, v.z - t.z), a = Math.abs(wrap(v.yaw - t.yaw));
    const inside = d < 0.8 && a < 0.21;
    this.marker.mat.color.set(inside ? '#37d67a' : '#29d3ff');
    this.marker.mat.opacity = 0.3 + Math.sin(this.t * 4) * 0.1;
    this.hold = inside && v.speed < 0.3 ? this.hold + dt : 0;
    $('navArrow').hidden = d < 6;
    $('navArrow').style.transform = `translateX(-50%) rotate(${-wrap(Math.atan2(t.x - v.x, t.z - v.z) - this.camYaw)}rad)`;
    $('infoValue').textContent = `${this.level + 1}. bölüm · ${lv.name} · ${lv.limit ? Math.max(0, lv.limit - this.time).toFixed(0) + ' sn' : this.time.toFixed(0) + ' sn'} · çarpma ${this.strikes}/3`;
    if (this.hold > 0.8) { this.msg('MÜKEMMEL!', 'show go'); sfx.win(); this.onPark(this.level); this.finish(true, `${lv.name} tamamlandı`, { stars: this.strikes === 0 ? 3 : this.strikes === 1 ? 2 : 1 }); }
    else if (lv.limit && this.time > lv.limit) this.finish(false, 'Süre doldu');
  }

  updateDelivery(dt) {
    const v = this.v, t = this.dest, d = Math.hypot(v.x - t.x, v.z - t.z);
    const left = Math.max(0, this.limit - this.time);
    $('infoValue').textContent = `${left.toFixed(1)} sn · ${Math.round(d)} m`;
    this.beacon.material.opacity = 0.22 + Math.sin(this.t * 4) * 0.08;
    // yön oku: bulunduğun sokaktan hedefe giden sıradaki köşe
    const i = nearestLine(v.x), j = nearestLine(v.z);
    const onX = Math.abs(v.z - line(j)) < 10, onZ = Math.abs(v.x - line(i)) < 10;
    const alongX = onX && (!onZ || Math.abs(Math.sin(v.yaw)) > 0.7);
    let goal = t;
    if (alongX && Math.abs(v.x - t.x) > 14 && Math.abs(line(j) - t.z) > 1) goal = { x: t.x, z: line(j) };
    else if (!alongX && onZ && Math.abs(v.z - t.z) > 14 && Math.abs(line(i) - t.x) > 1) goal = { x: line(i), z: t.z };
    else if (!alongX && onZ && Math.abs(line(i) - t.x) > 1) goal = { x: t.x, z: t.z };
    const bearing = Math.atan2(goal.x - v.x, goal.z - v.z);
    $('navArrow').hidden = false;
    $('navArrow').style.transform = `translateX(-50%) rotate(${-wrap(bearing - this.camYaw)}rad)`;
    if (this.state !== 'play' || this.ended) return;
    if (d < 9) { this.msg('VARDIN!', 'show go'); sfx.win(); this.finish(true, `${left.toFixed(1)} saniye kala teslim ettin`, { prize: this.cfg.prize }); }
    else if (left <= 0) { this.msg('SÜRE DOLDU', 'show crash'); sfx.lose(); this.finish(false, 'Zamanında yetişemedin'); }
  }

  updateCamera(dt) {
    const v = this.v, m = this.player.model, cam = this.camera, car = m.group.position;
    const look = new THREE.Vector3(), pos = new THREE.Vector3();
    let fov = 62;
    if (this.state === 'crashed') {
      this.orbit = this.orbit ?? Math.atan2(cam.position.x - car.x, cam.position.z - car.z);
      this.orbit += dt * 0.4;
      pos.set(car.x + Math.sin(this.orbit) * 8, v.y + 3, car.z + Math.cos(this.orbit) * 8);
      this.clip(car, pos);
      cam.position.lerp(pos, Math.min(1, dt * 3)); look.set(car.x, Math.max(car.y, v.y) + 0.5, car.z); fov = 55;
    } else {
      this.orbit = undefined;
      const w = v.worldVel();
      let heading = v.yaw;
      if (v.u > 6) heading = v.yaw + wrap(Math.atan2(w.x, w.z) - v.yaw) * 0.45;
      this.camYaw += wrap(heading - this.camYaw) * Math.min(1, dt * 6);
      fov = 60 + Math.min(20, v.speed * 0.22) + (v.boost ? 9 : 0);
      if (this.camMode === 4) {
        pos.set(car.x - Math.sin(this.camYaw) * 3, v.y + 17, car.z - Math.cos(this.camYaw) * 3); look.set(car.x, v.y, car.z); cam.position.copy(pos); fov = 52;
      } else if (this.camMode >= 2) {
        const off = this.camMode === 2 ? new THREE.Vector3(0, m.dims.H + 0.02, -0.15) : new THREE.Vector3(0, 0.62, m.dims.L / 2 + 0.05);
        m.group.updateMatrixWorld();
        cam.position.copy(m.group.localToWorld(off));
        look.copy(m.group.localToWorld(new THREE.Vector3(Math.sin(v.steer) * 3, off.y - 0.25, off.z + 14)));
        fov += 6;
      } else {
        const dist = (this.camMode ? 8.8 : 6.1) + Math.min(0.6, v.speed * 0.008), h = this.camMode ? 3.6 : 2.15;
        const sn = Math.sin(this.camYaw), cs = Math.cos(this.camYaw);
        pos.set(v.x - sn * dist, v.y + h, v.z - cs * dist);
        this.clip(car, pos);
        cam.position.copy(pos);
        look.set(v.x + sn * 4, v.y + (innerWidth / innerHeight > 1.7 ? 0.35 : 0.85), v.z + cs * 4);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake * 0.25;
    cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
    cam.lookAt(look);
    const aspect = innerWidth / innerHeight;
    if (aspect < 1.3) fov = Math.min(95, fov * (1 + (1.3 - aspect) * 0.45));
    cam.aspect = aspect; cam.fov += (fov - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix();
  }
  // kamera duvarın arkasına geçmesin
  clip(car, pos) {
    if (!this.isCity) return;
    const t = this.world.colliders.ray(car.x, car.z, pos.x, pos.z);
    if (t >= 1) return;
    const k = Math.max(0.25, t - 0.08);
    pos.x = car.x + (pos.x - car.x) * k; pos.z = car.z + (pos.z - car.z) * k;
  }

  updateHud() {
    drawGauge(this.v, this.car);
    drawCare(this.car, this.mine);
    $('nitroBox').style.visibility = this.player.spec.nitro ? 'visible' : 'hidden';
    $('nitroFill').style.height = (this.v.nitroFuel * 100) + '%';
    $('btnNitro').style.display = this.player.spec.nitro ? '' : 'none';
    if (this.mode === 'free') $('infoValue').textContent = this.isCity ? '⛽ benzinlik · 🔧 tamirci · P otopark: haritada' : 'Benzinlik ve tamirci yol kenarında';
    if (this.mode === 'police') $('infoValue').textContent = `${Math.floor(this.time)} sn · ${this.police.length} ekip peşinde`;
    this.drawMap();
  }

  drawMap() {
    const g = $('minimap').getContext('2d'), v = this.v;
    g.clearRect(0, 0, 170, 170);
    g.save(); g.beginPath(); g.roundRect(0, 0, 170, 170, 12); g.clip();
    g.fillStyle = 'rgba(8,10,16,.66)'; g.fillRect(0, 0, 170, 170);
    let XY;
    const dot = (x, z, color, s, label) => {
      const [px, py] = XY(x, z);
      g.beginPath(); g.arc(clamp(px, 8, 162), clamp(py, 8, 162), s, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
      if (label) { g.fillStyle = '#fff'; g.font = '800 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, clamp(px, 8, 162), clamp(py, 8, 162) + 0.5); }
    };
    if (this.isCity) {
      // oyuncunun çevresi; kuzey yukarı (dünya +z yukarı, +x solda)
      const k = 0.42;
      XY = (x, z) => [85 - (x - v.x) * k, 85 - (z - v.z) * k];
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 16 * k;
      g.beginPath();
      for (let i = 0; i < N; i++) { let [a, b] = XY(line(i), -HALF), [c, d] = XY(line(i), HALF); g.moveTo(a, b); g.lineTo(c, d); [a, b] = XY(-HALF, line(i)); [c, d] = XY(HALF, line(i)); g.moveTo(a, b); g.lineTo(c, d); }
      g.stroke();
      for (const h of this.world.hides) dot(h.x, h.z, '#1565d8', 6, 'P');
      for (const s of this.world.stations) dot(s.x, s.z, '#c4161c', 6, 'B');
      for (const s of this.world.repairs) dot(s.x, s.z, '#2f9e5a', 6, 'T');
      for (const c of this.traffic?.cars || []) dot(c.x, c.z, '#cfd3da', 2.2);
      if (this.dest) dot(this.dest.x, this.dest.z, '#37d67a', 7, '★');
      if (this.target) dot(this.target.x, this.target.z, '#29d3ff', 4);
      for (const p of this.police) dot(p.x, p.z, Math.floor(this.t * 6) % 2 ? '#ff2030' : '#3060ff', 4.5);
    } else {
      const p = this.track.p, xs = p.map(q => q.x), zs = p.map(q => q.z);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs), k = 146 / Math.max(maxX - minX, maxZ - minZ);
      XY = (x, z) => [85 - (x - (minX + maxX) / 2) * k, 85 - (z - (minZ + maxZ) / 2) * k];
      g.beginPath(); p.forEach((q, i) => { const [x, y] = XY(q.x, q.z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.stroke();
      for (const pit of this.pits) dot(pit.x, pit.z, pit.kind === 'fuel' ? '#c4161c' : '#2f9e5a', 6, pit.kind === 'fuel' ? 'B' : 'T');
      for (const c of this.traffic.cars) dot(c.x, c.z, '#cfd3da', 2.4);
    }
    // oyuncu oku
    const [px, py] = XY(v.x, v.z);
    g.translate(px, py); g.rotate(-v.yaw);
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(-5, 6); g.closePath(); g.fillStyle = '#29d3ff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
    g.restore();
  }

  dispose() {
    clearTimeout(this.msgTimer);
    stopRaceAudio(); stopSiren(); setAction(null);
    disposeCar(this.player.model);
    for (const p of this.police) disposeCar(p.model);
    this.traffic?.dispose();
    this.world.dispose();
    $('hud').classList.remove('cinematic');
    $('raceBoxes').hidden = false; $('info').hidden = true; $('navArrow').hidden = true; $('evadeBox').hidden = true;
    this.msg('', '');
  }
}
