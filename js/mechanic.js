// Atölyedeki tamirci: eklemli gövde, yürüme ve çalışma duruşları.
import * as THREE from 'three';

// spine: öne eğilme, sh/el: omuz ve dirsek [sol, sağ], hip/knee: kalça ve diz, y: gövde alçalması
const POSES = {
  idle: { spine: 0.02, sh: [0.04, 0.04], el: [-0.12, -0.12], hip: [0, 0], knee: [0, 0], y: 0 },
  reach: { spine: 0.28, sh: [-1.05, -1.05], el: [-0.35, -0.35], hip: [0, 0], knee: [0, 0], y: 0 },
  lean: { spine: 0.78, sh: [-1.25, -1.25], el: [-0.25, -0.25], hip: [-0.12, -0.12], knee: [0.18, 0.18], y: -0.02 },
  kneel: { spine: 0.38, sh: [-0.95, -1.05], el: [-0.5, -0.4], hip: [-1.5, 0.12], knee: [1.55, 1.6], y: -0.42 },
  carry: { spine: 0.05, sh: [-0.75, -0.75], el: [-0.85, -0.85], hip: [0, 0], knee: [0, 0], y: 0 },
  hold: { spine: 0.14, sh: [0.05, -0.95], el: [-0.1, -0.65], hip: [0, 0], knee: [0, 0], y: 0 },
  lift: { spine: -0.04, sh: [-2.1, -2.1], el: [-0.35, -0.35], hip: [0, 0], knee: [0, 0], y: 0 },
  cheer: { spine: -0.06, sh: [-2.9, -2.9], el: [-0.2, -0.2], hip: [0, 0], knee: [0, 0], y: 0 },
};

export class Mechanic {
  constructor() {
    const std = (color, roughness = 0.75, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const overall = std('#1d4f91'), shirt = std('#d9772b'), skin = std('#c98f6a', 0.6), hair = std('#2a1a10'), boot = std('#20160f', 0.6), cap = std('#c4161c'), glove = std('#3a3d44');
    const part = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const limb = (r1, r2, len) => new THREE.CylinderGeometry(r1, r2, len, 12).translate(0, -len / 2, 0);
    const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    this.root = new THREE.Group();
    this.hips = joint(this.root, 0, 0.93, 0);
    part(this.hips, new THREE.CapsuleGeometry(0.135, 0.09, 4, 12).rotateZ(Math.PI / 2), overall);
    this.spine = joint(this.hips, 0, 0.04, 0);
    part(this.spine, new THREE.CapsuleGeometry(0.165, 0.27, 6, 16), shirt, 0, 0.3, 0).scale.set(1.12, 1, 0.78);
    part(this.spine, new THREE.BoxGeometry(0.29, 0.25, 0.06), overall, 0, 0.21, 0.11);
    for (const s of [-1, 1]) part(this.spine, new THREE.BoxGeometry(0.04, 0.3, 0.03), overall, s * 0.1, 0.42, 0.13);
    part(this.spine, new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), skin, 0, 0.58, 0);
    this.head = joint(this.spine, 0, 0.72, 0);
    part(this.head, new THREE.SphereGeometry(0.125, 20, 16), skin).scale.set(0.95, 1.1, 1);
    part(this.head, new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.012, -0.012).scale.set(0.98, 1.08, 1.02);
    part(this.head, new THREE.SphereGeometry(0.134, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), cap, 0, 0.038, 0).scale.set(1, 1.05, 1.04);
    part(this.head, new THREE.BoxGeometry(0.14, 0.014, 0.09), cap, 0, 0.11, 0.13);
    for (const s of [-1, 1]) { part(this.head, new THREE.SphereGeometry(0.014, 8, 6), hair, s * 0.042, 0.012, 0.117); part(this.head, new THREE.SphereGeometry(0.025, 8, 6), skin, s * 0.122, -0.005, 0); }
    part(this.head, new THREE.ConeGeometry(0.02, 0.05, 8).rotateX(Math.PI / 2), skin, 0, -0.02, 0.128);
    this.sh = []; this.el = []; this.hand = []; this.hip = []; this.knee = [];
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const sh = joint(this.spine, s * 0.235, 0.47, 0); this.sh[i] = sh;
      part(sh, new THREE.SphereGeometry(0.075, 12, 10), shirt);
      part(sh, limb(0.065, 0.052, 0.3), shirt);
      const el = joint(sh, 0, -0.3, 0); this.el[i] = el;
      part(el, limb(0.05, 0.038, 0.27), skin);
      this.hand[i] = part(el, new THREE.SphereGeometry(0.052, 12, 10), glove, 0, -0.3, 0);
      const hip = joint(this.hips, s * 0.1, -0.04, 0); this.hip[i] = hip;
      part(hip, limb(0.095, 0.072, 0.43), overall);
      const knee = joint(hip, 0, -0.43, 0); this.knee[i] = knee;
      part(knee, limb(0.07, 0.055, 0.42), overall);
      part(knee, new THREE.BoxGeometry(0.12, 0.09, 0.25), boot, 0, -0.425, 0.055);
    }
    this.pose = 'idle'; this.path = null; this.phase = 0; this.yawGoal = 0;
  }
  setPose(name) { this.pose = name; }
  face(yaw) { this.yawGoal = yaw; }
  // hedefe yürü; arabanın içinden geçmemesi için ara noktalar verilebilir
  walk(points, yaw) {
    return new Promise(resolve => { this.path = { points: points.map(p => p.clone()), yaw, resolve }; });
  }
  handWorld() { return this.hand[1].getWorldPosition(new THREE.Vector3()); }
  update(dt) {
    let target = POSES[this.pose];
    const walking = !!this.path;
    if (walking) {
      const p = this.root.position, to = this.path.points[0];
      const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), step = dt * 2.3;
      if (d <= step) {
        p.x = to.x; p.z = to.z; this.path.points.shift();
        if (!this.path.points.length) { const done = this.path; this.path = null; this.yawGoal = done.yaw; done.resolve(); }
      } else { p.x += dx / d * step; p.z += dz / d * step; this.yawGoal = Math.atan2(dx, dz); }
      this.phase += dt * 8.5;
    }
    const k = Math.min(1, dt * 7), ease = (o, key, v) => { o[key] += (v - o[key]) * k; };
    let diff = this.yawGoal - this.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.root.rotation.y += diff * Math.min(1, dt * 9);
    const s = Math.sin(this.phase), carry = this.pose === 'carry';
    if (walking) target = carry ? POSES.carry : POSES.idle;
    ease(this.spine.rotation, 'x', walking ? 0.07 : target.spine);
    for (let i = 0; i < 2; i++) {
      const dir = i ? -1 : 1;
      ease(this.sh[i].rotation, 'x', walking && !carry ? -s * dir * 0.5 : target.sh[i]);
      ease(this.el[i].rotation, 'x', walking && !carry ? -0.35 : target.el[i]);
      ease(this.hip[i].rotation, 'x', walking ? s * dir * 0.55 : target.hip[i]);
      ease(this.knee[i].rotation, 'x', walking ? Math.max(0, -Math.cos(this.phase) * dir) * 0.9 + 0.05 : target.knee[i]);
    }
    ease(this.hips.position, 'y', 0.93 + (walking ? Math.abs(Math.cos(this.phase)) * 0.035 : target.y));
  }
}
