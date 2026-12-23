// Atölye ve benzinlik: tamirci yürür, oyuncu işi elle yapar (dokun, sürükle, basılı tut, boya).
import * as THREE from 'three';
import { buildCar, buildWheel, disposeCar, paintMaterial } from './cars.js';
import { Mechanic } from './mechanic.js';
import { applyDamage, damagePoints, tankLiters, fullTankPrice, charge, isElectric } from './care.js';
import { sfx } from './audio.js';
import { fmt } from './data.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, roughness = 0.6, metalness = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const CANCEL = Symbol('iptal');

export class Workshop {
  // kind: 'garage' (atölye) veya 'station' (benzinlik)
  constructor({ env, car, mine, save, kind = 'garage', hood = false, damaged = true }) {
    Object.assign(this, { car, mine, save, kind });
    this.scene = new THREE.Scene();
    this.scene.environment = env;
    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 80);
    this.camPos = V(5, 2.6, 5); this.camLook = V(0, 0.6, 0);
    this.camera.position.copy(this.camPos);
    this.look = V(0, 0.6, 0);
    this.tweens = []; this.waits = new Set(); this.live = []; this.pointer = null; this.cancelled = false; this.time = 0;
    this.buildRoom();
    this.model = buildCar(car, mine.look, { hood });
    this.scene.add(this.model.group);
    // onarım için sağlam hâlin köşe noktaları saklanır
    this.original = this.model.meshes.map(m => m.geometry.attributes.position.array.slice());
    if (damaged) applyDamage(this.model, mine.damage);
    this.man = new Mechanic();
    this.man.root.position.set(2.6, 0, 1.2); this.man.root.rotation.y = this.man.yawGoal = -Math.PI / 2;
    this.scene.add(this.man.root);
    this.bindUi();
  }

  buildRoom() {
    const s = this.scene, station = this.kind === 'station';
    s.background = new THREE.Color(station ? '#1a2234' : '#12141a');
    s.fog = new THREE.Fog(s.background, 16, 34);
    const add = (geo, mat, x, y, z, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; s.add(m); return m; };
    add(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), std(station ? '#2b2d33' : '#3a3d44', 0.55, 0.2), 0, 0, 0);
    for (const x of [-2.2, 2.2]) add(new THREE.PlaneGeometry(0.12, 7).rotateX(-Math.PI / 2), std('#d9a521', 0.7, 0), x, 0.004, 0);
    const key = new THREE.SpotLight('#fff4e0', 110, 30, 0.85, 0.7, 1.7); key.position.set(3.5, 6.5, 3.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; s.add(key);
    const fill = new THREE.SpotLight('#9cc0ff', 55, 30, 1, 0.8, 1.7); fill.position.set(-5, 4, -3); s.add(fill);
    s.add(new THREE.HemisphereLight('#c8d4f0', '#1a1712', 1.0));
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#eaf2ff').multiplyScalar(1.7) });
    if (station) {
      // tente, direkler ve tabela
      add(new THREE.BoxGeometry(11, 0.35, 8), std('#e9ecef', 0.5, 0.2), 0, 4.2, -0.5);
      add(new THREE.BoxGeometry(11.1, 0.16, 8.1), std('#c4161c', 0.4, 0.3), 0, 4.45, -0.5);
      for (const x of [-4.8, 4.8]) add(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 14), std('#aab0b8', 0.35, 0.8), x, 2.1, -3.6, true);
      for (const x of [-3, 0, 3]) add(new THREE.BoxGeometry(1.4, 0.05, 0.5), lamp, x, 4.0, -0.5);
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const g = c.getContext('2d'); g.fillStyle = '#c4161c'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = "italic 900 78px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(isElectric(this.car) ? 'VİRAJ ŞARJ' : 'VİRAJ BENZİN', 256, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      add(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: t }), -1.5, 2.9, -4.4);
    } else {
      add(new THREE.BoxGeometry(20, 6, 0.3), std('#262a33', 0.9, 0.05), 0, 3, -5.2);
      add(new THREE.BoxGeometry(0.3, 6, 16), std('#22252d', 0.9, 0.05), -6.4, 3, 0);
      for (const x of [-3.4, 0, 3.4]) add(new THREE.BoxGeometry(2.2, 0.07, 0.2), lamp, x, 4.6, -4.9);
      // takım dolapları, lastik yığını, alet panosu
      for (const [x, c] of [[-3.4, '#b3141c'], [-2.0, '#b3141c'], [3.6, '#1d4f91']]) {
        add(new THREE.BoxGeometry(1.25, 1.05, 0.6), std(c, 0.35, 0.6), x, 0.55, -4.6, true);
        for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(1.05, 0.03, 0.02), std('#d8dde3', 0.3, 0.9), x, 0.3 + i * 0.22, -4.28);
      }
      for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.34, 0.13, 10, 24).rotateX(Math.PI / 2), std('#141518', 0.85, 0), -5.3, 0.14 + i * 0.25, -3.6, true);
      add(new THREE.BoxGeometry(3.4, 1.5, 0.08), std('#4a3a28', 0.9, 0), 0.6, 2.2, -5.0);
      for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.07, 0.4 + (i % 3) * 0.16, 0.05), std('#c9ced6', 0.3, 0.9), -0.8 + i * 0.34, 2.2, -4.94).rotation.z = (i % 2 ? 1 : -1) * 0.12;
    }
  }

  /* ---------- döngü ---------- */
  update(dt) {
    this.time += dt;
    for (const t of [...this.tweens]) {
      t.t = Math.min(t.d, t.t + dt);
      t.fn(t.t / t.d);
      if (t.t >= t.d) { this.tweens.splice(this.tweens.indexOf(t), 1); t.done(); }
    }
    for (const f of this.live) f(dt);
    this.man.update(dt);
    const aspect = innerWidth / innerHeight, far = aspect < 1 ? 1 + (1 - aspect) * 0.9 : 1;
    const pos = this.camPos.clone().sub(this.camLook).multiplyScalar(far).add(this.camLook);
    const k = Math.min(1, dt * 3.5);
    this.camera.position.lerp(pos, k); this.look.lerp(this.camLook, k);
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); this.camera.lookAt(this.look);
  }
  shot(pos, look) { this.camPos.copy(pos); this.camLook.copy(look); }
  screen(p) { const q = p.clone().project(this.camera); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight }; }

  /* ---------- beklemeler ---------- */
  wait(setup) {
    if (this.cancelled) return Promise.reject(CANCEL);
    return new Promise((resolve, reject) => {
      let clean = null;
      const entry = { reject: () => { clean?.(); reject(CANCEL); } };
      this.waits.add(entry);
      clean = setup(value => { this.waits.delete(entry); clean?.(); resolve(value); });
    });
  }
  cancel() {
    this.cancelled = true;
    for (const w of [...this.waits]) w.reject();
    this.waits.clear(); this.tweens.length = 0;
  }
  tween(d, fn) { return this.wait(done => { const t = { d, t: 0, fn, done }; this.tweens.push(t); return () => { const i = this.tweens.indexOf(t); if (i >= 0) this.tweens.splice(i, 1); }; }); }
  sleep(d) { return this.tween(d, () => {}); }
  walk(points, yaw) { return this.wait(done => { this.man.walk(points, yaw).then(done); }); }

  /* ---------- arayüz ---------- */
  bindUi() {
    const root = $('shop');
    this.handlers = {
      pointerdown: e => { if (e.target.closest('button')) return; this.pointer?.down?.(e); },
      pointermove: e => this.pointer?.move?.(e),
      pointerup: e => this.pointer?.up?.(e),
      pointercancel: e => this.pointer?.up?.(e),
    };
    for (const [k, f] of Object.entries(this.handlers)) root.addEventListener(k, f);
    this.hint(''); this.meter(null);
    for (const id of ['shopTarget', 'shopHold', 'shopPick', 'shopGhost', 'shopDrop']) $(id).hidden = true;
  }
  hint(text, title) { $('shopHint').textContent = text; if (title !== undefined) $('shopTitle').textContent = title; }
  meter(v, label = '') {
    $('shopMeter').hidden = v === null;
    if (v === null) return;
    $('shopMeterFill').style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; $('shopMeterText').textContent = label;
  }
  place(el, p) { const s = this.screen(p); el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; }

  // dokun: aynı noktaya üst üste
  tap(point, times, text, onTap) {
    this.hint(text);
    return this.wait(done => {
      const el = $('shopTarget'); el.hidden = false;
      let n = 0;
      const get = typeof point === 'function' ? point : () => point;
      const follow = () => this.place(el, get());
      const paint = () => { el.textContent = times > 1 ? `${n}/${times}` : 'DOKUN'; el.style.setProperty('--p', n / times); };
      this.live.push(follow); follow(); paint();
      el.onpointerdown = e => {
        e.preventDefault(); n++; paint(); onTap?.(n);
        el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
        if (n >= times) done();
      };
      return () => { el.hidden = true; el.onpointerdown = null; this.live.splice(this.live.indexOf(follow), 1); };
    });
  }
  // sürükle bırak: nesneyi parmakla hedefe götür
  drag(object, goal, text, onMove) {
    this.hint(text);
    return this.wait(done => {
      const drop = $('shopDrop'), ghost = $('shopGhost'); drop.hidden = false; ghost.hidden = false;
      const home = object.position.clone();
      let held = false, offset = { x: 0, y: 0 };
      const follow = () => { this.place(drop, goal); this.place(ghost, object.getWorldPosition(V(0, 0, 0))); ghost.classList.toggle('held', held); };
      this.live.push(follow); follow();
      const plane = new THREE.Plane(), ray = new THREE.Raycaster();
      this.pointer = {
        down: e => {
          const s = this.screen(object.getWorldPosition(V(0, 0, 0)));
          if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 110) return;
          held = true; offset = { x: s.x - e.clientX, y: s.y - e.clientY };
          plane.setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(V(0, 0, 0)), goal);
          sfx.click();
        },
        move: e => {
          if (!held) return;
          const x = e.clientX + offset.x, y = e.clientY + offset.y;
          ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
          const hit = ray.ray.intersectPlane(plane, V(0, 0, 0));
          if (hit) { object.position.copy(hit); onMove?.(); }
          const g = this.screen(goal);
          drop.classList.toggle('near', Math.hypot(x - g.x, y - g.y) < 75);
        },
        up: () => {
          if (!held) return;
          held = false;
          const s = this.screen(object.position), g = this.screen(goal);
          if (Math.hypot(s.x - g.x, s.y - g.y) < 75) { object.position.copy(goal); onMove?.(); sfx.clunk(); done(); }
          else { const from = object.position.clone(); this.tween(0.25, k => { object.position.lerpVectors(from, home, k); onMove?.(); }).catch(() => {}); }
        },
      };
      return () => { drop.hidden = ghost.hidden = true; drop.classList.remove('near'); this.pointer = null; this.live.splice(this.live.indexOf(follow), 1); };
    });
  }
  // basılı tut: tick(dt) true dönünce veya "Tamam" denince biter
  hold(label, text, tick, early = false) {
    this.hint(text);
    return this.wait(done => {
      const el = $('shopHold'), ok = $('shopOk'); el.hidden = false; el.textContent = label; ok.hidden = !early;
      let held = false;
      const f = dt => { if (held && tick(dt)) done(); };
      this.live.push(f);
      el.onpointerdown = e => { e.preventDefault(); held = true; el.setPointerCapture(e.pointerId); el.classList.add('press'); };
      el.onpointerup = el.onpointercancel = () => { held = false; el.classList.remove('press'); };
      ok.onclick = () => done();
      return () => { el.hidden = ok.hidden = true; el.onpointerdown = el.onpointerup = el.onpointercancel = null; ok.onclick = null; el.classList.remove('press'); this.live.splice(this.live.indexOf(f), 1); };
    });
  }
  pick(title, options) {
    this.hint(title);
    return this.wait(done => {
      const box = $('shopPick'); box.textContent = ''; box.hidden = false;
      for (const o of options) {
        const b = document.createElement('button'); b.className = 'pickBtn' + (o.chosen ? ' on' : '');
        const t = document.createElement('b'); t.textContent = o.label;
        const u = document.createElement('small'); u.textContent = o.sub;
        b.append(t, u); b.disabled = !!o.disabled;
        b.onclick = () => { sfx.click(); done(o.value); };
        box.append(b);
      }
      return () => { box.hidden = true; };
    });
  }
  // parmağı arabanın üstünde gezdirerek boya
  spray(text, color, onProgress) {
    this.hint(text);
    return this.wait(done => {
      let painting = false, total = 0, last = null;
      const need = Math.max(innerWidth, innerHeight) * 4.5, ray = new THREE.Raycaster(), drops = [];
      const dot = new THREE.SphereGeometry(0.018, 6, 4), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
      const fade = dt => { for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t += dt; d.m.scale.setScalar(1 + d.t * 3); if (d.t > 0.35) { this.scene.remove(d.m); drops.splice(i, 1); } } };
      this.live.push(fade);
      const stroke = e => {
        ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), this.camera);
        const hit = ray.intersectObjects(this.model.meshes, false)[0];
        if (!hit) { last = null; return; }
        if (last) total += Math.hypot(e.clientX - last.x, e.clientY - last.y);
        last = { x: e.clientX, y: e.clientY };
        for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(dot, mat); m.position.copy(hit.point).add(V((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3)); this.scene.add(m); drops.push({ m, t: 0 }); }
        if (Math.random() < 0.08) sfx.air();
        const p = Math.min(1, total / need);
        onProgress(p); this.meter(p, `Boya %${Math.round(p * 100)}`);
        const hand = hit.point.clone(); this.man.face(Math.atan2(hand.x - this.man.root.position.x, hand.z - this.man.root.position.z));
        if (p >= 1) done();
      };
      this.pointer = { down: e => { painting = true; last = null; stroke(e); }, move: e => { if (painting) stroke(e); }, up: () => { painting = false; } };
      return () => { this.pointer = null; this.meter(null); this.live.splice(this.live.indexOf(fade), 1); for (const d of drops) this.scene.remove(d.m); dot.dispose(); mat.dispose(); };
    });
  }

  dispose() {
    this.cancel();
    for (const [k, f] of Object.entries(this.handlers)) $('shop').removeEventListener(k, f);
    disposeCar(this.model);
    this.scene.traverse(o => { o.geometry?.dispose(); });
  }

  // görev çalıştırır; yarıda bırakılırsa false döner
  async run(task) {
    try { await task(); return true; }
    catch (e) { if (e === CANCEL) return false; throw e; }
  }

  /* ======================= GÖREVLER ======================= */

  // benzin: pompayı al, depoya tak, doldur, geri as
  async refuel({ can = false } = {}) {
    const { car, mine, save, model } = this, { W, L, wb } = model.dims, el = isElectric(car);
    const cap = V(W / 2 + 0.03, 0.82, -wb / 2 - 0.12);
    const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 20).rotateZ(Math.PI / 2), std('#d8dde3', 0.25, 0.9)); capMesh.position.copy(cap); this.scene.add(capMesh);
    const pumpX = W / 2 + 1.55, pumpZ = -wb / 2 - 0.95;
    let home = V(pumpX - 0.3, 1.05, pumpZ);
    if (can) {
      home = V(W / 2 + 1.0, 0.55, cap.z);
    } else {
      const pump = new THREE.Group();
      const b = (w, h, d, c, y, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c, 0.35, 0.5)); m.position.set(0, y, z); m.castShadow = true; pump.add(m); };
      b(0.5, 0.15, 0.75, '#4a4e57', 0.075); b(0.38, 1.5, 0.6, '#e9ecef', 0.9); b(0.4, 0.34, 0.62, '#c4161c', 1.82); b(0.39, 0.3, 0.45, '#0d1520', 1.35);
      pump.position.set(pumpX, 0, pumpZ); this.scene.add(pump);
    }
    const nozzle = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.1), std(can ? '#c4161c' : el ? '#29d3ff' : '#1d9a4a', 0.4, 0.4)); nozzle.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 10).rotateZ(Math.PI / 2), std('#c9ced6', 0.25, 0.95)); spout.position.set(-0.19, 0.04, 0); nozzle.add(spout);
    if (can) body.scale.set(2.2, 2.4, 2.2);
    nozzle.position.copy(home); this.scene.add(nozzle);
    // hortum, pompadan tabancaya sarkar
    const hoseMat = std('#111215', 0.7, 0.2);
    const hose = new THREE.Mesh(new THREE.BufferGeometry(), hoseMat); if (!can) this.scene.add(hose);
    const drawHose = () => {
      if (can) return;
      const a = V(pumpX - 0.2, 1.55, pumpZ), b = nozzle.position.clone().add(V(0.06, -0.08, 0));
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y = Math.max(0.12, Math.min(a.y, b.y) - 0.55);
      hose.geometry.dispose(); hose.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 24, 0.025, 8);
    };
    drawHose();
    const price = fullTankPrice(car), liters = tankLiters(car), unit = el ? 'kWh' : 'L';
    this.hint('Tamirci pompaya gidiyor…', can ? 'BİDONDAN BENZİN' : el ? 'ŞARJ İSTASYONU' : 'BENZİNLİK');
    this.shot(V(W / 2 + 4.4, 2.3, cap.z + 2.6), V(W / 2 + 0.3, 0.8, cap.z - 0.2));
    this.man.root.position.set(W / 2 + 1.4, 0, L / 2 + 0.6);
    await this.walk([V(W / 2 + 0.95, 0, cap.z - 0.1)], -Math.PI / 2);
    this.man.setPose('hold');
    await this.drag(nozzle, cap.clone().add(V(0.3, 0.04, 0)), el ? 'Şarj kablosunu sürükleyip girişe tak' : can ? 'Bidonu sürükleyip depo kapağına götür' : 'Pompayı sürükleyip depo kapağına tak', drawHose);
    this.man.setPose('reach');
    const start = mine.fuel, maxAdd = can ? Math.min(0.4, 1 - start) : 1 - start;
    let added = 0, owed = 0, tick = 0;
    const label = () => this.meter(mine.fuel, `${Math.round(mine.fuel * liters)} / ${liters} ${unit} · ${fmt(owed)}`);
    label();
    if (maxAdd > 0.005) await this.hold(el ? 'ŞARJ ET (basılı tut)' : 'DOLDUR (basılı tut)', 'Depoyu doldurmak için basılı tut', dt => {
      const step = Math.min(maxAdd - added, dt * 0.22);
      added += step; mine.fuel = start + added;
      const cost = Math.round(added * price) - owed; owed += cost; charge(save, cost);
      tick -= dt; if (tick <= 0) { sfx.pump(); tick = 0.13; }
      if (can) nozzle.rotation.z = -0.6;
      label(); return added >= maxAdd - 0.0005;
    }, true);
    this.hint(mine.fuel > 0.99 ? 'Depo doldu!' : 'Yeterince aldın.');
    this.man.setPose('hold');
    await this.drag(nozzle, home, can ? 'Boş bidonu yere bırak' : 'Pompayı yerine as', () => { nozzle.rotation.z = 0; drawHose(); });
    this.man.setPose('idle'); this.meter(null);
  }

  // hasar onarımı: göçükleri çekiçle, ağır hasarda parçayı ve tekeri değiştir
  async repair() {
    const { model, mine } = this, { W, L } = model.dims, damage = mine.damage;
    this.hint('Hasara bakılıyor…', `TAMİR · %${Math.round(damage)} HASAR`);
    const points = damagePoints(model, damage);
    if (!points.length) points.push(V(W * 0.45, 0.65, L * 0.3));
    let fixed = 0;
    for (const p of points.slice(0, 5)) {
      const side = p.x >= 0 ? 1 : -1, end = Math.abs(p.z) > L * 0.38, roof = p.y > 1;
      const spot = end && !roof ? V(p.x * 0.8, 0, p.z + Math.sign(p.z) * 0.75) : V(side * (W / 2 + 0.7), 0, p.z);
      this.shot(V(spot.x + side * 2.4, 1.9, spot.z + (p.z >= 0 ? 1.6 : -1.6)), V(p.x * 0.6, 0.65, p.z * 0.8));
      await this.walk(this.route(spot), Math.atan2(p.x - spot.x, p.z - spot.z));
      this.man.setPose(roof ? 'lift' : 'kneel');
      await this.tap(p, 5, 'Göçüğü çekiçle düzelt: üst üste dokun', n => {
        sfx.hammer(); this.man.sh[1].rotation.x += 0.55;
        this.restore(p, n === 5 ? 1 : 0.35);
      });
      fixed++; this.meter(fixed / (points.length + 1), 'Kaporta onarılıyor');
    }
    if (damage >= 45 && model.hood) await this.radiator();
    if (damage >= 70) await this.wheel({ text: 'Eğrilen jantı değiştir', rim: mine.look.rim || this.car.rim });
    this.restore(null, 1);
    this.meter(1, 'Araba yepyeni!'); mine.damage = 0; sfx.cash();
    await this.cheer();
  }
  // köşe noktalarını sağlam hâle doğru geri çek
  restore(point, amount) {
    this.model.meshes.forEach((m, i) => {
      const o = this.original[i];
      if (!o) return;
      const a = m.geometry.attributes.position, c = a.array;
      for (let j = 0; j < c.length; j += 3) {
        if (point && Math.hypot(o[j] - point.x, o[j + 1] - point.y, o[j + 2] - point.z) > 1.0) continue;
        for (let k = 0; k < 3; k++) c[j + k] += (o[j + k] - c[j + k]) * amount;
      }
      a.needsUpdate = true; m.geometry.computeVertexNormals();
    });
  }
  // arabanın içinden geçmeden yürümek için köşe noktaları
  route(goal) {
    const { W, L } = this.model.dims, p = this.man.root.position, x = W / 2 + 0.8, z = L / 2 + 0.8, pts = [];
    const zone = q => (q.z > L / 2 ? 'front' : q.z < -L / 2 ? 'rear' : q.x >= 0 ? 'left' : 'right');
    const a = zone(p), b = zone(goal);
    if (a !== b) {
      const sx = v => (v >= 0 ? x : -x), sz = v => (v >= 0 ? z : -z);
      if ((a === 'left' && b === 'right') || (a === 'right' && b === 'left')) { const s = sz(p.z + goal.z); pts.push(V(sx(p.x), 0, s), V(sx(goal.x), 0, s)); }
      else if ((a === 'front' && b === 'rear') || (a === 'rear' && b === 'front')) { const s = sx(p.x + goal.x); pts.push(V(s, 0, sz(p.z)), V(s, 0, sz(goal.z))); }
      else { const side = a === 'left' || a === 'right' ? p : goal, end = side === p ? goal : p; pts.push(V(sx(side.x), 0, sz(end.z))); }
    }
    pts.push(goal);
    return pts;
  }
  async cheer() {
    this.hint('Bitti, eline sağlık!'); this.man.setPose('idle');
    const spot = V(this.model.dims.W / 2 + 1.1, 0, this.model.dims.L / 2 + 0.7);
    this.shot(V(4.6, 2.4, 5.2), V(0, 0.7, 0));
    await this.walk(this.route(spot), 0.7);
    this.man.setPose('cheer'); await this.sleep(1.4); this.man.setPose('idle'); this.meter(null);
  }

  /* ---------- kaput ve motor ---------- */
  async openHood() {
    const { model } = this, { L, W } = model.dims, b = model.bay;
    this.shot(V(2.6, 2.5, L / 2 + 2.6), V(0, 0.75, L / 2 - 0.9));
    this.hint('Tamirci arabanın önüne gidiyor…');
    this.dressBay();
    await this.walk(this.route(V(0.25, 0, L / 2 + 0.5)), Math.PI);
    this.man.setPose('reach');
    await this.tap(V(0, b.top - 0.02, b.z1), 1, 'Kaput mandalına dokun', () => sfx.clunk());
    const handle = new THREE.Object3D(); handle.position.set(0, b.top, b.z1); this.scene.add(handle);
    const up = V(0, b.top + 0.85, b.z1 - 0.35);
    this.man.setPose('lift');
    const home = handle.position.clone();
    await this.drag(handle, up, 'Kaputu yukarı sürükleyip aç', () => {
      const k = THREE.MathUtils.clamp((handle.position.y - home.y) / (up.y - home.y), 0, 1);
      model.hood.rotation.x = -k * 1.05;
    });
    model.hood.rotation.x = -1.05; this.scene.remove(handle);
    // kaput açıkken tamirci yana geçer, motor görünür
    const side = V(W / 2 + 0.55, 0, (b.z0 + b.z1) / 2);
    this.shot(V(1.5, 2.7, L / 2 + 1.9), V(0, b.y + 0.1, (b.z0 + b.z1) / 2));
    await this.walk([V(W / 2 + 0.65, 0, L / 2 + 0.6), side], -Math.PI / 2);
  }
  // motor bölmesinin içi: akü, su deposu, hortumlar, destek çubuğu ve aydınlatma
  dressBay() {
    if (this.dressed) return;
    this.dressed = true;
    const b = this.model.bay, len = b.z1 - b.z0, z = (b.z0 + b.z1) / 2, hw = b.w / 2, body = this.model.body;
    const add = (geo, color, x, y, pz, metal = 0.7, rough = 0.4) => { const m = new THREE.Mesh(geo, std(color, rough, metal)); m.position.set(x, y, pz); body.add(m); return m; };
    add(new THREE.BoxGeometry(b.w * 0.94, 0.02, len * 0.94), '#4a4f59', 0, b.y + 0.03, z, 0.5, 0.55);
    add(new THREE.BoxGeometry(0.22, 0.17, 0.16), '#22252b', hw * 0.68, b.y + 0.13, b.z0 + len * 0.2, 0.3, 0.6);
    for (const [dx, c] of [[-0.06, '#d01822'], [0.06, '#d8dde3']]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 10), c, hw * 0.68 + dx, b.y + 0.24, b.z0 + len * 0.2);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.13, 16), '#e8eef2', -hw * 0.68, b.y + 0.12, b.z0 + len * 0.18, 0.1, 0.25);
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), '#1565d8', -hw * 0.68, b.y + 0.2, b.z0 + len * 0.18);
    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(0.16, 0.028, 8, 20, Math.PI).rotateY(Math.PI / 2), '#17181c', sx * hw * 0.5, b.y + 0.05, z, 0.1, 0.8);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18), '#aab0b8', sx * hw * 0.78, b.y + 0.14, b.z0 + len * 0.55, 0.9, 0.25);
    }
    add(new THREE.CylinderGeometry(0.022, 0.022, b.w * 0.9, 10).rotateZ(Math.PI / 2), '#c4161c', 0, b.y + 0.17, b.z0 + 0.07);
    const light = new THREE.PointLight('#dfe8ff', 2.6, 2.6, 1.6); light.position.set(0, b.top + 0.4, z + 0.15); body.add(light);
  }
  async closeHood() {
    const { model } = this, { L } = model.dims, b = model.bay;
    this.shot(V(2.6, 2.5, L / 2 + 2.6), V(0, 0.85, L / 2 - 0.9));
    await this.walk(this.route(V(0.25, 0, L / 2 + 0.55)), Math.PI);
    this.man.setPose('lift');
    await this.tap(V(0, b.top + 0.75, b.z1 - 0.35), 1, 'Kaputu kapat');
    await this.tween(0.45, k => { model.hood.rotation.x = -1.05 * (1 - k * k); });
    sfx.clunk(); this.man.setPose('idle');
  }
  // motor yuvasındaki parçalar
  partMesh(kind, fresh) {
    const g = new THREE.Group();
    const add = (geo, color, x = 0, y = 0, z = 0, m = 0.8, r = 0.35) => { const q = new THREE.Mesh(geo, std(color, r, m)); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
    const accent = fresh ? '#d01822' : '#5a4a3a';
    if (kind === 'engine') {
      add(new THREE.BoxGeometry(0.5, 0.17, 0.42), '#8f959e', 0, 0.085);
      for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.18, 0.09, 0.42), accent, s * 0.14, 0.2); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8), '#d8dde3', s * 0.14, 0.26, -0.15 + i * 0.1); }
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 16).rotateX(Math.PI / 2), '#c9ced6', 0, 0.1, 0.25);
    } else if (kind === 'turbo') {
      add(new THREE.TorusGeometry(0.12, 0.065, 12, 24).rotateX(Math.PI / 2), fresh ? '#c9ced6' : '#6a5c4c', 0, 0.07);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.13, 18), accent, 0, 0.08);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 14).rotateZ(Math.PI / 2), '#8f959e', 0.18, 0.08);
    } else if (kind === 'nitro') {
      add(new THREE.CapsuleGeometry(0.095, 0.34, 6, 16).rotateZ(Math.PI / 2), fresh ? '#1565d8' : '#5a6270', 0, 0.1);
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 10).rotateZ(Math.PI / 2), '#d4af37', 0.29, 0.1);
    } else if (kind === 'radiator') {
      add(new THREE.BoxGeometry(0.8, 0.2, 0.09), fresh ? '#707886' : '#4a3a2e', 0, 0.1, 0, 0.6, 0.5);
      for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(0.015, 0.17, 0.1), fresh ? '#e4e9f0' : '#8a6c4c', -0.36 + i * 0.065, 0.1);
    }
    return g;
  }
  bolts(points) {
    return points.map(p => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), std('#ffc233', 0.3, 0.9)); m.position.copy(p); this.scene.add(m); return m; });
  }
  async screw(bolts, taps, text) {
    for (const bolt of bolts) await this.tap(bolt.position, taps, text, () => {
      sfx.ratchet(); bolt.rotation.y += 0.9; this.man.sh[1].rotation.x += 0.25;
    });
  }
  // parçayı sök, eskiyi yere koy, yenisini tak, sık
  async swapPart(kind, pos, name) {
    const old = this.partMesh(kind, false), neu = this.partMesh(kind, true), { W } = this.model.dims;
    old.position.copy(pos); this.scene.add(old);
    const boltAt = [[-0.24, -0.17], [0.24, -0.17], [0.24, 0.17], [-0.24, 0.17]].map(([x, z]) => V(pos.x + x, pos.y + 0.1, pos.z + z * (kind === 'radiator' ? 0.3 : 1)));
    const bolts = this.bolts(boltAt);
    this.man.setPose('lean');
    await this.screw(bolts, 2, `Eski ${name} cıvatalarını sök: her birine üst üste dokun`);
    for (const b of bolts) this.scene.remove(b);
    const floor = V(-W / 2 - 0.55, 0.05, pos.z + 0.5), bench = V(-W / 2 - 0.45, 1.0, pos.z - 0.1);
    await this.drag(old, floor, `Eski ${name} parçasını sürükleyip yere koy`);
    neu.position.copy(bench); this.scene.add(neu);
    await this.drag(neu, pos, `Yeni ${name} parçasını yerine sürükle`);
    const fresh = this.bolts(boltAt);
    await this.screw(fresh, 4, 'Cıvataları elinle sık: üst üste dokun');
    for (const b of fresh) this.scene.remove(b);
    this.man.setPose('idle');
  }
  bayPoint(kind) {
    const b = this.model.bay, z = (b.z0 + b.z1) / 2;
    return kind === 'turbo' ? V(0.22, b.y + 0.14, z) : kind === 'nitro' ? V(-0.14, b.y + 0.14, z - 0.1) : kind === 'radiator' ? V(0, b.y + 0.13, b.z1 - 0.14) : V(0, b.y + 0.11, z);
  }
  async radiator() {
    this.hint('Radyatör patlamış, değişmesi gerek.');
    await this.openHood();
    await this.swapPart('radiator', this.bayPoint('radiator'), 'radyatör');
    await this.closeHood();
  }
  // motor, turbo, nitro: kaputu aç, parçayı seç, değiştir
  async engineBay(chosen, options) {
    this.hint('', 'MOTOR BÖLMESİ');
    await this.openHood();
    const key = await this.pick('Neyi değiştireceksin?', options.map(o => ({ ...o, chosen: o.value === chosen })));
    const names = { engine: 'motor', turbo: 'turbo', nitro: 'nitro tüpü' };
    await this.swapPart(key, this.bayPoint(key), names[key]);
    await this.closeHood();
    return key;
  }

  /* ---------- tekerlek işleri ---------- */
  async wheel({ rim, rimColor, brakes = false, text = 'Lastikleri değiştir' }) {
    const { model, mine, car } = this, { W, wr, wb } = model.dims;
    const wh = model.wheels[0], x = wh.position.x, z = wh.position.z;
    this.hint(text);
    this.shot(V(W / 2 + 2.5, 1.45, z + 1.7), V(x, 0.45, z));
    await this.walk(this.route(V(W / 2 + 0.72, 0, z - 0.08)), -Math.PI / 2);
    this.man.setPose('kneel');
    let lift = 0;
    await this.hold('KRİKOYU KALDIR (basılı tut)', 'Arabayı krikoyla kaldır', dt => {
      lift = Math.min(1, lift + dt / 1.3); model.body.position.y = lift * 0.09; model.body.rotation.z = -lift * 0.035;
      if (Math.random() < dt * 9) sfx.ratchet();
      this.meter(lift, 'Kriko'); return lift >= 1;
    });
    this.meter(null);
    const face = x + 0.16;
    const nutPts = Array.from({ length: 5 }, (_, i) => { const a = i / 5 * Math.PI * 2 + 0.3; return V(face, wr + Math.sin(a) * wr * 0.38, z + Math.cos(a) * wr * 0.38); });
    const nuts = this.bolts(nutPts); for (const n of nuts) n.rotation.z = Math.PI / 2;
    await this.screw(nuts, 2, 'Bijonları gevşet: her birine dokun');
    for (const n of nuts) this.scene.remove(n);
    const floor = V(W / 2 + 0.55, wr, z + 1.05);
    await this.drag(wh, floor, 'Tekeri sürükleyip çıkar');
    if (brakes) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.55, wr * 0.55, 0.05, 28).rotateZ(Math.PI / 2), std('#7a5a44', 0.6, 0.8));
      disc.position.set(x - 0.02, wr, z); this.scene.add(disc);
      await this.drag(disc, V(W / 2 + 0.5, wr * 0.55, z - 0.8), 'Aşınmış fren diskini sürükleyip çıkar');
      const neu = new THREE.Mesh(disc.geometry, std('#c9ced6', 0.25, 0.95)); neu.position.set(W / 2 + 0.6, 0.9, z - 0.4); this.scene.add(neu);
      await this.drag(neu, V(x - 0.02, wr, z), 'Yeni fren diskini tak');
      this.scene.remove(disc, neu);
    }
    const rimMat = std(rimColor || mine.look.rimColor || '#c9ccd2', 0.22, 0.95);
    const fresh = buildWheel(wr, 0.29, rim || mine.look.rim || car.rim, rimMat, 1, wh.userData.ratio || 0.73);
    fresh.position.set(W / 2 + 0.75, wr, z - 0.9); this.scene.add(fresh);
    model.group.remove(wh);
    this.scene.add(wh); wh.position.copy(floor);
    await this.drag(fresh, V(x, wr, z), 'Yeni tekeri sürükleyip tak');
    const nuts2 = this.bolts(nutPts); for (const n of nuts2) n.rotation.z = Math.PI / 2;
    await this.screw(nuts2, 4, 'Bijonları elinle sık: üst üste dokun');
    for (const n of nuts2) this.scene.remove(n);
    await this.tween(0.6, k => { model.body.position.y = 0.09 * (1 - k); model.body.rotation.z = -0.035 * (1 - k); });
    sfx.clunk(); this.man.setPose('idle');
  }

  /* ---------- diğer parçalar ---------- */
  async aero(label = 'Rüzgarlık') {
    const { model } = this, { L, W } = model.dims;
    const y = new THREE.Box3().setFromObject(model.body).max.y * 0.72;
    const wing = new THREE.Group();
    const add = (w, h, d, x, py, c = '#15161a') => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c, 0.35, 0.6)); m.position.set(x, py, 0); m.castShadow = true; wing.add(m); };
    add(W * 0.82, 0.04, 0.26, 0, 0.16); add(0.05, 0.18, 0.1, -W * 0.25, 0.07); add(0.05, 0.18, 0.1, W * 0.25, 0.07);
    wing.position.set(W / 2 + 0.3, 0.3, -L / 2 - 0.7); this.scene.add(wing);
    this.hint('', label.toUpperCase());
    this.shot(V(2.5, 2.2, -L / 2 - 2.7), V(0, 0.8, -L / 2 + 0.4));
    await this.walk(this.route(V(0.2, 0, -L / 2 - 0.55)), 0);
    this.man.setPose('carry');
    const seat = V(0, y, -L / 2 + 0.28);
    await this.drag(wing, seat, `${label} parçasını arabanın arkasına yerleştir`);
    this.man.setPose('lean');
    const bolts = this.bolts([V(-W * 0.25, y + 0.03, seat.z + 0.07), V(W * 0.25, y + 0.03, seat.z + 0.07), V(-W * 0.25, y + 0.03, seat.z - 0.07), V(W * 0.25, y + 0.03, seat.z - 0.07)]);
    await this.screw(bolts, 4, 'Vidaları sık: üst üste dokun');
    for (const b of bolts) this.scene.remove(b);
    this.scene.remove(wing); this.man.setPose('idle');
  }
  async lighten() {
    const { model } = this, { L, W } = model.dims;
    this.hint('', 'HAFİFLETME');
    this.shot(V(3.6, 2.3, -L / 2 - 1.4), V(0.4, 0.7, -0.6));
    await this.walk(this.route(V(W / 2 + 0.65, 0, -0.45)), -Math.PI / 2);
    const items = [
      ['arka koltuğu', new THREE.BoxGeometry(0.55, 0.5, 0.18), '#181a1f', V(0.35, 1.05, -0.45), V(W / 2 + 0.9, 0.28, -1.2)],
      ['stepne lastiğini', new THREE.TorusGeometry(0.24, 0.1, 10, 24), '#141518', V(0.2, 1.0, -0.8), V(W / 2 + 1.2, 0.35, -2.0)],
      ['ağır ses sistemini', new THREE.BoxGeometry(0.45, 0.28, 0.4), '#2a2d33', V(-0.2, 1.0, -0.65), V(W / 2 + 0.7, 0.15, -2.4)],
    ];
    for (const [name, geo, color, at, floor] of items) {
      const m = new THREE.Mesh(geo, std(color, 0.7, 0.2)); m.position.copy(at); m.castShadow = true; this.scene.add(m);
      this.man.setPose('lean');
      const bolts = this.bolts([at.clone().add(V(0.22, 0.05, 0.12))]);
      await this.screw(bolts, 3, `${name[0].toUpperCase() + name.slice(1)} tutan vidayı sök`);
      this.scene.remove(...bolts);
      this.man.setPose('carry');
      await this.drag(m, floor, `${name[0].toUpperCase() + name.slice(1)} sürükleyip dışarı çıkar`);
    }
    this.man.setPose('idle');
  }
  async neon(color) {
    const { model } = this, { L, W } = model.dims;
    this.hint('', 'NEON ALT IŞIK');
    this.shot(V(W / 2 + 3, 1.3, 2.2), V(0, 0.2, 0));
    await this.walk(this.route(V(W / 2 + 0.75, 0, 0.3)), -Math.PI / 2);
    this.man.setPose('kneel');
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2) });
    for (const side of [1, -1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, L * 0.6), glow);
      strip.position.set(side > 0 ? W / 2 + 0.6 : W / 2 + 1.0, 0.05, side > 0 ? 0.3 : -0.4); this.scene.add(strip);
      await this.drag(strip, V(side * W * 0.4, 0.14, 0), side > 0 ? 'LED şeridi arabanın altına sürükle' : 'İkinci LED şeridi diğer yana yerleştir');
      const bolts = this.bolts([V(side * (W / 2 + 0.02), 0.2, 0.5), V(side * (W / 2 + 0.02), 0.2, -0.5)]);
      await this.screw(bolts, 2, 'Bağlantı klipslerini sık');
      this.scene.remove(...bolts);
    }
    this.man.setPose('idle');
  }
  async paint(color, finish) {
    const { model } = this, { L, W } = model.dims;
    this.hint('', 'BOYA');
    this.shot(V(4.2, 2.3, 4.2), V(0, 0.6, 0));
    await this.walk(this.route(V(W / 2 + 0.9, 0, L * 0.28)), -Math.PI / 2);
    this.man.setPose('hold');
    const target = paintMaterial(color, finish), paint = model.paint;
    const from = { color: paint.color.clone(), metalness: paint.metalness, roughness: paint.roughness };
    await this.spray('Parmağını arabanın üstünde gezdirerek boya', color, p => {
      paint.color.copy(from.color).lerp(target.color, p);
      paint.metalness = THREE.MathUtils.lerp(from.metalness, target.metalness, p);
      paint.roughness = THREE.MathUtils.lerp(from.roughness, target.roughness, p);
    });
    target.dispose(); this.man.setPose('idle');
  }
}
