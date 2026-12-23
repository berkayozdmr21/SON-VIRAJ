// Araç dinamiği (lastik kayması, ağırlık transferi, vites, aerodinamik) ve kaza için katı cisim fiziği.
import * as THREE from 'three';
import { WALL } from './track.js';

const G = 9.81;
const clamp = THREE.MathUtils.clamp;

export class Vehicle {
  constructor(spec, surface = 1) {
    this.spec = spec; this.surface = surface;
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0;
    this.u = 0; this.v = 0; this.r = 0; // ileri, sola hız ve sapma hızı
    this.steer = 0; this.gear = 1; this.rpm = 900; this.shift = 0;
    this.ax = 0; this.ay = 0; this.pitch = 0; this.roll = 0; this.pv = 0; this.rv = 0;
    this.slip = 0; this.nitroFuel = spec.nitro ? 1 : 0; this.boost = false; this.wheelRot = 0; this.throttle = 0; this.braking = false;
    this.cDrag = (spec.power * 0.9 / spec.vmax - 0.012 * spec.mass * G) / (spec.vmax * spec.vmax);
    this.gears = [0.2, 0.33, 0.48, 0.64, 0.82, 1.06].map(f => f * spec.vmax);
  }
  get speed() { return Math.hypot(this.u, this.v); }
  get mu() { return this.spec.grip * this.surface; }

  step(dt, inp, assist) {
    const s = this.spec, m = s.mass, L = 2.7, a = L * 0.47, b = L * 0.53, h = 0.42;
    const mu = this.mu, u = this.u, au = Math.abs(u), V = this.speed;
    const down = s.downforce * V * V;

    // direksiyon: hız arttıkça açı azalır, parmakla tam kontrol edilebilsin
    const grip = mu * (G + down / m);
    const maxSteer = clamp(Math.atan(L * grip / Math.max(V * V, 1)) + (assist ? 0.045 : 0.09), 0.03, 0.56);
    const target = clamp(inp.steer, -1, 1) * maxSteer;
    this.steer += clamp(target - this.steer, -dt * 2.4, dt * 2.4);
    const d = this.steer;

    // vites ve devir
    this.shift = Math.max(0, this.shift - dt);
    const g = this.gear;
    if (u > -0.5) {
      if (g < 6 && au > this.gears[g - 1] * 0.97 && this.shift === 0) { this.gear++; this.shift = 0.16; }
      else if (g > 1 && au < this.gears[g - 2] * 0.78) this.gear--;
    }
    const low = this.gear > 1 ? this.gears[this.gear - 2] * 0.55 : 0;
    let rpm = 1100 + 7000 * clamp((au - low) / (this.gears[this.gear - 1] - low), 0, 1.02);
    if (au < 6) rpm = Math.max(rpm, 1100 + inp.throttle * 4200 * (1 - au / 6));
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 14);

    // gaz, fren, geri vites, nitro
    let thr = inp.throttle, brk = inp.brake, rev = 0;
    if (brk > 0 && u < 0.8) { rev = brk; brk = 0; }
    if (thr > 0 && u < -0.8) { brk = thr; thr = 0; }
    this.throttle = thr; this.braking = brk > 0;
    this.boost = !!(inp.nitro && this.nitroFuel > 0.01 && s.nitro && u > 3);
    if (this.boost) this.nitroFuel = Math.max(0, this.nitroFuel - dt / (1.6 + s.nitro * 1.1));
    else if (s.nitro) this.nitroFuel = Math.min(1, this.nitroFuel + dt / 28);

    // ağırlık transferi
    const Fzf = clamp(m * G * b / L - m * this.ax * h / L + down * 0.47, m * G * 0.15, 1e9);
    const Fzr = clamp(m * G * a / L + m * this.ax * h / L + down * 0.53, m * G * 0.15, 1e9);
    const fShare = s.drive === 'FWD' ? 1 : s.drive === 'AWD' ? 0.4 : 0;
    const driveLimit = mu * 1.12 * (fShare * Fzf + (1 - fShare) * Fzr) * (s.drive === 'AWD' ? 1.12 : 1);
    let power = s.power * 0.9 * (this.shift > 0 ? 0.55 : 1);
    if (this.boost) power *= 1.3 + s.nitro * 0.08;
    let drive = thr * Math.min(driveLimit, power / Math.max(au, 7));
    if (this.boost) drive += m * (1.2 + 0.5 * s.nitro) * clamp(1 - au / (s.vmax * 1.18), 0, 1);
    if (rev && u > -11) drive = -rev * m * 4;
    const dirU = au < 0.3 ? 0 : Math.sign(u);
    const brakeF = brk * s.brake * this.surface * (m * G + down) * dirU;
    const hb = inp.handbrake ? 1 : 0;
    const resist = this.cDrag * u * au + 0.012 * m * G * dirU;
    const Fx = drive - brakeF - resist - hb * mu * Fzr * 0.45 * dirU;

    // lastik yanal kuvvetleri
    const uu = Math.max(au, 4);
    const af = Math.atan2(this.v + a * this.r, uu) - d * (u < -0.5 ? -1 : 1);
    const ar = Math.atan2(this.v - b * this.r, uu);
    const tire = x => Math.sin(1.38 * Math.atan(11 * x));
    const usedR = Math.min(0.95, Math.abs((s.drive === 'RWD' ? drive : drive * 0.6) - brakeF * 0.4) / (mu * Fzr));
    const usedF = Math.min(0.95, Math.abs((fShare * drive) - brakeF * 0.6) / (mu * Fzf));
    const capF = Math.sqrt(1 - usedF * usedF * (assist ? 0.3 : 0.7));
    const capR = Math.sqrt(1 - usedR * usedR * (assist ? 0.3 : 0.7)) * (hb ? 0.38 : 1);
    const Fyf = -mu * Fzf * capF * tire(af), Fyr = -mu * 1.06 * Fzr * capR * tire(ar);

    const du = Fx / m - Fyf * Math.sin(d) / m + this.v * this.r;
    const dv = (Fyf * Math.cos(d) + Fyr) / m - u * this.r;
    const dr = (a * Fyf * Math.cos(d) - b * Fyr) / (m * a * b * 1.05);
    this.ax += (Fx / m - this.ax) * Math.min(1, dt * 8);
    this.ay += ((Fyf + Fyr) / m - this.ay) * Math.min(1, dt * 8);
    this.u += du * dt; this.v += dv * dt; this.r += dr * dt;

    // sürüş yardımı: savrulmayı toparlar
    if (assist && !hb && u > 6) {
      const want = clamp(u * Math.tan(d) / L, -grip / u, grip / u);
      this.r += (want - this.r) * Math.min(1, dt * 3.2);
      this.v *= 1 - Math.min(1, dt * 1.6);
    }
    // çok düşük hızda tekerlek geometrisine göre dön
    if (au < 5) {
      const k = 1 - au / 5;
      this.r += (this.u * Math.tan(d) / L - this.r) * Math.min(1, k * dt * 14);
      this.v *= 1 - Math.min(1, k * dt * 10);
    }
    if (au < 0.4 && !inp.throttle && !inp.brake) { this.u *= 1 - dt * 6; this.r *= 1 - dt * 6; }

    this.slip = clamp((Math.max(Math.abs(ar), Math.abs(af)) - 0.11) * 5, 0, 1) * clamp(V / 12, 0, 1);
    if (brk > 0.5 && V > 25) this.slip = Math.max(this.slip, 0.25);
    if (hb && V > 8) this.slip = Math.max(this.slip, 0.7);
    if (thr > 0.9 && au < 9 && s.drive !== 'AWD' && s.power / m > 180) this.slip = Math.max(this.slip, 0.6);

    this.yaw += this.r * dt;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    this.x += (this.u * sn + this.v * cs) * dt;
    this.z += (this.u * cs - this.v * sn) * dt;
    this.wheelRot += (this.u / 0.34) * dt;

    // süspansiyon yaylanması
    this.pv += ((-this.ax * 0.0042 - this.pitch) * 90 - this.pv * 11) * dt; this.pitch += this.pv * dt;
    this.rv += ((this.ay * 0.0055 - this.roll) * 80 - this.rv * 10) * dt; this.roll += this.rv * dt;
  }

  worldVel() {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    return { x: this.u * sn + this.v * cs, z: this.u * cs - this.v * sn };
  }
  setWorldVel(x, z) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    this.u = x * sn + z * cs; this.v = x * cs - z * sn;
  }
}

/* Bariyer teması: küçük darbede sürtünür ve seker, sert darbede "crash" döner */
export function wallCollide(car, loc, halfW, halfL, crashSpeed) {
  const a = loc.a, sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
  const ext = Math.abs(sn * a.nx + cs * a.nz) * halfL + Math.abs(cs * a.nx - sn * a.nz) * halfW;
  const limit = WALL - 0.12 - ext;
  if (Math.abs(loc.d) <= limit) return null;
  const side = Math.sign(loc.d), over = Math.abs(loc.d) - limit;
  const nx = a.nx * side, nz = a.nz * side;
  car.x -= nx * over; car.z -= nz * over;
  const w = car.worldVel(), vn = w.x * nx + w.z * nz;
  if (vn <= 0) return { impact: 0, nx, nz, side };
  if (vn > crashSpeed) return { impact: vn, nx, nz, side, crash: true };
  const tx = w.x - vn * nx, tz = w.z - vn * nz, keep = 1 - Math.min(0.3, vn * 0.012) - 0.004;
  car.setWorldVel(tx * keep - nx * vn * 0.22, tz * keep - nz * vn * 0.22);
  // aracı duvar boyunca hizala
  const want = Math.atan2(a.tx, a.tz);
  let diff = want - car.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  if (Math.abs(diff) > Math.PI / 2) diff = Math.atan2(Math.sin(diff + Math.PI), Math.cos(diff + Math.PI));
  car.yaw += diff * Math.min(0.5, 0.04 + vn * 0.012);
  car.r *= 0.6;
  return { impact: vn, nx, nz, side };
}

/* Takla atan araç: 8 köşeli kutu, yer ve bariyerle darbe çözümü */
export class Wreck {
  constructor(group, dims, vel, track, hint, onHit) {
    this.group = group; this.track = track; this.hint = hint; this.onHit = onHit;
    this.q = group.quaternion.clone();
    this.half = new THREE.Vector3(dims.W / 2, dims.H / 2, dims.L / 2);
    this.center = new THREE.Vector3(0, dims.H / 2, 0);
    this.p = group.position.clone().add(this.center.clone().applyQuaternion(this.q));
    this.v = vel.clone(); this.w = new THREE.Vector3();
    this.corners = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1])
      this.corners.push(new THREE.Vector3(x * this.half.x * 0.93, y > 0 ? this.half.y * 0.85 : -this.half.y * 0.8, z * this.half.z * (y > 0 ? 0.55 : 0.95)));
    const { x, y, z } = this.half;
    this.inv = new THREE.Vector3(3 / (y * y + z * z), 3 / (x * x + z * z), 3 / (x * x + y * y)).multiplyScalar(0.85);
    this.t = 0;
  }
  invI(vec) { const qi = this.q.clone().invert(); return vec.applyQuaternion(qi).multiply(this.inv).applyQuaternion(this.q); }
  impulse(r, n, restitution, friction) {
    const vp = this.w.clone().cross(r).add(this.v), vn = vp.dot(n);
    if (vn >= 0) return 0;
    const ang = this.invI(r.clone().cross(n)).cross(r).dot(n);
    const j = -(1 + restitution) * vn / (1 + ang);
    const J = n.clone().multiplyScalar(j);
    const vt = vp.sub(n.clone().multiplyScalar(vn)), sp = vt.length();
    if (sp > 0.01) {
      const t = vt.divideScalar(sp), at = this.invI(r.clone().cross(t)).cross(r).dot(t);
      J.addScaledVector(t, -Math.min(friction * j, sp / (1 + at)));
    }
    this.v.add(J);
    this.w.add(this.invI(r.clone().cross(J)));
    return -vn;
  }
  update(dt) {
    const steps = 6, h = dt / steps, UP = new THREE.Vector3(0, 1, 0);
    this.t += dt;
    const loc = this.track.locate(this.p.x, this.p.z, this.hint); this.hint = loc.i;
    for (let s = 0; s < steps; s++) {
      this.v.y -= G * h;
      this.v.multiplyScalar(1 - 0.08 * h); this.w.multiplyScalar(1 - 0.35 * h);
      this.p.addScaledVector(this.v, h);
      const wl = this.w.length();
      if (wl > 1e-5) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * h)).normalize();
      let pen = 0;
      const a = loc.a;
      for (const c of this.corners) {
        const r = c.clone().applyQuaternion(this.q), wx = this.p.x + r.x, wy = this.p.y + r.y, wz = this.p.z + r.z;
        if (wy < loc.y) {
          pen = Math.max(pen, loc.y - wy);
          const hit = this.impulse(r, UP, 0.24, 0.55);
          if (hit > 2.5) this.onHit?.(new THREE.Vector3(wx, loc.y + 0.05, wz), hit, c);
        }
        const d = (wx - a.x) * a.nx + (wz - a.z) * a.nz;
        if (Math.abs(d) > WALL && wy < loc.y + 2.2) {
          const sd = Math.sign(d), n = new THREE.Vector3(-a.nx * sd, 0, -a.nz * sd);
          this.p.addScaledVector(n, (Math.abs(d) - WALL) * 0.3);
          const hit = this.impulse(r, n, 0.3, 0.3);
          if (hit > 3) this.onHit?.(new THREE.Vector3(wx, wy, wz), hit, c);
        }
      }
      this.p.y += pen * 0.5;
      if (pen > 0.001 && this.v.lengthSq() < 6) { this.v.multiplyScalar(1 - 2 * h); this.w.multiplyScalar(1 - 2 * h); }
    }
    this.group.quaternion.copy(this.q);
    this.group.position.copy(this.p).sub(this.center.clone().applyQuaternion(this.q));
  }
}
