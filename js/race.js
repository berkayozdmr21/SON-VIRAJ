// Yarış yönetimi: başlangıç, botlar, çarpışmalar, turlar, kaza, kameralar ve gösterge paneli.
import * as THREE from 'three';
import { CARS, COLORS, buildSpec } from './data.js';
import { buildWorld } from './world.js';
import { buildCar, deformCar, disposeCar } from './cars.js';
import { Vehicle, Wreck, wallCollide } from './physics.js';
import { Effects } from './effects.js';
import { ROAD_HALF } from './track.js';
import { startRaceAudio, updateRaceAudio, stopRaceAudio, sfx } from './audio.js';
import { care, applyDamage, powerFactor, gripFactor, damageFromHit, burn, isElectric } from './care.js';
import { drawGauge, drawCare, setAction } from './hud.js';
import { addPit, inPit } from './pits.js';

const clamp = THREE.MathUtils.clamp, G = 9.81;
const $ = id => document.getElementById(id);
const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
export const timeText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor(t * 100 % 100)).padStart(2, '0')}`;
const NAMES = ['Kaan', 'Elif', 'Mert', 'Zeynep', 'Deniz', 'Arda', 'Selin', 'Baran', 'Ece', 'Tolga', 'Derya', 'Onur'];

export class Race {
  constructor({ renderer, map, diff, car, up, look, mine, settings, onEnd, onShop }) {
    Object.assign(this, { renderer, map, diff, car, mine, settings, onEnd, onShop });
    care(mine); this.pitting = false;
    this.world = buildWorld(map, renderer, settings.quality);
    const { scene, track } = this.world;
    this.scene = scene; this.track = track; this.laps = map.laps;
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 2600);
    this.fx = new Effects(scene, this.world.theme);
    this.input = { steer: 0, throttle: 0, brake: 0, nitro: false, handbrake: false };
    this.state = 'intro'; this.t = 0; this.stateT = 0; this.raceTime = 0; this.shake = 0; this.camMode = settings.cam || 0;
    this.lapStart = 0; this.bestLap = 0; this.topSpeed = 0;

    const grid = i => ({ s: track.length - 9 - Math.floor(i / 2) * 9 - (i % 2) * 3, d: i % 2 ? -3.2 : 3.2 });
    const PLAYER_SLOT = 3;

    /* oyuncu */
    const spec = buildSpec(car, up);
    this.baseSpec = { power: spec.power, grip: spec.grip };
    spec.power *= powerFactor(mine.damage); spec.grip *= gripFactor(mine.damage);
    const model = buildCar(car, look, { night: this.world.night });
    applyDamage(model, mine.damage);
    // yarış ortasında benzin almak için pit
    this.pit = addPit(scene, track, track.length * 0.5, 'fuel');
    this.range = track.length * this.laps * 1.35;
    scene.add(model.group);
    const v = new Vehicle(spec, this.world.grip);
    const g = grid(PLAYER_SLOT), p = track.pos(g.s, g.d);
    v.x = p.x; v.z = p.z; v.y = p.y; v.yaw = p.a.th;
    this.player = { model, v, spec, lap: -1, lastS: g.s, hint: p.a.i, prog: g.s - track.length, finish: 0, name: 'SEN' };
    if (this.world.night) {
      const sp = new THREE.SpotLight(0xdbe8ff, 500, 90, 0.5, 0.6, 1.7);
      sp.position.set(0, 0.9, 1.9); sp.target.position.set(0, -0.2, 18);
      model.group.add(sp, sp.target);
    }

    /* botlar: seçilen arabanın standart hâline göre, zorlukla güçlenir */
    const base = buildSpec(car, {});
    const names = [...NAMES].sort(() => Math.random() - 0.5);
    const colors = COLORS.filter(c => c !== model.color).sort(() => Math.random() - 0.5);
    this.bots = [];
    for (let i = 0, slot = 0; i < 5; i++, slot++) {
      if (slot === PLAYER_SLOT) slot++;
      const bc = CARS[clamp(car.index + [-1, 1, 0, 2, -2][i], 0, CARS.length - 1)];
      const m = buildCar(bc, { color: colors[i], rim: bc.rim }, { night: this.world.night });
      scene.add(m.group);
      const skill = 1 + (Math.random() - 0.5) * 0.05 + (i - 2) * 0.012; // her bot biraz farklı
      const bs = {
        power: base.power * diff.power * skill, mass: base.mass, grip: base.grip * diff.grip * skill,
        brake: base.brake * diff.brake, vmax: base.vmax * Math.cbrt(diff.power) * skill, drive: base.drive, downforce: base.downforce,
      };
      const gp = grid(slot);
      const bot = {
        model: m, spec: bs, s: gp.s, d: gp.d, dv: 0, push: 0, v: 0, lap: -1, lastS: gp.s, prog: gp.s - track.length, finish: 0, name: names[i],
        lane: (i - 2) * 1.15, gridD: gp.d, delay: 0.15 + Math.random() * (diff.key === 'kolay' ? 0.7 : 0.25), wreck: null, roll: 0,
        profile: track.speedProfile(bs.grip * this.world.grip, bs.brake * this.world.grip * 0.92, bs.vmax, bs.downforce, bs.mass),
        cDrag: (bs.power * 0.9 / bs.vmax - 0.012 * bs.mass * G) / (bs.vmax * bs.vmax),
      };
      this.bots.push(bot);
      this.poseBot(bot, 0);
    }
    this.posePlayer(0);
    this.camYaw = v.yaw;
    this.camPos = new THREE.Vector3();
    this.buildMinimap();
    startRaceAudio(car.cyl);
    this.msg('', '');
  }

  msg(text, cls = 'show', ms = 0) {
    const el = $('msg');
    el.textContent = text; el.className = text ? cls : '';
    clearTimeout(this.msgTimer);
    if (ms) this.msgTimer = setTimeout(() => { el.className = ''; }, ms);
  }

  buildMinimap() {
    const p = this.track.p, xs = p.map(q => q.x), zs = p.map(q => q.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const s = 150 / Math.max(maxX - minX, maxZ - minZ);
    this.mapXY = (x, z) => [85 - (x - (minX + maxX) / 2) * s, 85 - (z - (minZ + maxZ) / 2) * s];
    const c = this.mapBg = document.createElement('canvas'); c.width = c.height = 170;
    const g = c.getContext('2d');
    g.beginPath(); p.forEach((q, i) => { const [x, y] = this.mapXY(q.x, q.z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 9; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.stroke();
    const [sx, sy] = this.mapXY(p[0].x, p[0].z); g.fillStyle = '#ff2d55'; g.fillRect(sx - 5, sy - 2, 10, 4);
  }

  /* ---------- konumlandırma ---------- */
  posePlayer(dt) {
    const P = this.player, v = P.v, m = P.model;
    const loc = this.track.locate(v.x, v.z, P.hint);
    P.hint = loc.i; P.loc = loc; v.y = loc.y;
    const slope = loc.a.slope * (Math.sin(v.yaw) * loc.a.tx + Math.cos(v.yaw) * loc.a.tz);
    m.group.position.set(v.x, loc.y + 0.02, v.z);
    m.group.rotation.set(-Math.atan(slope), v.yaw, 0, 'YXZ');
    m.body.rotation.set(v.pitch, 0, v.roll);
    for (const w of m.wheels) {
      w.userData.spin.rotation.x = v.wheelRot;
      if (w.userData.front) w.rotation.y = v.steer;
    }
    m.tailMat.emissiveIntensity = v.braking ? 4.5 : 0.7;
  }
  poseBot(b, dt) {
    const a = this.track.at(b.s), m = b.model;
    const yawOff = Math.atan2(b.dv, Math.max(b.v, 6));
    m.group.position.set(a.x + a.nx * b.d, a.y + 0.02, a.z + a.nz * b.d);
    const prevYaw = m.group.rotation.y;
    m.group.rotation.set(-Math.atan(a.slope), a.th + yawOff, 0, 'YXZ');
    b.roll += (clamp(b.v * b.v * a.k * 0.0016, -0.06, 0.06) - b.roll) * Math.min(1, dt * 6);
    m.body.rotation.z = b.roll;
    b.wheelRot = (b.wheelRot || 0) + b.v * dt / 0.34;
    for (const w of m.wheels) { w.userData.spin.rotation.x = b.wheelRot; if (w.userData.front) w.rotation.y = clamp(Math.atan(2.7 * a.k) + yawOff, -0.5, 0.5); }
  }

  lapUpdate(o, s) {
    const L = this.track.length;
    if (o.lastS > L * 0.75 && s < L * 0.25) o.lap++;
    else if (o.lastS < L * 0.25 && s > L * 0.75) o.lap--;
    o.lastS = s; o.prog = o.lap * L + s;
  }

  /* ---------- botlar ---------- */
  updateBot(b, dt) {
    const t = this.track, P = this.player;
    if (b.wreck) {
      b.wreck.update(dt);
      if (Math.random() < dt * 14) this.fx.darkSmoke(b.model.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0.8);
      return;
    }
    const running = this.state !== 'intro' && this.state !== 'countdown' && this.raceTime > b.delay;
    const a = t.at(b.s);
    let target = b.profile[t.wrap(Math.round((b.s + b.v * 0.12) / t.ds))];
    const gap = P.prog - b.prog;
    if (this.state === 'racing') target *= 1 + clamp(gap / 300, -1, 1) * this.diff.rubber;
    if (b.finish) target = Math.min(target, 25);
    const bs = b.spec, surf = this.world.grip;
    let acc = Math.min(bs.grip * surf * G * (bs.drive === 'AWD' ? 1.05 : bs.drive === 'RWD' ? 0.72 : 0.62), bs.power * 0.9 / (bs.mass * Math.max(b.v, 8))) - (b.cDrag * b.v * b.v) / bs.mass;
    if (this.state === 'racing') acc *= 1 + clamp(gap / 300, -1, 1) * this.diff.rubber;

    // yarış çizgisi ve sollama
    const ahead = t.at(b.s + 14 + b.v * 0.5);
    let want = clamp(ahead.k * 260, -4.2, 4.2) + b.lane;
    const others = [...this.bots.filter(o => o !== b && !o.wreck).map(o => ({ s: o.s, d: o.d, v: o.v })), { s: P.loc.s, d: P.loc.d, v: P.v.u }];
    for (const o of others) {
      let ds = o.s - b.s; ds -= Math.round(ds / t.length) * t.length;
      if (ds > -5 && ds < 8 + Math.max(0, b.v - o.v) * 1.3 && Math.abs(o.d - b.d) < 2.7) {
        want = o.d + (o.d > 0 ? -3.4 : 3.4);
        if (ds > 3 && ds < 9 && Math.abs(o.d - b.d) < 2 && b.v > o.v) target = Math.min(target, o.v + ds - 3);
      }
    }
    // kalkışta herkes kendi şeridini korur
    want = THREE.MathUtils.lerp(b.gridD, clamp(want, -5.6, 5.6), THREE.MathUtils.smoothstep(this.raceTime, 2, 9));

    if (running) b.v = b.v > target ? Math.max(target, b.v - bs.brake * G * surf * dt) : Math.min(target, b.v + acc * dt);
    b.model.tailMat.emissiveIntensity = b.v > target + 0.5 ? 4.5 : 0.7;
    const rate = Math.min(5.5, b.v * 0.16);
    const lat = running ? clamp((want - b.d) * 1.6, -rate, rate) : 0;
    b.dv += (lat - b.dv) * Math.min(1, dt * 4);
    b.d += (b.dv + b.push) * dt; b.push *= Math.max(0, 1 - dt * 3);
    if (Math.abs(b.d) > 8.3) { b.d = Math.sign(b.d) * 8.3; b.push = 0; }
    b.s = t.wrapS(b.s + b.v * dt / clamp(1 - a.k * b.d, 0.75, 1.3));
    this.lapUpdate(b, b.s);
    if (!b.finish && b.lap >= this.laps) b.finish = this.raceTime;
    this.poseBot(b, dt);
  }

  /* ---------- araç araca temas ---------- */
  collideCars() {
    const P = this.player, v = P.v;
    const circles = (x, z, yaw, L) => [1, -1].map(k => ({ x: x + Math.sin(yaw) * L * 0.27 * k, z: z + Math.cos(yaw) * L * 0.27 * k }));
    for (const b of this.bots) {
      if (b.wreck) {
        // enkazın üstüne sürmek
        const q = b.model.group.position, dx = v.x - q.x, dz = v.z - q.z, d = Math.hypot(dx, dz);
        if (d < 2.3 && d > 0.01) {
          const w = v.worldVel(), vn = (w.x * dx + w.z * dz) / d;
          if (-vn > this.diff.crash) return this.crash(-vn, -dx / d, -dz / d);
          v.x = q.x + dx / d * 2.3; v.z = q.z + dz / d * 2.3;
          if (vn < 0) v.setWorldVel(w.x - dx / d * vn * 1.2, w.z - dz / d * vn * 1.2);
        }
        continue;
      }
      const bp = b.model.group.position, a = this.track.at(b.s);
      if (Math.abs(bp.x - v.x) > 7 || Math.abs(bp.z - v.z) > 7) continue;
      const R = (P.model.dims.W + b.model.dims.W) * 0.5;
      let hit = null;
      for (const c1 of circles(v.x, v.z, v.yaw, P.model.dims.L)) for (const c2 of circles(bp.x, bp.z, b.model.group.rotation.y, b.model.dims.L)) {
        const dx = c1.x - c2.x, dz = c1.z - c2.z, d = Math.hypot(dx, dz);
        if (d < R && d > 0.01 && (!hit || R - d > hit.pen)) hit = { pen: R - d, nx: dx / d, nz: dz / d, lever: (c1.x - v.x) * (dz / d) - (c1.z - v.z) * (dx / d), px: (c1.x + c2.x) / 2, pz: (c1.z + c2.z) / 2 };
      }
      if (!hit) continue;
      const { nx, nz, pen } = hit;
      v.x += nx * pen * 0.6; v.z += nz * pen * 0.6;
      const nt = nx * a.tx + nz * a.tz, nl = nx * a.nx + nz * a.nz;
      b.d -= nl * pen * 0.4; b.s = this.track.wrapS(b.s - nt * pen * 0.4);
      const w = v.worldVel(), bvx = a.tx * b.v + a.nx * b.dv, bvz = a.tz * b.v + a.nz * b.dv;
      const rel = (w.x - bvx) * nx + (w.z - bvz) * nz;
      if (rel >= 0) continue;
      if (-rel > this.diff.crash * 0.9 && this.state === 'racing') {
        this.wreckBot(b, -rel, nx, nz);
        return this.crash(-rel, -nx, -nz);
      }
      const j = -1.25 * rel / 2;
      v.setWorldVel(w.x + nx * j, w.z + nz * j);
      v.r += clamp(hit.lever * j * 0.035, -0.5, 0.5);
      b.v = Math.max(0, b.v - nt * j); b.push -= nl * j * 1.1;
      if (-rel > 2) {
        this.damage(-rel);
        sfx.bump(-rel); this.shake = Math.max(this.shake, Math.min(0.5, -rel * 0.04));
        this.fx.sparks(new THREE.Vector3(hit.px, v.y + 0.5, hit.pz), bvx, bvz, Math.min(30, -rel * 3), v.y);
      }
    }
    for (let i = 0; i < this.bots.length; i++) for (let j = i + 1; j < this.bots.length; j++) {
      const a = this.bots[i], b = this.bots[j];
      if (a.wreck || b.wreck) continue;
      let ds = a.s - b.s; ds -= Math.round(ds / this.track.length) * this.track.length;
      const dd = a.d - b.d;
      if (Math.abs(ds) < 4.4 && Math.abs(dd) < 2.05) {
        if (Math.abs(ds) / 4.4 > Math.abs(dd) / 2.05) { const back = ds > 0 ? b : a, front = ds > 0 ? a : b; back.v = Math.min(back.v, Math.max(0, front.v - 0.4)); }
        else { const s = Math.sign(dd) || 1, o = (2.05 - Math.abs(dd)) / 2; a.d += s * o; b.d -= s * o; }
      }
    }
  }

  damage(impact) { this.mine.damage = Math.min(100, this.mine.damage + damageFromHit(impact)); this.player.spec.power = this.baseSpec.power * powerFactor(this.mine.damage); }

  // benzin, pit düğmesi, yolda kalma
  updateCare(dt) {
    const v = this.player.v, mine = this.mine, el = isElectric(this.car), here = inPit(this.pit, this.player.loc);
    if (this.pitting) { setAction(null); return; }
    if (here && mine.fuel < 0.97) {
      const slow = v.speed < 3;
      setAction(slow ? (el ? '⚡ ŞARJ ET' : '⛽ BENZİN AL') : 'Pit: dur ve doldur', slow ? () => this.onShop('fuel') : null);
    } else setAction(null);
    if (mine.fuel < 0.25 && mine.fuel > 0 && !this.lowShown) { this.lowShown = true; this.msg(el ? 'ŞARJ AZALDI: PİTE GİR' : 'BENZİN AZALDI: PİTE GİR', 'show crash small', 2500); }
    if (mine.fuel > 0.3) this.lowShown = false;
    if (mine.fuel <= 0 && !this.dryShown) { this.dryShown = true; this.msg(el ? 'ŞARJ BİTTİ!' : 'BENZİN BİTTİ!', 'show crash', 2500); }
    this.stopped = mine.fuel <= 0 && v.speed < 1.5 && !here ? (this.stopped || 0) + dt : 0;
    if (this.stopped > 2.5 && !this.ended) this.finishRace(false, true);
  }

  wreckBot(b, impact, nx, nz) {
    const a = this.track.at(b.s);
    const vel = new THREE.Vector3(a.tx * b.v - nx * impact * 0.4, 2 + impact * 0.1, a.tz * b.v - nz * impact * 0.4);
    b.wreck = new Wreck(b.model.group, b.model.dims, vel, this.track, a.i, (p, k) => { this.fx.sparks(p, b.wreck.v.x, b.wreck.v.z, 8, p.y); sfx.thud(k * 0.5); });
    b.wreck.w.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 6);
    deformCar(b.model, new THREE.Vector3(0, 0.7, b.model.dims.L / 2), 1.6, 0.4);
    b.model.body.rotation.set(0, 0, 0);
  }

  /* ---------- büyük kaza ---------- */
  crash(impact, nx, nz) {
    if (this.state !== 'racing') return;
    this.state = 'crashed'; this.stateT = 0;
    this.mine.damage = 100; setAction(null);
    const P = this.player, v = P.v, m = P.model, w = v.worldVel();
    const vn = w.x * nx + w.z * nz;
    const vel = new THREE.Vector3(w.x - nx * Math.max(0, vn) * 1.3, 2.6 + Math.min(7, impact * 0.16), w.z - nz * Math.max(0, vn) * 1.3).multiply(new THREE.Vector3(0.85, 1, 0.85));
    const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)), left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const hitLeft = Math.sign(left.x * nx + left.z * nz) || 1, frontal = fwd.x * nx + fwd.z * nz;

    // hasar: darbe tarafını göçert, camları matlaştır
    const local = new THREE.Vector3((left.x * nx + left.z * nz) * m.dims.W / 2, 0.65, frontal * m.dims.L / 2);
    deformCar(m, local, 1.7, 0.55);
    deformCar(m, new THREE.Vector3((Math.random() - 0.5) * 1.4, m.dims.H, (Math.random() - 0.3) * 1.5), 1.1, 0.25);
    m.body.rotation.set(0, 0, 0);
    m.shadow.visible = false;
    m.headMat.emissiveIntensity = 0.1;

    P.wreck = new Wreck(m.group, m.dims, vel, this.track, P.hint, (p, k, c) => {
      this.fx.sparks(p, P.wreck.v.x, P.wreck.v.z, Math.min(40, k * 5), p.y);
      this.fx.tyreSmoke(p, 1);
      sfx.thud(k);
      this.shake = Math.max(this.shake, Math.min(0.6, k * 0.06));
    });
    P.wreck.w.copy(fwd).multiplyScalar(hitLeft * (3.5 + Math.random() * 3 + impact * 0.06));
    P.wreck.w.addScaledVector(left, frontal * 2.4);
    P.wreck.w.y += (Math.random() - 0.5) * 6;

    // kopan tekerlekler ve parçalar
    m.group.updateMatrixWorld(true);
    const lose = [...m.wheels].sort(() => Math.random() - 0.5).slice(0, impact > 28 ? 2 : 1);
    for (const wh of lose) {
      const pos = wh.getWorldPosition(new THREE.Vector3());
      wh.removeFromParent();
      this.fx.addDebris(wh, pos, new THREE.Vector3(vel.x * 1.05 + (Math.random() - 0.5) * 9, 4 + Math.random() * 5, vel.z * 1.05 + (Math.random() - 0.5) * 9), v.y, 0.3);
      this.fx.debris[this.fx.debris.length - 1].wheel = true;
    }
    const at = new THREE.Vector3(v.x + nx * 0.9, v.y + 0.7, v.z + nz * 0.9);
    this.fx.shatter(at, vel, m.color, v.y);
    this.fx.sparks(at, vel.x, vel.z, 60, v.y);
    if (impact > 27) this.fx.explosion(at, v.y);
    this.burning = impact > 24;
    this.shake = 1;
    sfx.crash(); stopRaceAudio();
    this.msg('KAZA!', 'show crash');
    $('hud').classList.add('cinematic');
  }

  /* ---------- ana döngü ---------- */
  update(realDt) {
    realDt = Math.min(realDt, 0.05);
    const slow = this.state === 'crashed' && this.stateT < 1.8 ? 0.32 : 1;
    const dt = realDt * slow;
    this.t += realDt; this.stateT += realDt;
    const P = this.player, v = P.v;

    if (this.state === 'intro' && this.stateT > 3.6) this.startCountdown();
    if (this.state === 'countdown') {
      const n = Math.floor(this.stateT);
      if (n !== this.count && n <= 2) { this.count = n; this.msg(String(3 - n), 'show count'); sfx.beep(false); this.world.startLights.forEach((l, i) => { if (i <= n * 2) l.color.setRGB(4, 0.05, 0.05); }); }
      if (this.stateT >= 3) { this.state = 'racing'; this.stateT = 0; this.msg('BAŞLA!', 'show go', 900); sfx.beep(true); this.world.startLights.forEach(l => l.color.setRGB(0.1, 4, 0.3)); }
    }
    if (this.state === 'racing' || this.state === 'finished' || this.state === 'crashed') this.raceTime += dt;

    /* oyuncu fiziği */
    if (this.state !== 'crashed') {
      let inp = this.input;
      if (this.state === 'intro' || this.state === 'countdown') {
        v.throttle = inp.throttle;
        v.rpm += (1100 + inp.throttle * 5200 + Math.sin(this.t * 40) * 120 * inp.throttle - v.rpm) * Math.min(1, dt * 8);
      } else {
        if (this.mine.fuel <= 0) inp = { ...inp, throttle: 0, nitro: false, brake: v.u > 0.8 ? inp.brake : 0 };
        if (this.pitting) { inp = { steer: 0, throttle: 0, brake: v.u > 0.8 ? 1 : 0, nitro: false, handbrake: true }; v.u *= 1 - Math.min(1, dt * 5); }
        if (this.state === 'finished') {
          const a = this.track.at(P.loc.s + 14);
          const err = wrapAng(Math.atan2(a.x - v.x, a.z - v.z) - v.yaw);
          inp = { steer: clamp(err * 2.5, -1, 1), throttle: v.u < 18 ? 0.4 : 0, brake: v.u > 24 ? 0.5 : 0, nitro: false, handbrake: false };
        }
        const offroad = Math.abs(P.loc.d) > ROAD_HALF + 0.4;
        v.surface = this.world.grip * (offroad ? 0.78 : 1);
        const steps = Math.ceil(dt / (1 / 240));
        for (let i = 0; i < steps; i++) {
          v.step(dt / steps, inp, this.settings.assist);
          if (i % 2 === 0 || i === steps - 1) {
            const loc = this.track.locate(v.x, v.z, P.hint);
            const hit = wallCollide(v, loc, P.model.dims.W / 2, P.model.dims.L / 2, this.diff.crash);
            if (hit?.crash && this.state === 'racing') { this.posePlayer(dt); this.crash(hit.impact, hit.nx, hit.nz); break; }
            if (hit && hit.impact > 0.6) {
              const at = new THREE.Vector3(v.x + hit.nx * P.model.dims.W * 0.55, loc.y + 0.55, v.z + hit.nz * P.model.dims.W * 0.55);
              const w = v.worldVel();
              this.fx.sparks(at, w.x, w.z, Math.min(16, 3 + hit.impact), loc.y);
              if (hit.impact > 3 && (this.lastBump || 0) < this.t - 0.25) { this.lastBump = this.t; this.damage(hit.impact); sfx.bump(hit.impact); this.shake = Math.max(this.shake, Math.min(0.6, hit.impact * 0.035)); }
              else if ((this.lastScrape || 0) < this.t - 0.1) { this.lastScrape = this.t; sfx.scrape(); }
            }
          }
        }
        if (offroad && v.speed > 8 && Math.random() < dt * 30) this.fx.tyreSmoke(new THREE.Vector3(v.x, v.y, v.z), 0.8);
      }
      if (this.state !== 'crashed') {
        this.posePlayer(dt);
        this.lapUpdate(P, P.loc.s);
        if (this.state === 'racing') this.mine.fuel = Math.max(0, this.mine.fuel - burn(v, dt, this.range));
      }
    } else {
      P.wreck.update(dt);
      const p = P.model.group.position.clone(); p.y += 0.7;
      if (Math.random() < dt * 30) this.fx.darkSmoke(p, 1);
      if (this.burning && this.stateT > 0.5) this.fx.fire(p);
      if (this.stateT > 5.2 && !this.ended) this.finishRace(true);
    }

    for (const b of this.bots) this.updateBot(b, dt);
    if (this.state === 'racing' && !this.pitting) this.collideCars();
    if (this.state === 'racing') this.updateCare(dt);
    else setAction(null);

    /* tur ve bitiş */
    if (this.state === 'racing') {
      const done = P.lap;
      if (done > (this.doneLaps || 0)) {
        this.doneLaps = done;
        const lapT = this.raceTime - this.lapStart; this.lapStart = this.raceTime;
        if (!this.bestLap || lapT < this.bestLap) this.bestLap = lapT;
        if (done === this.laps - 1) this.msg('SON TUR!', 'show go', 1600);
        else if (done < this.laps) this.msg(`TUR ${done + 1} • ${timeText(lapT)}`, 'show small', 1600);
      }
      if (done >= this.laps) {
        P.finish = this.raceTime; this.state = 'finished'; this.stateT = 0;
        const place = this.place();
        this.msg(place === 1 ? 'KAZANDIN!' : `${place}. OLDUN`, 'show go');
        place <= 3 ? sfx.win() : sfx.lose();
        $('hud').classList.add('cinematic');
      }
      const w = v.worldVel(), a = P.loc.a;
      const wrong = w.x * a.tx + w.z * a.tz < -6;
      if (wrong && !this.wrong) this.msg('TERS YÖN!', 'show crash');
      if (!wrong && this.wrong) this.msg('', '');
      this.wrong = wrong;
    }
    if (this.state === 'finished' && this.stateT > 4 && !this.ended) this.finishRace(false);

    /* lastik izi, duman, nitro alevi */
    if (this.state !== 'crashed') {
      const m = P.model;
      m.group.updateMatrixWorld();
      const rear = [2, 3].map(i => m.wheels[i].getWorldPosition(new THREE.Vector3()).setY(v.y));
      if (v.slip > 0.22 && this.state !== 'intro') {
        rear.forEach((p, i) => {
          if (this.lastRear) this.fx.skidSegment(this.lastRear[i], p);
          if (Math.random() < dt * 40 * v.slip) this.fx.tyreSmoke(p, v.slip);
        });
        this.lastRear = rear;
      } else this.lastRear = null;
      if (v.boost) {
        const dir = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
        for (const e of m.exhaust) { const p = m.group.localToWorld(e.clone()); this.fx.flame(p, dir); this.fx.flame(p, dir); }
      }
    }

    this.updateCamera(realDt);
    this.fx.update(dt, this.renderer.domElement.height, this.camera.fov);
    this.world.update(dt, this.camera.position, P.model.group.position);
    this.updateHud();

    let near = 999, rrpm = 3000;
    for (const b of this.bots) { const d = b.model.group.position.distanceTo(P.model.group.position); if (d < near) { near = d; rrpm = 2500 + (b.v % 17) / 17 * 4500; } }
    if (this.state !== 'crashed') updateRaceAudio({ rpm: v.rpm, throttle: this.state === 'finished' ? 0.3 : v.throttle, slip: v.slip, speed: v.speed, boost: v.boost, rivalDist: near, rivalRpm: rrpm, turbo: P.spec.turbo });
  }

  startCountdown() {
    if (this.state !== 'intro') return;
    this.state = 'countdown'; this.stateT = 0; this.count = -1; this.camPos.set(0, 0, 0);
  }

  place() {
    const P = this.player;
    if (P.finish) return 1 + this.bots.filter(b => b.finish && b.finish < P.finish).length;
    return 1 + this.bots.filter(b => !b.wreck && (b.finish || b.prog > P.prog)).length;
  }

  finishRace(crashed, stranded = false) {
    this.ended = true; setAction(null);
    const P = this.player, L = this.track.length * this.laps;
    const rows = [P, ...this.bots].map(o => ({
      name: o.name, car: o === P ? this.car.name : '', me: o === P, out: o === P ? crashed || stranded : !!o.wreck, dry: o === P && stranded,
      time: o.finish || (o.wreck || (o === P && (crashed || stranded)) ? 0 : this.raceTime + Math.max(0, L - o.prog) / Math.max(30, this.track.length / Math.max(30, this.raceTime / Math.max(1, this.laps)))),
    }));
    rows.sort((a, b) => (a.out - b.out) || a.time - b.time);
    this.onEnd({ crashed, stranded, place: rows.findIndex(r => r.me) + 1, rows, time: P.finish, bestLap: this.bestLap, topSpeed: Math.round(this.topSpeed * 3.6) });
  }

  updateCamera(dt) {
    const P = this.player, v = P.v, cam = this.camera, car = P.model.group.position;
    const look = new THREE.Vector3(), pos = new THREE.Vector3();
    let fov = 62;
    const y = this.track.locate(car.x, car.z, P.hint).y;
    if (this.state === 'intro') {
      const k = this.stateT / 3.6, a = v.yaw + 2.4 - k * 2.6, r = 8 - k * 1.8;
      pos.set(car.x + Math.sin(a) * r, y + 3.4 - k * 1.3, car.z + Math.cos(a) * r); look.set(car.x, y + 0.7, car.z); fov = 50;
      cam.position.copy(pos);
    } else if (this.state === 'crashed' || this.state === 'finished') {
      if (this.orbit === undefined) this.orbit = Math.atan2(cam.position.x - car.x, cam.position.z - car.z);
      this.orbit += dt * 0.45;
      const r = this.state === 'crashed' ? 9 : 7;
      // bariyerin dışına taşma
      let px = car.x + Math.sin(this.orbit) * r, pz = car.z + Math.cos(this.orbit) * r;
      const loc = this.track.locate(px, pz, P.hint);
      if (Math.abs(loc.d) > 8.6) { const q = this.track.pos(loc.s, Math.sign(loc.d) * 8.6); px = q.x; pz = q.z; }
      pos.set(px, y + (this.state === 'crashed' ? 2.8 : 1.7), pz); look.set(car.x, Math.max(car.y, y) + 0.5, car.z); fov = 55;
      cam.position.lerp(pos, Math.min(1, dt * 3));
    } else {
      const w = v.worldVel();
      let heading = v.yaw;
      if (v.u > 6) heading = v.yaw + wrapAng(Math.atan2(w.x, w.z) - v.yaw) * 0.45;
      this.camYaw += wrapAng(heading - this.camYaw) * Math.min(1, dt * 6);
      const sp = v.speed;
      fov = 60 + Math.min(20, sp * 0.22) + (v.boost ? 9 : 0);
      if (this.camMode >= 2) {
        const off = this.camMode === 2 ? new THREE.Vector3(0, P.model.dims.H + 0.02, -0.15) : new THREE.Vector3(0, 0.62, P.model.dims.L / 2 + 0.05);
        P.model.group.updateMatrixWorld();
        cam.position.copy(P.model.group.localToWorld(off));
        look.copy(P.model.group.localToWorld(new THREE.Vector3(Math.sin(v.steer) * 3, off.y - 0.25, off.z + 14)));
        fov += 6;
      } else {
        const dist = (this.camMode ? 8.8 : 6.1) - (v.boost ? -0.5 : 0) + Math.min(0.6, sp * 0.008), h = this.camMode ? 3.3 : 2.05;
        const sn = Math.sin(this.camYaw), cs = Math.cos(this.camYaw);
        pos.set(v.x - sn * dist, v.y + h, v.z - cs * dist);
        if (this.state === 'countdown' && this.stateT < 1) cam.position.lerp(pos, Math.min(1, dt * 5)); else cam.position.copy(pos);
        // geniş ve alçak ekranda araba kadranın üstünde kalsın
        look.set(v.x + sn * 4, v.y + (innerWidth / innerHeight > 1.7 ? 0.35 : 0.85), v.z + cs * 4);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const rumble = this.state === 'racing' ? clamp((v.speed - 40) / 60, 0, 1) * 0.025 + (v.boost ? 0.025 : 0) + (Math.abs(P.loc.d) > ROAD_HALF - 0.6 && v.speed > 5 ? 0.02 : 0) : 0;
    const s = this.shake * 0.25 + rumble;
    cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
    cam.lookAt(look);
    // kameranın içine giren rakibi o karede gizle
    for (const b of this.bots) {
      const q = b.model.group.position;
      b.model.group.visible = Math.hypot(q.x - cam.position.x, q.z - cam.position.z) > 3.4 || Math.abs(q.y - cam.position.y) > 3.5;
    }
    // dikey ekranda yatay görüşü koru
    const aspect = innerWidth / innerHeight;
    if (aspect < 1.3) fov = Math.min(95, fov * (1 + (1.3 - aspect) * 0.45));
    cam.aspect = aspect; cam.fov += (fov - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix();
  }

  nextCamera() { this.camMode = (this.camMode + 1) % 4; this.settings.cam = this.camMode; }

  updateHud() {
    const P = this.player, v = P.v;
    if (this.state === 'racing') this.topSpeed = Math.max(this.topSpeed, v.speed);
    $('hudPos').textContent = this.place();
    $('hudLap').textContent = clamp(P.lap + 1, 1, this.laps) + '/' + this.laps;
    $('hudTime').textContent = timeText(this.state === 'racing' ? this.raceTime : P.finish || this.raceTime);
    $('nitroBox').style.visibility = P.spec.nitro ? 'visible' : 'hidden';
    $('nitroFill').style.height = (v.nitroFuel * 100) + '%';
    $('btnNitro').style.display = P.spec.nitro ? '' : 'none';
    drawGauge(v, this.car);
    drawCare(this.car, this.mine);
    // harita
    const g = $('minimap').getContext('2d');
    g.clearRect(0, 0, 170, 170); g.drawImage(this.mapBg, 0, 0);
    const dot = (x, z, color, s) => { const [px, py] = this.mapXY(x, z); g.beginPath(); g.arc(px, py, s, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke(); };
    dot(this.pit.x, this.pit.z, '#c4161c', 5);
    for (const b of this.bots) dot(b.model.group.position.x, b.model.group.position.z, '#ffb020', 3.6);
    dot(P.model.group.position.x, P.model.group.position.z, '#29d3ff', 5);
  }

  dispose() {
    clearTimeout(this.msgTimer);
    stopRaceAudio(); setAction(null);
    disposeCar(this.player.model);
    for (const b of this.bots) disposeCar(b.model);
    this.world.dispose();
    $('hud').classList.remove('cinematic');
    this.msg('', '');
  }
}
