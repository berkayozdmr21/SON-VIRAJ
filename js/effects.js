// Duman, toz, kıvılcım, alev, enkaz ve lastik izleri.
import * as THREE from 'three';

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.list = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: 'attribute vec4 color; attribute float size; uniform float scale; varying vec4 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(400.0, size*scale/max(0.1,-mv.z)); gl_Position=projectionMatrix*mv; }',
      fragmentShader: additive
        ? 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); gl_FragColor=vec4(vC.rgb, vC.a*a*a); }'
        : 'varying vec4 vC; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.1,d)*(0.55+0.65*n(gl_PointCoord*5.0+vC.a*9.0)); gl_FragColor=vec4(vC.rgb*(0.85+0.3*(1.0-gl_PointCoord.y)), vC.a*a); }',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 2; scene.add(this.points);
  }
  emit(p) { if (this.list.length >= this.max) this.list.shift(); p.age = 0; this.list.push(p); }
  update(dt) {
    let i = 0;
    for (let k = this.list.length - 1; k >= 0; k--) if ((this.list[k].age += dt) > this.list[k].life) this.list.splice(k, 1);
    for (const p of this.list) {
      p.vy += (p.g || 0) * dt; const dr = 1 - (p.drag || 0) * dt;
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
      const t = p.age / p.life;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.gr; this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] = p.a * Math.min(1, t * 8) * (1 - t);
      this.size[i] = p.s0 + (p.s1 - p.s0) * t; i++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, i);
    for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true;
  }
}

const R = s => (Math.random() - 0.5) * s;

export class Effects {
  constructor(scene, theme) {
    this.scene = scene; this.theme = theme;
    this.smoke = new Particles(scene, 500, false);
    this.glow = new Particles(scene, 600, true);
    this.debris = [];
    // lastik izleri
    this.maxSkid = 900; this.skid = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxSkid * 18), 3));
    const m = new THREE.MeshBasicMaterial({ color: theme === 'snow' ? '#59606c' : '#050505', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    this.skidMesh = new THREE.Mesh(g, m); this.skidMesh.frustumCulled = false; scene.add(this.skidMesh);
  }
  skidSegment(a, b, width = 0.26) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    if (l < 0.02 || l > 4) return;
    const nx = -dz / l * width / 2, nz = dx / l * width / 2, y = 0.075;
    const q = [a.x + nx, a.y + y, a.z + nz, a.x - nx, a.y + y, a.z - nz, b.x - nx, b.y + y, b.z - nz, a.x + nx, a.y + y, a.z + nz, b.x - nx, b.y + y, b.z - nz, b.x + nx, b.y + y, b.z + nz];
    const at = this.skidMesh.geometry.attributes.position;
    at.array.set(q, (this.skid++ % this.maxSkid) * 18);
    at.needsUpdate = true;
  }
  tyreSmoke(p, amount) {
    const c = this.theme === 'desert' ? [0.75, 0.55, 0.35] : this.theme === 'snow' ? [0.95, 0.97, 1] : [0.75, 0.75, 0.78];
    this.smoke.emit({ x: p.x + R(0.3), y: p.y + 0.2, z: p.z + R(0.3), vx: R(1.6), vy: 0.6 + Math.random(), vz: R(1.6), drag: 1, life: 0.8 + Math.random() * 0.7, s0: 0.5, s1: 2.6, r: c[0], gr: c[1], b: c[2], a: 0.38 * amount });
  }
  darkSmoke(p, k = 1) { this.smoke.emit({ x: p.x + R(0.5), y: p.y, z: p.z + R(0.5), vx: R(1.5), vy: 1.6 + Math.random() * 1.5, vz: R(1.5), drag: 0.5, life: 2 + Math.random() * 1.5, s0: 0.6, s1: 4.5 * k, r: 0.09, gr: 0.09, b: 0.1, a: 0.6 }); }
  fire(p) { for (let i = 0; i < 2; i++) this.glow.emit({ x: p.x + R(0.6), y: p.y + R(0.2), z: p.z + R(0.6), vx: R(1), vy: 1.2 + Math.random() * 2, vz: R(1), life: 0.25 + Math.random() * 0.35, s0: 0.9, s1: 0.15, r: 3, gr: 0.9 + Math.random(), b: 0.15, a: 0.9 }); }
  flame(p, dir) { this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: dir.x * 7 + R(0.5), vy: R(0.5), vz: dir.z * 7 + R(0.5), life: 0.06 + Math.random() * 0.07, s0: 0.45, s1: 0.08, r: 0.5, gr: 1.1, b: 3.5, a: 1 }); }
  sparks(p, vx, vz, n = 8, floor = 0) {
    for (let i = 0; i < n; i++) this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: vx * (0.4 + Math.random() * 0.5) + R(7), vy: Math.random() * 5, vz: vz * (0.4 + Math.random() * 0.5) + R(7), g: -14, floor, life: 0.3 + Math.random() * 0.6, s0: 0.14, s1: 0.04, r: 4, gr: 2.2, b: 0.5, a: 1 });
  }
  explosion(p, floor) {
    for (let i = 0; i < 50; i++) this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: R(9), vy: Math.random() * 6, vz: R(9), drag: 2.5, life: 0.3 + Math.random() * 0.5, s0: 1.8, s1: 0.4, r: 3.5, gr: 1.1 + Math.random(), b: 0.2, a: 0.8 });
    for (let i = 0; i < 25; i++) this.darkSmoke({ x: p.x + R(1.5), y: p.y, z: p.z + R(1.5) }, 1.3);
    this.sparks(p, 0, 0, 80, floor);
  }
  addDebris(mesh, pos, vel, floor, size = 0.1) {
    mesh.position.copy(pos); mesh.castShadow = true; this.scene.add(mesh);
    this.debris.push({ mesh, v: vel, w: new THREE.Vector3(R(14), R(14), R(14)), floor, size, t: 0 });
  }
  shatter(p, vel, color, floor) {
    const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
    const black = new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: '#bfe6ff', metalness: 0.9, roughness: 0.05, emissive: '#335066' });
    for (let i = 0; i < 46; i++) {
      const g = i < 10 ? new THREE.BoxGeometry(0.2 + Math.random() * 0.5, 0.025, 0.15 + Math.random() * 0.35) : i < 18 ? new THREE.BoxGeometry(0.1 + Math.random() * 0.3, 0.08, 0.1) : new THREE.TetrahedronGeometry(0.03 + Math.random() * 0.045);
      const mesh = new THREE.Mesh(g, i < 10 ? paint : i < 18 ? black : glass);
      this.addDebris(mesh, new THREE.Vector3(p.x + R(1.2), p.y + Math.random() * 0.6, p.z + R(1.2)), new THREE.Vector3(vel.x * (0.4 + Math.random() * 0.7) + R(10), 2 + Math.random() * 7, vel.z * (0.4 + Math.random() * 0.7) + R(10)), floor, 0.04);
    }
  }
  update(dt, pixelHeight, fov) {
    const scale = pixelHeight / (2 * Math.tan(fov * Math.PI / 360));
    this.smoke.mat.uniforms.scale.value = scale; this.glow.mat.uniforms.scale.value = scale;
    this.smoke.update(dt); this.glow.update(dt);
    for (const d of this.debris) {
      d.t += dt; d.v.y -= 9.81 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotation.x += d.w.x * dt; d.mesh.rotation.y += d.w.y * dt; d.mesh.rotation.z += d.w.z * dt;
      if (d.mesh.position.y < d.floor + d.size) {
        d.mesh.position.y = d.floor + d.size;
        if (d.v.y < 0) d.v.y *= -0.35;
        const f = Math.max(0, 1 - dt * 5); d.v.x *= f; d.v.z *= f; d.w.multiplyScalar(f);
        if (d.wheel) d.mesh.rotation.z += (Math.PI / 2 - d.mesh.rotation.z) * Math.min(1, dt * 3);
      }
    }
  }
}
