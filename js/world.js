// 5 haritanın gökyüzü, arazi, yol, bariyer, dekor ve hava efektleri.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Track, ROAD_HALF, WALL } from './track.js';

const THEMES = {
  coast: { sky: ['#274a8c', '#ff9d5c', '#3a2a35'], sun: [-0.85, 0.2, 0.35], sunColor: '#ffb877', sunI: 3.4, hemi: ['#ffd0b0', '#4a3b30', 0.9], fog: ['#e59a74', 0.0011], clouds: 0.5,
    ground: ['#6d7a35', '#a88c5a', '#8a6a4a'], exposure: 1.0, mountain: ['#6b5560', '#8c6c66', 0] },
  alpine: { sky: ['#2d6fc4', '#c5dcef', '#4a5a48'], sun: [0.45, 0.62, -0.4], sunColor: '#fff2d8', sunI: 3.2, hemi: ['#cfe4ff', '#3d4a32', 1.0], fog: ['#bcd4e8', 0.0012], clouds: 0.45,
    ground: ['#3f6128', '#5f7a35', '#6b665c'], exposure: 1.0, mountain: ['#46525c', '#eef4fa', 1] },
  desert: { sky: ['#2b78d6', '#f0d6ae', '#8a5a3a'], sun: [0.25, 0.85, 0.3], sunColor: '#fff0cf', sunI: 3.8, hemi: ['#ffe8c4', '#8a5030', 0.95], fog: ['#e8c59c', 0.0009], clouds: 0.12,
    ground: ['#c98a4f', '#d9a666', '#a65a35'], exposure: 0.95, mountain: ['#9c4a2c', '#c9784a', 2] },
  city: { sky: ['#03040c', '#1d1638', '#05050a'], sun: [-0.3, 0.7, 0.4], sunColor: '#8fa8ff', sunI: 0.7, hemi: ['#5b5a9a', '#1a1420', 0.9], fog: ['#151229', 0.0028], clouds: 0.3, night: true,
    ground: ['#17181d', '#1d1e24', '#141418'], exposure: 1.15 },
  snow: { sky: ['#6d8199', '#d7dee6', '#8a95a3'], sun: [0.5, 0.4, 0.5], sunColor: '#f2f5ff', sunI: 2.0, hemi: ['#e8f0ff', '#8a92a0', 1.25], fog: ['#c9d3de', 0.0030], clouds: 0.85,
    ground: ['#e9eef5', '#d5dde8', '#8d96a3'], exposure: 0.9, mountain: ['#66717f', '#f4f7fb', 1] },
};

/* ---------- gürültü ve dokular ---------- */
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(g, w, h, n, base, spread, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = base + (Math.random() - 0.5) * spread;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, Math.random() * size + 1, Math.random() * size + 1);
  }
}
function normalFromNoise(size, strength) {
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = Math.random();
  return tex(size, size, g => {
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * strength;
      const dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}
function roadTexture(theme) {
  return tex(512, 1024, (g, w, h) => {
    const base = theme === 'snow' ? 92 : theme === 'city' ? 44 : theme === 'desert' ? 74 : 60;
    g.fillStyle = `rgb(${base},${base},${base + 3})`; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 26000, base, 46);
    for (const x of [0.17, 0.36, 0.64, 0.83]) {
      const gr = g.createLinearGradient((x - 0.06) * w, 0, (x + 0.06) * w, 0);
      const c = theme === 'snow' ? '30,32,38,0.55' : '10,10,12,0.3';
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, `rgba(${c})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect((x - 0.06) * w, 0, 0.12 * w, h);
    }
    if (theme === 'snow') for (let i = 0; i < 2600; i++) {
      const x = Math.random() < 0.6 ? (Math.random() < 0.5 ? Math.random() * 60 : w - Math.random() * 60) : w / 2 + (Math.random() - 0.5) * 60;
      g.fillStyle = `rgba(240,246,255,${Math.random() * 0.6})`; g.beginPath(); g.arc(x, Math.random() * h, Math.random() * 6 + 1, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(8,8,8,0.4)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { x += (Math.random() - 0.5) * 24; y += Math.random() * 18; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = theme === 'snow' ? 'rgba(235,240,245,0.7)' : 'rgba(232,232,226,0.93)';
    g.fillRect(14, 0, 9, h); g.fillRect(w - 23, 0, 9, h);
    g.fillStyle = theme === 'coast' || theme === 'desert' ? '#d9a521' : g.fillStyle;
    for (let y = 0; y < h; y += 256) g.fillRect(w / 2 - 4, y, 8, 130);
    speckle(g, w, h, 3000, base, 30, 1);
  });
}

/* ---------- gökyüzü ---------- */
export function skyMesh(T, radius) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(T.sky[0]) }, hor: { value: new THREE.Color(T.sky[1]) }, bot: { value: new THREE.Color(T.sky[2]) },
      sunDir: { value: new THREE.Vector3(...T.sun).normalize() }, sunColor: { value: new THREE.Color(T.sunColor) },
      clouds: { value: T.clouds }, night: { value: T.night ? 1 : 0 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top,hor,bot,sunDir,sunColor; uniform float clouds,night; varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vP); float y = d.y;
        vec3 c = y>0.0 ? mix(hor, top, pow(y,0.55)) : mix(hor, bot, pow(min(1.0,-y*4.0),0.6));
        float s = max(0.0, dot(d, sunDir));
        if(night < 0.5) c += sunColor * (pow(s,1500.0)*14.0 + pow(s,60.0)*0.5 + pow(s,6.0)*0.14);
        else {
          c += vec3(0.8,0.85,1.0) * smoothstep(0.9993,0.9996,s)*2.0 + vec3(0.2,0.25,0.5)*pow(s,80.0);
          c += vec3(step(0.9982, h(floor(d.xz/(0.2+abs(d.y))*420.0)))) * max(0.0,y) * 0.8;
          c += vec3(0.28,0.1,0.3) * pow(1.0-abs(y),9.0);
        }
        if(y>0.01){
          vec2 uv = d.xz/(y+0.16)*1.4;
          float cl = smoothstep(1.0-clouds*0.75, 1.15-clouds*0.3, fbm(uv+3.0)) * smoothstep(0.01,0.2,y);
          vec3 cc = night>0.5 ? vec3(0.07,0.05,0.12) : mix(hor*1.05, sunColor*1.15, 0.3+0.7*pow(s,3.0));
          c = mix(c, cc, cl*0.85);
        }
        gl_FragColor = vec4(c,1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), m);
}

export function makeEnv(renderer, T) {
  const s = new THREE.Scene();
  s.add(skyMesh(T, 50));
  const g = new THREE.Mesh(new THREE.CircleGeometry(45, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.ground[0]).multiplyScalar(T.night ? 1 : 0.55) }));
  g.rotation.x = -Math.PI / 2; g.position.y = -1.2; s.add(g);
  const panel = (color, i, x, y, z, w, h) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
  };
  if (T.night) for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2;
    panel(['#ff2bb0', '#18d8ff', '#ffb020', '#ffffff', '#7a4cff'][i % 5], 3.5, Math.cos(a) * 20, 1 + rnd() * 9, Math.sin(a) * 20, 1 + rnd() * 2.5, 0.5 + rnd() * 3);
  } else {
    panel('#ffffff', 1.6, 0, 22, 0, 14, 14);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; panel(T.mountain ? T.mountain[0] : '#333333', 0.7, Math.cos(a) * 30, 0.5, Math.sin(a) * 30, 8, 3 + rnd() * 3); }
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.01); pm.dispose();
  s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt;
}

/* ---------- şerit geometrisi ---------- */
function ribbon(track, cols, vScale = 14) {
  // cols: [ofset, yükseklik] listesi, sağdan sola
  const n = track.n, nc = cols.length, pos = [], uv = [], idx = [];
  const reps = Math.max(1, Math.round(track.length / vScale));
  for (let i = 0; i <= n; i++) {
    const p = track.p[i % n];
    cols.forEach(([d, h], j) => { pos.push(p.x + p.nx * d, p.y + h, p.z + p.nz * d); uv.push(j / (nc - 1), i / n * reps); });
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < nc - 1; j++) {
    const a = i * nc + j, b = a + nc; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function paintGeo(g, color, jitter = 0) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), p = g.attributes.position, arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (hash(p.getX(i) * 3.1 + p.getY(i), p.getZ(i) * 2.7) - 0.5) * jitter;
    arr.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/* ---------- ana kurucu ---------- */
export function buildWorld(map, renderer, quality) {
  seed = 7 + map.key.length * 131 + map.pts.length;
  const T = THEMES[map.theme], track = new Track(map), scene = new THREE.Scene();
  const night = !!T.night, snow = map.theme === 'snow', lowQ = quality === 'dusuk';
  const env = makeEnv(renderer, T);
  scene.environment = env.texture;
  scene.environmentIntensity = 1;
  scene.fog = new THREE.FogExp2(new THREE.Color(T.fog[0]), T.fog[1]);
  const sky = skyMesh(T, 1500); sky.renderOrder = -1; scene.add(sky);

  const sun = new THREE.DirectionalLight(T.sunColor, T.sunI);
  const sunDir = new THREE.Vector3(...T.sun).normalize();
  sun.castShadow = !lowQ;
  const sm = quality === 'yuksek' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]));

  const std = o => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, cast = false, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; scene.add(m); return m; };

  /* yol */
  const wet = night;
  const nrm = normalFromNoise(256, 2.2); nrm.repeat.set(4, 4);
  const roadMat = std({ map: roadTexture(map.theme), normalMap: nrm, normalScale: new THREE.Vector2(0.5, 0.5), roughness: wet ? 0.3 : snow ? 0.55 : 0.82, metalness: wet ? 0.45 : 0.02, envMapIntensity: wet ? 1.5 : 0.45 });
  if (wet) {
    roadMat.roughnessMap = tex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 255 * THREE.MathUtils.smoothstep(fbm(x / 28, y / 28), 0.35, 0.62) + 25, i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v); img.data[i + 3] = 255; }
      g.putImageData(img, 0, 0);
    }, false);
    roadMat.roughness = 0.6; nrm.repeat.set(3, 3); roadMat.normalScale.set(0.18, 0.18);
  }
  add(ribbon(track, [[-ROAD_HALF, 0.02], [-3.5, 0.045], [0, 0.055], [3.5, 0.045], [ROAD_HALF, 0.02]], 16), roadMat);

  /* banket */
  const groundTex = tex(256, 256, (g, w, h) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 200, 130, 3); });
  const vergeColor = night ? '#2a2c33' : T.ground[1];
  const vergeTex = groundTex.clone(); vergeTex.repeat.set(1, 3);
  const vergeMat = std({ color: vergeColor, map: vergeTex, roughness: night ? 0.55 : 0.97, envMapIntensity: 0.35 });
  for (const s of [-1, 1]) {
    const cols = [[ROAD_HALF, 0.015], [WALL + 0.4, -0.01], [13, -0.3], [17, -1.6]].map(([d, h]) => [d * s, h]);
    if (s < 0) cols.reverse();
    add(ribbon(track, cols, 8), vergeMat);
  }

  /* kerbler (virajlarda kırmızı-beyaz) */
  if (!night) {
    const pos = [], col = [], red = new THREE.Color(snow ? '#c9402f' : '#c4141c'), white = new THREE.Color('#eceae4');
    for (let i = 0; i < track.n; i++) {
      const a = track.p[i], b = track.p[(i + 1) % track.n];
      if (Math.abs(a.k) < 1 / 160) continue;
      const c = Math.floor(i / 2) % 2 ? red : white;
      for (const s of [-1, 1]) {
        const v = (p, d, h) => [p.x + p.nx * d * s, p.y + h, p.z + p.nz * d * s];
        const q = [v(a, 6.55, 0.05), v(b, 6.55, 0.05), v(b, 7.55, 0.08), v(a, 7.55, 0.08)];
        const order = s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const k of order) { pos.push(...q[k]); col.push(c.r, c.g, c.b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    add(g, std({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  }

  /* bariyerler */
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, list, cast = false) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (t.color) m.setColorAt(i, new THREE.Color(t.color));
    });
    m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
  };
  const along = (every, offset, fn) => {
    const out = [], step = Math.max(1, Math.round(every / track.ds));
    for (let i = 0; i < track.n; i += step) { const p = track.p[i]; out.push(fn(p, p.x + p.nx * offset, p.z + p.nz * offset, i)); }
    return out;
  };
  const concrete = map.theme === 'city' || map.theme === 'desert';
  for (const s of [-1, 1]) {
    const O = (WALL + 0.15) * s;
    const flip = a => (s < 0 ? a.slice().reverse() : a);
    if (concrete) {
      const bt = tex(64, 256, (g, w, h) => {
        g.fillStyle = '#b6b3ab'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, 170, 70);
        g.fillStyle = map.theme === 'city' ? '#2b2d33' : '#b5271f'; g.fillRect(34, 0, 14, h / 2); g.fillStyle = '#e8e6df'; g.fillRect(34, h / 2, 14, h / 2);
        g.fillStyle = '#55524c'; g.fillRect(0, 0, w, 3);
      });
      add(ribbon(track, flip([[O - 0.18 * s, 0], [O, 0.3], [O + 0.04 * s, 0.95], [O + 0.3 * s, 0.95], [O + 0.45 * s, 0]]), 8), std({ map: bt, roughness: 0.8, side: THREE.DoubleSide }), true);
      if (night) add(ribbon(track, flip([[O + 0.03 * s, 0.96], [O + 0.14 * s, 1.02]]), 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(s > 0 ? '#00d9ff' : '#ff2aa8').multiplyScalar(2.2), side: THREE.DoubleSide }), false, false);
    } else {
      const rail = std({ color: '#b9c0c8', metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
      add(ribbon(track, flip([[O, 0.42], [O - 0.09 * s, 0.52], [O, 0.62], [O - 0.09 * s, 0.72], [O, 0.82]]), 8), rail, true);
      inst(new THREE.BoxGeometry(0.1, 0.9, 0.14).translate(0, 0.45, 0), rail, along(4, O + 0.08 * s, (p, x, z) => ({ x, y: p.y, z, ry: p.th })));
      inst(new THREE.BoxGeometry(0.03, 0.09, 0.14), new THREE.MeshBasicMaterial({ color: s > 0 ? '#ffb000' : '#ff2a20' }), along(12, O - 0.11 * s, (p, x, z) => ({ x, y: p.y + 0.66, z, ry: p.th })));
    }
  }

  /* arazi */
  const xs = track.p.map(p => p.x), zs = track.p.map(p => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 1100;
  const seg = lowQ ? 160 : 230;
  const coarse = track.p.filter((_, i) => i % 3 === 0);
  const nearRoad = (x, z) => {
    let bd = Infinity, y = 0;
    for (const p of coarse) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; y = p.y; } }
    return [Math.sqrt(bd), y];
  };
  const groundHeight = (x, z) => {
    const [d, ry] = nearRoad(x, z);
    let far = ry;
    if (map.theme === 'alpine') far = ry - 4 + (fbm(x / 110, z / 110) - 0.4) * 55 * THREE.MathUtils.smoothstep(d, 30, 150);
    else if (map.theme === 'snow') far = ry - 3 + (fbm(x / 130, z / 130) - 0.38) * 45;
    else if (map.theme === 'desert') far = ry - 2 + (fbm(x / 90, z / 90) - 0.45) * 14;
    else if (map.theme === 'coast') { far = ry - 2 + (fbm(x / 100, z / 100) - 0.35) * 30; if (x < 60) far = THREE.MathUtils.lerp(far, -14, THREE.MathUtils.smoothstep(-x, -30, 45)); }
    else far = -0.6;
    const k = THREE.MathUtils.smoothstep(d, 18, 75);
    return { h: THREE.MathUtils.lerp(ry - (night ? 0.5 : 1.7), far, k), d, ry };
  };
  {
    const g = new THREE.PlaneGeometry(span, span, seg, seg); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    const c0 = new THREE.Color(T.ground[0]), c1 = new THREE.Color(T.ground[1]), c2 = new THREE.Color(T.ground[2]), c = new THREE.Color();
    const hs = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { hs[i] = groundHeight(p.getX(i), p.getZ(i)).h; p.setY(i, hs[i]); }
    g.computeVertexNormals();
    const nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      c.copy(c0).lerp(c1, THREE.MathUtils.smoothstep(fbm(x / 37, z / 37), 0.4, 0.65));
      c.lerp(c2, THREE.MathUtils.smoothstep(1 - nn.getY(i), 0.05, 0.22));
      if (map.theme === 'coast' && hs[i] < 0.5) c.set('#c9a777');
      c.multiplyScalar(0.85 + hash(x, z) * 0.3);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const gt = groundTex.clone(); gt.repeat.set(span / 7, span / 7);
    add(g, std({ vertexColors: true, map: gt, roughness: night ? 0.6 : 0.98, envMapIntensity: 0.25 }));
  }

  /* deniz */
  let water = null;
  if (map.theme === 'coast') {
    const wn = normalFromNoise(256, 1.4); wn.repeat.set(90, 90);
    water = add(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), std({ color: '#14506a', roughness: 0.12, metalness: 0.7, normalMap: wn, envMapIntensity: 1.3 }), false, false);
    water.position.y = -4; water.userData.n = wn;
  }

  /* dekor */
  const scatter = (count, minD, maxD, fn) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 6; tries++) {
      const p = track.p[Math.floor(rnd() * track.n)], side = rnd() < 0.5 ? -1 : 1, off = minD + rnd() ** 1.6 * (maxD - minD);
      const x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
      const g = groundHeight(x, z);
      if (g.d < minD - 1.5) continue;
      if (map.theme === 'coast' && g.h < -1) continue;
      out.push(fn(x, g.h, z, g));
    }
    return out;
  };
  const vmat = std({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.35 });
  const pine = (snowy) => {
    const parts = [paintGeo(new THREE.CylinderGeometry(0.18, 0.3, 2, 6).translate(0, 1, 0), '#4a3423', 0.4)];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.ConeGeometry(2.3 - i * 0.38, 2.3, 11, 2, true), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) if (p.getY(v) < 0) { const j = hash(Math.round(p.getX(v) * 10), Math.round(p.getZ(v) * 10) + i); p.setY(v, p.getY(v) - j * 0.55); p.setX(v, p.getX(v) * (0.8 + j * 0.45)); p.setZ(v, p.getZ(v) * (0.8 + j * 0.45)); }
      g.computeVertexNormals(); g.translate(0, 2.4 + i * 1.15, 0);
      parts.push(paintGeo(g, snowy ? (i % 2 ? '#dfe8ef' : '#3d5a48') : (i % 2 ? '#1f4a24' : '#2a5a2a'), 0.45));
    }
    return mergeGeometries(parts);
  };
  const treeAt = (x, y, z) => ({ x, y: y - 0.2, z, s: 0.7 + rnd() * 0.9, ry: rnd() * 6 });
  if (map.theme === 'alpine' || map.theme === 'snow') {
    const g = pine(snow), mat = std({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    inst(g, mat, scatter(lowQ ? 250 : 520, 13, 50, treeAt), !lowQ);
    inst(g, mat, scatter(lowQ ? 350 : 1100, 45, 260, treeAt));
  }
  if (map.theme === 'coast') {
    const parts = [];
    let top = new THREE.Vector3();
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0.2, 3.5, 0), new THREE.Vector3(1.4, 6.8, 0));
    parts.push(paintGeo(new THREE.TubeGeometry(curve, 14, 0.2, 7), '#7a5a3a', 0.6)); top = curve.getPoint(1);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.PlaneGeometry(3.4, 0.9, 12, 2), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v) + 1.7, t = x / 3.4, y = p.getY(v);
        const w = y * Math.sin(Math.PI * Math.min(0.98, t * 0.9 + 0.07)) * (Math.round(t * 12) % 2 ? 0.55 : 1.15);
        p.setXYZ(v, x, Math.sin(t * 2.4) * 0.9 - t * t * 1.5 - Math.abs(w) * 0.35, w);
      }
      g.computeVertexNormals(); g.rotateY(i / 9 * Math.PI * 2 + 0.2); g.translate(top.x, top.y - 0.1, top.z);
      parts.push(paintGeo(g, i % 2 ? '#3f6b22' : '#53822a', 0.35));
    }
    const palm = mergeGeometries(parts), mat = std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    inst(palm, mat, scatter(lowQ ? 120 : 280, 12, 70, treeAt), !lowQ);
    inst(pine(false), mat, scatter(lowQ ? 120 : 350, 50, 250, treeAt));
  }
  const rockGeo = () => {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.65 + fbm(v.x * 2 + v.y, v.z * 2) * 0.8); p.setXYZ(i, v.x, v.y * 0.7, v.z); }
    g.computeVertexNormals();
    return g;
  };
  if (!night) {
    const col = map.theme === 'desert' ? '#a5552f' : snow ? '#8f99a8' : '#77706a';
    inst(paintGeo(rockGeo(), col, 0.5), vmat, scatter(260, 12.5, 180, (x, y, z) => ({ x, y, z, s: 0.3 + rnd() ** 3 * 4.5, ry: rnd() * 6 })), !lowQ);
  }
  if (map.theme === 'desert') {
    const cactus = mergeGeometries([
      paintGeo(new THREE.CapsuleGeometry(0.35, 3.6, 4, 10).translate(0, 2.1, 0), '#4c7a36', 0.3),
      paintGeo(new THREE.CapsuleGeometry(0.22, 0.7, 4, 8).rotateZ(Math.PI / 2).translate(0.65, 2.0, 0), '#4c7a36', 0.3),
      paintGeo(new THREE.CapsuleGeometry(0.22, 1.2, 4, 8).translate(1.1, 2.75, 0), '#558a3c', 0.3),
      paintGeo(new THREE.CapsuleGeometry(0.2, 0.6, 4, 8).rotateZ(Math.PI / 2).translate(-0.55, 2.6, 0), '#4c7a36', 0.3),
      paintGeo(new THREE.CapsuleGeometry(0.2, 0.8, 4, 8).translate(-0.9, 3.15, 0), '#558a3c', 0.3),
    ]);
    inst(cactus, vmat, scatter(190, 13, 120, treeAt), !lowQ);
    inst(paintGeo(new THREE.IcosahedronGeometry(0.6, 1), '#8a7a3a', 0.8), vmat, scatter(600, 11.5, 90, (x, y, z) => ({ x, y: y + 0.2, z, s: 0.4 + rnd(), sy: 0.5 })));
    // katmanlı kızıl kayalıklar
    const mesa = new THREE.CylinderGeometry(0.72, 1, 1, 18, 10), p = mesa.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + (fbm(a * 3, y * 5) - 0.5) * 0.5 + (hash(Math.round(y * 10), 3) - 0.5) * 0.14;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    mesa.computeVertexNormals(); mesa.translate(0, 0.5, 0);
    const mg = mesa.toNonIndexed(), mp = mg.attributes.position, mc = new Float32Array(mp.count * 3);
    const bands = ['#8e3b24', '#b2582f', '#c97a45', '#9d4a2a', '#d59a66'].map(c => new THREE.Color(c));
    for (let i = 0; i < mp.count; i++) { const b = bands[Math.floor(hash(Math.floor(mp.getY(i) * 11), 9) * bands.length)]; mc.set([b.r, b.g, b.b], i * 3); }
    mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
    inst(mg, vmat, scatter(40, 55, 260, (x, y, z, g) => { const w = Math.min(14 + rnd() * 30, g.d - 16); return { x, y: y - 2, z, sx: w, sz: w, sy: 18 + rnd() * 45, ry: rnd() * 6 }; }));
  }
  /* uzak dağlar */
  if (T.mountain) {
    const [base, cap, kind] = T.mountain;
    const parts = [];
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2 + rnd() * 0.2, R = span * 0.55 + rnd() * 160, h = (kind === 1 ? 160 : 80) + rnd() * 110, rad = 130 + rnd() * 130;
      if (map.theme === 'coast' && Math.cos(a) < 0.1) continue;
      const g = new THREE.ConeGeometry(rad, h, 24, 10, true), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v), y = p.getY(v), z = p.getZ(v), t = (y + h / 2) / h;
        const k = 1 + (fbm(x / 40 + i, z / 40 + y / 30) - 0.5) * 0.7;
        p.setXYZ(v, x * k, kind === 2 ? Math.min(y, h * 0.1) : y + (fbm(x / 25, z / 25) - 0.5) * 30 * (1 - t), z * k);
      }
      g.computeVertexNormals();
      const ng = paintGeo(g, base, 0.25), np = ng.attributes.position, nc = ng.attributes.color, cc = new THREE.Color(cap);
      for (let v = 0; v < np.count; v++) if (np.getY(v) > h * (kind === 1 ? 0.02 : 0.05) + (fbm(np.getX(v) / 18, np.getZ(v) / 18) - 0.5) * h * 0.4) nc.setXYZ(v, cc.r, cc.g, cc.b);
      ng.translate(cx + Math.cos(a) * R, h / 2 - 25, cz + Math.sin(a) * R);
      parts.push(ng);
    }
    add(mergeGeometries(parts), std({ vertexColors: true, roughness: 1, envMapIntensity: 0.2, fog: false, color: '#c9d2e0' }), false, false);
  }

  /* gece şehri: binalar, lambalar, ışık havuzları */
  if (night) {
    const winTex = () => tex(128, 256, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const hue = ['#ffd9a0', '#bfe0ff', '#ffefd0', '#8ef0ff'];
      for (let y = 4; y < h; y += 16) { const lit = Math.random(); for (let x = 4; x < w; x += 16) if (Math.random() < 0.2 + lit * 0.45) { g.globalAlpha = 0.35 + Math.random() * 0.65; g.fillStyle = hue[Math.floor(Math.random() * 4)]; g.fillRect(x, y, 10, 9); } }
    });
    const variants = [[14, 26], [18, 44], [22, 70], [12, 18], [26, 34]].map(([w, h]) => {
      const g = new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 24, uv.getY(i) * h / 48);
      const t = winTex();
      return { w, h, g, m: std({ color: '#10121a', roughness: 0.25, metalness: 0.7, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.25 }), list: [] };
    });
    const placed = [];
    scatter(520, 24, 150, (x, y, z, g) => {
      const v = variants[Math.floor(rnd() * variants.length)], r = v.w * 0.75;
      if (g.d < r + 13 || placed.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2)) return 0;
      placed.push({ x, z, r }); v.list.push({ x, y: -0.6, z, ry: Math.round(rnd() * 4) * Math.PI / 2, sy: 0.7 + rnd() * 0.8 }); return 0;
    });
    variants.forEach(v => inst(v.g, v.m, v.list));
    const neon = scatter(70, 16, 26, (x, y, z, g) => ({ x, y: 4 + rnd() * 10, z, ry: Math.atan2(g.d, 1) + rnd(), sx: 1 + rnd() * 3, sy: 0.4 + rnd() * 1.4, color: new THREE.Color(['#ff2bb0', '#18d8ff', '#ffb020', '#7a4cff', '#2bff88'][Math.floor(rnd() * 5)]).multiplyScalar(2.4) }));
    inst(new THREE.BoxGeometry(1, 1, 0.1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), neon);
    const metal = std({ color: '#3a3d46', metalness: 0.8, roughness: 0.4 });
    const pole = mergeGeometries([new THREE.CylinderGeometry(0.09, 0.14, 7.4, 8).translate(0, 3.7, 0), new THREE.BoxGeometry(2.6, 0.1, 0.12).translate(-1.3, 7.35, 0)].map(g => g.toNonIndexed()));
    const poles = [], heads = [], pools = [];
    for (let i = 0, side = 1; i < track.n; i += Math.round(28 / track.ds), side *= -1) {
      const p = track.p[i], o = (WALL + 1.2) * side, x = p.x + p.nx * o, z = p.z + p.nz * o, ry = p.th + (side > 0 ? 0 : Math.PI);
      poles.push({ x, y: p.y, z, ry });
      const hx = p.x + p.nx * (o - 2.5 * side), hz = p.z + p.nz * (o - 2.5 * side);
      heads.push({ x: hx, y: p.y + 7.3, z: hz, ry });
      pools.push({ x: p.x + p.nx * 3.2 * side, y: p.y + 0.09, z: p.z + p.nz * 3.2 * side, ry: p.th });
    }
    inst(pole, metal, poles);
    inst(new THREE.BoxGeometry(0.7, 0.14, 0.34), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(4) }), heads);
    const pt = tex(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, 'rgba(255,205,130,0.55)'); r.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    inst(new THREE.PlaneGeometry(13, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), pools);
  }

  /* reklam panoları ve viraj okları */
  {
    const ads = ['HAYALET OIL', 'ANKA LASTİK', 'POYRAZ TURBO', 'VOLTA ENERJİ', 'ZİRVE SAAT', 'BORA YARIŞ'];
    const mats = ads.map((a, i) => std({ map: tex(512, 128, g => { g.fillStyle = ['#c4161c', '#10151f', '#1565d8', '#f2a900', '#0f7a6c', '#f1f1f1'][i]; g.fillRect(0, 0, 512, 128); g.fillStyle = i === 3 || i === 5 ? '#111' : '#fff'; g.font = 'italic 900 58px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a, 256, 66); }), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: night ? 0.35 : 0 }));
    mats.forEach(m => { m.emissiveMap = m.map; });
    const post = std({ color: '#555a63', metalness: 0.7, roughness: 0.4 });
    for (let i = 0; i < 14; i++) {
      const idx = Math.floor((i + 0.6) / 14 * track.n), p = track.p[idx], side = i % 2 ? 1 : -1, o = (WALL + 3) * side;
      const b = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), mats[i % mats.length]); face.position.y = 2.6; b.add(face);
      const back = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.2, 0.15), post); back.position.set(0, 2.6, -0.1); b.add(back);
      for (const x of [-3, 3]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), post); pl.position.set(x, 0.8, -0.1); b.add(pl); }
      b.position.set(p.x + p.nx * o, p.y - 0.2, p.z + p.nz * o);
      b.rotation.y = Math.atan2(-p.nx * side - p.tx * 0.9, -p.nz * side - p.tz * 0.9);
      scene.add(b);
    }
    const chevron = tex(128, 128, g => { g.fillStyle = '#f2b400'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#14151a'; g.beginPath(); g.moveTo(30, 14); g.lineTo(100, 64); g.lineTo(30, 114); g.lineTo(30, 82); g.lineTo(58, 64); g.lineTo(30, 46); g.fill(); });
    const signs = [];
    for (let i = 0; i < track.n; i += 5) {
      const p = track.p[i];
      if (Math.abs(p.k) < 1 / 90) continue;
      const side = p.k > 0 ? -1 : 1, o = (WALL + 0.9) * side; // viraj dışı
      signs.push({ x: p.x + p.nx * o, y: p.y + 1.45, z: p.z + p.nz * o, ry: p.th + Math.PI + side * 0.9, sx: 1, color: null, flip: side });
    }
    const signMat = new THREE.MeshBasicMaterial({ map: chevron, color: night ? '#ffffff' : '#dddddd' });
    const flipT = chevron.clone(); flipT.repeat.x = -1; flipT.offset.x = 1;
    const signMat2 = signMat.clone(); signMat2.map = flipT;
    inst(new THREE.PlaneGeometry(1.2, 1.2), signMat, signs.filter(s => s.flip < 0).map(s => ({ ...s, ry: s.ry })));
    inst(new THREE.PlaneGeometry(1.2, 1.2), signMat2, signs.filter(s => s.flip > 0));
  }

  /* başlangıç: damalı çizgi, ışıklı kemer, tribünler */
  const startLights = [];
  {
    const p = track.at(0);
    const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.th; scene.add(g);
    const chk = tex(256, 64, c => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#eee'; c.fillRect(x * 16, y * 16, 16, 16); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 2.4), std({ map: chk, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.07; line.receiveShadow = true; g.add(line);
    const steel = std({ color: '#2a2d35', metalness: 0.8, roughness: 0.35 });
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), steel); post.position.set(s * (WALL + 0.9), 3.5, 0); post.castShadow = true; g.add(post); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(WALL * 2 + 2.6, 1.5, 0.5), steel); beam.position.y = 6.6; beam.castShadow = true; g.add(beam);
    const banner = tex(1024, 96, c => { c.fillStyle = '#0d0f15'; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#fff'; c.font = 'italic 900 60px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(map.name.toLocaleUpperCase('tr-TR') + '  •  GRAND PRIX', 512, 50); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) { c.fillRect(i * 16, j * 16, 16, 16); c.fillRect(928 + i * 16, j * 16, 16, 16); } });
    const bm = new THREE.MeshBasicMaterial({ map: banner });
    for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 2, 1.35), bm); f.position.set(0, 6.6, s * 0.27); f.rotation.y = s > 0 ? 0 : Math.PI; g.add(f); }
    for (let i = 0; i < 5; i++) {
      const lm = new THREE.MeshBasicMaterial({ color: '#220506' });
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), lm); l.position.set((i - 2) * 0.9, 5.55, -0.1); g.add(l); startLights.push(lm);
    }
    // tribünler ve seyirciler
    const crowd = [], stepMat = std({ color: '#6d7079', roughness: 0.8 }), roof = std({ color: '#c4161c', roughness: 0.4, metalness: 0.4 });
    for (const side of [-1, 1]) {
      if (side < 0 && map.theme === 'coast') continue;
      for (let row = 0; row < 6; row++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6 + row * 0.6, 44), stepMat); s.position.set(side * (WALL + 6 + row * 1.2), (0.6 + row * 0.6) / 2 - 0.4, 6); s.castShadow = s.receiveShadow = true; g.add(s);
        for (let k = 0; k < 66; k++) if (rnd() < 0.82) {
          const lz = 6 - 21.5 + k * 0.66, lx = side * (WALL + 6 + row * 1.2);
          const cs = Math.cos(p.th), sn = Math.sin(p.th);
          crowd.push({ x: p.x + lx * cs + lz * sn, y: p.y + row * 0.6 + 0.6, z: p.z - lx * sn + lz * cs, ry: p.th, sy: 0.85 + rnd() * 0.3, color: new THREE.Color().setHSL(rnd(), 0.6, 0.25 + rnd() * 0.45) });
        }
      }
      const r = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 45), roof); r.position.set(side * (WALL + 9), 7.2, 6); r.rotation.z = side * 0.1; r.castShadow = true; g.add(r);
      for (const z of [-15, 6, 27]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.25, 7.6, 0.25), steel); c.position.set(side * (WALL + 13.4), 3.4, z); g.add(c); }
    }
    inst(mergeGeometries([new THREE.CapsuleGeometry(0.2, 0.35, 3, 8).translate(0, 0.35, 0), new THREE.SphereGeometry(0.15, 8, 6).translate(0, 0.88, 0)].map(q => q.toNonIndexed())), std({ roughness: 0.9 }), crowd);
  }

  /* hava: yağmur / kar */
  let weather = null;
  if (snow || night) {
    const count = lowQ ? 700 : 2200, box = 50;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pts.set([Math.random() * box, Math.random() * 25, Math.random() * box], i * 3);
    let obj;
    if (snow) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts.slice(), 3));
      const dot = tex(32, 32, c => { const r = c.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); });
      obj = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 0.14, transparent: true, depthWrite: false }));
    } else {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
      obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fb8e8', transparent: true, opacity: 0.32, depthWrite: false }));
    }
    obj.frustumCulled = false; scene.add(obj);
    let time = 0;
    const mod = (v, m) => ((v % m) + m) % m;
    weather = (dt, cam) => {
      time += dt;
      const a = obj.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const bx = pts[i * 3], by = pts[i * 3 + 1], bz = pts[i * 3 + 2];
        const x = cam.x - box / 2 + mod(bx - cam.x + (snow ? Math.sin(time + i) * 0.8 : 0), box);
        const y = cam.y - 8 + mod(by - time * (snow ? 2.2 : 26) - cam.y, 25);
        const z = cam.z - box / 2 + mod(bz - cam.z, box);
        if (snow) a.setXYZ(i, x, y, z); else { a.setXYZ(i * 2, x, y, z); a.setXYZ(i * 2 + 1, x + 0.04, y + 0.75, z); }
      }
      a.needsUpdate = true;
    };
  }

  renderer.toneMappingExposure = T.exposure;
  return {
    scene, track, night, theme: map.theme, grip: map.gripMul, startLights,
    update(dt, cam, focus) {
      sky.position.copy(cam);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 120);
      if (water) { water.userData.n.offset.x += dt * 0.012; water.userData.n.offset.y += dt * 0.007; }
      weather?.(dt, cam);
    },
    dispose() {
      const seen = new Set();
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? [].concat(o.material) : [];
        for (const m of ms) if (!seen.has(m) && !o.userData.shared) { seen.add(m); for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap']) m[k]?.dispose(); m.dispose(); }
        if (o.isInstancedMesh) o.dispose();
      });
      env.dispose();
    },
  };
}
