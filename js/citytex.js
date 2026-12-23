// Şehrin yordamsal dokuları: asfalt, yol çizgileri, kaldırım, cephe, vitrin, yaprak.
import * as THREE from 'three';

const R = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const gray = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

export function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
export function toTex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function tex(w, h, draw, repeat = true) { const [c, g] = canvas(w, h); draw(g, w, h); return toTex(c, true, repeat); }

// yükseklik resminden kabartma dokusu
export function normalFrom(c, strength) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
  const [out, g] = canvas(w, h), img = g.createImageData(w, h), d = img.data;
  const at = (x, y) => src[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTex(out, false);
}

// kenardan taşan şekiller karşı kenardan devam etsin
const wrapped = (w, h, x, y, r, draw) => {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r) draw(x + ox, y + oy);
};
function blotches(g, w, h, n, rMin, rMax, color, alpha) {
  for (let i = 0; i < n; i++) {
    const x = R(0, w), y = R(0, h), r = R(rMin, rMax), a = R(alpha * 0.3, alpha);
    wrapped(w, h, x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, `rgba(${color},${a})`); gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
}
function grain(g, w, h, spread, sparkle = 0.012) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let n = (Math.random() - 0.5) * spread;
    const r = Math.random();
    if (r < sparkle) n += 38; else if (r < sparkle * 2) n -= 30;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}
function crack(g, x, y, len, width, color) {
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y);
  let a = R(0, 7);
  for (let s = 0; s < len; s += 9) { a += R(-0.7, 0.7); x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
  g.stroke();
}
function manhole(g, x, y, r) {
  g.fillStyle = gray(30, 0.8); g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.fill();
  g.fillStyle = '#4a4744'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.strokeStyle = gray(25, 0.9); g.lineWidth = 3;
  for (const k of [0.75, 0.45]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
  for (let a = 0; a < 7; a += 0.52) { g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke(); }
}
function asphaltBase(g, w, h) {
  g.fillStyle = '#4c4d51'; g.fillRect(0, 0, w, h);
  blotches(g, w, h, 70, 40, 200, '20,20,24', 0.2);
  blotches(g, w, h, 50, 30, 160, '150,148,142', 0.11);
  grain(g, w, h, 34, 0.02);
}
// boya: aşınmış görünsün diye ayrı katmanda çizilip delik delik yapılır
function worn(g, w, h, draw) {
  const [c, p] = canvas(w, h);
  draw(p);
  p.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < w * h / 130; i++) { p.fillStyle = gray(0, R(0.2, 0.9)); p.fillRect(R(0, w), R(0, h), R(1, 3), R(1, 4)); }
  blotches(p, w, h, 40, 10, 60, '0,0,0', 0.55);
  g.drawImage(c, 0, 0);
}
const PX = 64; // yol dokusunda metre başına piksel
const U = u => (u + 8) * PX;

function roadSurface(g, w, h) {
  asphaltBase(g, w, h);
  // tekerlek izleri ve şerit ortasındaki yağ
  const band = (u, half, rgba) => {
    const gr = g.createLinearGradient(U(u - half), 0, U(u + half), 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, rgba); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(U(u - half), 0, half * 2 * PX, h);
  };
  for (const s of [-1, 1]) {
    for (const o of [-0.8, 0.8]) band(s * 3 + o, 0.55, 'rgba(8,8,10,0.3)');
    band(s * 3, 0.3, 'rgba(10,8,6,0.2)');
    // park şeridi biraz farklı tonda, kenarda toz ve oluk
    g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(U(s > 0 ? 5.7 : -7.75), 0, 2.05 * PX, h);
    band(s * 7.6, 0.55, 'rgba(120,108,88,0.35)');
    g.fillStyle = '#77756f'; g.fillRect(U(s > 0 ? 7.7 : -8), 0, 0.3 * PX, h);
    g.fillStyle = gray(30, 0.7); for (let y = 0; y < h; y += 128) g.fillRect(U(s > 0 ? 7.7 : -8), y, 0.3 * PX, 3);
  }
}
function roadDamage(g, w, h) {
  for (let i = 0; i < 3; i++) { const x = R(100, w - 300), y = R(80, h - 260), a = R(90, 220), b = R(80, 180); g.fillStyle = gray(24, 0.2); g.fillRect(x, y, a, b); g.strokeStyle = gray(14, 0.4); g.lineWidth = 2; g.strokeRect(x, y, a, b); }
  for (let i = 0; i < 9; i++) crack(g, R(60, w - 60), R(60, h - 60), R(60, 220), R(1, 2.2), gray(12, 0.75));
  for (let i = 0; i < 4; i++) crack(g, R(80, w - 80), R(80, h - 80), R(60, 150), R(2.5, 4), gray(20, 0.45));
  manhole(g, U(-3), R(150, h - 150), 24);
  blotches(g, w, h, 14, 8, 28, '5,4,3', 0.55);
}
function roadHeight() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = gray(128); g.fillRect(0, 0, 512, 512); grain(g, 512, 512, 110, 0.03);
  for (let i = 0; i < 12; i++) crack(g, R(30, 480), R(30, 480), R(40, 160), 2, gray(30));
  return c;
}
export function roadTextures() {
  const paint = '#dcdbd2';
  const mid = tex(1024, 1024, (g, w, h) => {
    roadSurface(g, w, h); roadDamage(g, w, h);
    worn(g, w, h, p => {
      p.fillStyle = paint;
      for (const u of [-0.17, 0.08]) p.fillRect(U(u), 0, 0.09 * PX, h);
      for (const s of [-1, 1]) {
        p.fillRect(U(s * 5.65) - 4, 0, 8, h);
        for (let y = 0; y < h; y += h / 3) p.fillRect(U(s > 0 ? 5.65 : -7.1), y + 60, 1.45 * PX, 7);
      }
    });
  });
  // kavşak girişi: yaya geçidi (yukarıda) ve gelen şeridin dur çizgisi (sağ yarı)
  const cross = tex(1024, 512, (g, w, h) => {
    roadSurface(g, w, h);
    for (let i = 0; i < 4; i++) crack(g, R(60, w - 60), R(60, h - 60), R(60, 200), R(1, 2), gray(12, 0.7));
    blotches(g, w, h, 8, 10, 30, '5,4,3', 0.5);
    worn(g, w, h, p => {
      p.fillStyle = paint;
      for (let u = -7.35; u < 7.2; u += 1.05) p.fillRect(U(u), 0.55 * PX, 0.55 * PX, 3.1 * PX);
      p.fillRect(U(0.12), 4.4 * PX, 5.55 * PX, 0.4 * PX);
      for (const u of [-0.17, 0.08]) p.fillRect(U(u), 4.8 * PX, 0.09 * PX, h);
      for (const s of [-1, 1]) p.fillRect(U(s * 5.65) - 4, 4.8 * PX, 8, h);
      // düz-sağ oku
      p.save(); p.translate(U(3), 7.4 * PX); p.fillRect(-5, -80, 10, 110); p.beginPath(); p.moveTo(-24, -76); p.lineTo(0, -128); p.lineTo(24, -76); p.fill(); p.restore();
    });
  }, false);
  const inter = tex(1024, 1024, (g, w, h) => {
    asphaltBase(g, w, h);
    g.lineWidth = 26; g.strokeStyle = 'rgba(8,8,10,0.11)';
    for (const [cx, cy, a] of [[0, 0, 0], [w, 0, Math.PI / 2], [w, h, Math.PI], [0, h, Math.PI * 1.5]]) for (const r of [320, 420, 720, 800]) { g.beginPath(); g.arc(cx, cy, r, a, a + Math.PI / 2); g.stroke(); }
    for (let i = 0; i < 12; i++) crack(g, R(60, w - 60), R(60, h - 60), R(60, 240), R(1.2, 3), gray(12, 0.7));
    manhole(g, R(280, 440), R(280, 440), 28); manhole(g, R(580, 760), R(580, 760), 24);
    blotches(g, w, h, 20, 10, 40, '5,4,3', 0.45);
  }, false);
  const normal = normalFrom(roadHeight(), 1.6);
  return { mid, cross, inter, normal };
}
export function puddleMap() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = gray(150); g.fillRect(0, 0, 256, 256);
  blotches(g, 256, 256, 34, 18, 60, '15,15,15', 0.95);
  blotches(g, 256, 256, 20, 10, 40, '255,255,255', 0.6);
  return toTex(c, false);
}
export function plainAsphalt() {
  return tex(512, 512, (g, w, h) => {
    asphaltBase(g, w, h);
    for (let i = 0; i < 6; i++) crack(g, R(30, 480), R(30, 480), R(40, 150), 1.4, gray(12, 0.6));
    blotches(g, w, h, 10, 6, 24, '5,4,3', 0.5);
  });
}

/* ---------- yaya alanları ---------- */
function slabs(size, cols, rows, colors, joint, bond = 0) {
  const [c, g] = canvas(size, size), [hc, hg] = canvas(size, size);
  g.fillStyle = joint; g.fillRect(0, 0, size, size);
  hg.fillStyle = gray(40); hg.fillRect(0, 0, size, size);
  const w = size / cols, h = size / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const ox = x * w + (y % 2) * w * bond, col = pick(colors), z = R(140, 175);
    for (const dx of [0, -size]) {
      g.fillStyle = col; g.fillRect(ox + dx + 1.5, y * h + 1.5, w - 3, h - 3);
      hg.fillStyle = gray(z); hg.fillRect(ox + dx + 2, y * h + 2, w - 4, h - 4);
    }
  }
  return { c, g, hc };
}
function groundPair(s, spread, dirt) {
  blotches(s.g, s.c.width, s.c.height, dirt, 10, 80, '45,38,30', 0.22);
  grain(s.g, s.c.width, s.c.height, spread);
  return { map: toTex(s.c), normal: normalFrom(s.hc, 2.2) };
}
export const sidewalkTex = () => groundPair(slabs(512, 10, 10, ['#a9a6a0', '#a19e98', '#b1aea7', '#9a968f'], '#6c6a66'), 22, 40);
export const paverTex = () => groundPair(slabs(512, 10, 20, ['#8f6258', '#9a6b5c', '#85807a', '#938d85', '#7d5a54'], '#4d4a46', 0.5), 24, 40);
export function concreteTex() {
  const s = slabs(512, 2, 2, ['#8c8d8b', '#939491', '#878885'], '#55565a');
  for (let i = 0; i < 5; i++) crack(s.g, R(40, 470), R(40, 470), R(30, 120), 1.2, gray(60, 0.7));
  blotches(s.g, 512, 512, 10, 8, 40, '20,18,14', 0.22);
  return groundPair(s, 20, 20);
}
export function grassTex() {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = '#56702f'; g.fillRect(0, 0, w, h);
    blotches(g, w, h, 60, 20, 90, '30,52,16', 0.5);
    blotches(g, w, h, 30, 16, 70, '150,140,70', 0.32);
    g.lineWidth = 1.3;
    for (let i = 0; i < 9000; i++) {
      const x = R(0, w), y = R(0, h);
      g.strokeStyle = `hsl(${R(70, 105)},${R(35, 60)}%,${R(18, 44)}%)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-4, 4), y - R(3, 9)); g.stroke();
    }
  });
}

/* ---------- bina cepheleri (512 px = 12 m: 4 kat, 4 bölme) ---------- */
function layers(w, h) {
  const [cc, c] = canvas(w, h), [mc, m] = canvas(w, h), [hc, z] = canvas(w, h), [ec, e] = canvas(w, h);
  e.fillStyle = '#000'; e.fillRect(0, 0, w, h);
  // o: c renk, r pürüz, met metallik, z yükseklik
  const rect = (x, y, rw, rh, o) => {
    if (o.c) { c.fillStyle = o.c; c.fillRect(x, y, rw, rh); }
    if (o.r !== undefined) { m.fillStyle = `rgb(0,${o.r * 255 | 0},${(o.met || 0) * 255 | 0})`; m.fillRect(x, y, rw, rh); }
    if (o.z !== undefined) { z.fillStyle = gray(o.z); z.fillRect(x, y, rw, rh); }
  };
  return { rect, c, e, cc, mc, hc, ec };
}
function glassPane(L, x, y, w, h, tint, night) {
  L.rect(x, y, w, h, { c: tint, r: 0.06, met: 0.9, z: 60 });
  const gr = L.c.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)');
  L.c.fillStyle = gr; L.c.fillRect(x, y, w, h);
}
// gece ışığı yanan pencere
function lit(L, x, y, w, h, p = 0.34) {
  if (Math.random() > p) return;
  const col = pick(['255,206,130', '255,224,170', '255,190,110', '190,220,255', '255,238,205']), a = R(0.45, 1);
  const gr = L.e.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},${a * 0.55})`);
  L.e.fillStyle = gr; L.e.fillRect(x, y, w, h);
  L.e.fillStyle = 'rgba(0,0,0,0.55)';
  if (Math.random() < 0.5) L.e.fillRect(x, y, w * R(0.2, 0.45), h);
  if (Math.random() < 0.3) L.e.fillRect(x + w * R(0.4, 0.7), y + h * R(0.45, 0.7), w * 0.25, h);
}
function windowAt(L, x, y, w, h, o = {}) {
  const frame = o.frame || '#e9e6de';
  L.rect(x - 7, y - 7, w + 14, h + 14, { c: frame, r: 0.6, z: 175 });
  glassPane(L, x, y, w, h, pick(['#2b3947', '#33465a', '#26323d', '#3d5266']), o.night);
  lit(L, x, y, w, h, o.litP);
  const curtain = Math.random();
  if (curtain < 0.3) L.rect(x, y, w * R(0.22, 0.45), h, { c: pick(['rgba(214,200,176,.82)', 'rgba(190,196,204,.8)', 'rgba(150,70,60,.8)', 'rgba(224,224,218,.85)']), r: 0.8 });
  else if (curtain < 0.52) { const ph = h * R(0.2, 0.65); L.rect(x, y, w, ph, { c: '#cfccc2', r: 0.7, z: 120 }); for (let yy = y + 4; yy < y + ph; yy += 6) L.rect(x, yy, w, 1.5, { c: '#8f8c84', z: 90 }); L.e.fillStyle = '#000'; L.e.fillRect(x, y, w, ph); }
  for (const [mx, my, mw, mh] of [[x + w / 2 - 2, y, 4, h], [x, y + h * 0.3, w, 3]]) { L.rect(mx, my, mw, mh, { c: frame, r: 0.6, z: 140 }); L.e.fillStyle = '#000'; L.e.fillRect(mx, my, mw, mh); }
}
function sill(L, x, y, w, color) {
  L.rect(x - 12, y, w + 24, 8, { c: color, r: 0.8, z: 235 });
  L.rect(x - 9, y + 8, w + 18, 4, { c: 'rgba(0,0,0,0.35)' });
}
function streaks(L, x, y, w) {
  for (let i = 0; i < 6; i++) { L.c.fillStyle = `rgba(40,32,24,${R(0.04, 0.12)})`; L.c.fillRect(x + R(0, w), y, R(1, 5), R(10, 44)); }
}
function wall(L, color, spread = 16) {
  L.rect(0, 0, 512, 512, { c: color, r: 0.9, z: 130 });
  blotches(L.c, 512, 512, 30, 20, 110, '0,0,0', 0.09);
  blotches(L.c, 512, 512, 24, 20, 90, '255,255,255', 0.08);
  grain(L.c, 512, 512, spread, 0.004);
}
const FACADES = {
  siva(L, color) {
    wall(L, color);
    for (let f = 0; f < 4; f++) {
      const fy = f * 128;
      L.rect(0, fy, 512, 7, { c: 'rgba(255,255,255,0.28)', z: 190 }); L.rect(0, fy + 7, 512, 3, { c: 'rgba(0,0,0,0.25)' });
      for (let b = 0; b < 4; b++) {
        const x = b * 128 + 34, y = fy + 30;
        windowAt(L, x, y, 60, 68); sill(L, x, y + 75, 60, '#d6d1c6'); streaks(L, x, y + 86, 60);
        if (Math.random() < 0.22) { L.rect(x + 40, y + 84, 40, 24, { c: '#dcdedd', r: 0.5, z: 230 }); for (let k = 0; k < 6; k++) L.rect(x + 44, y + 87 + k * 3.5, 24, 1.2, { c: '#6d7073' }); }
      }
    }
  },
  tugla(L, color) {
    L.rect(0, 0, 512, 512, { c: '#b9ada0', r: 0.95, z: 90 });
    const base = new THREE.Color(color), c = new THREE.Color();
    for (let row = 0; row < 64; row++) for (let i = -1; i < 26; i++) {
      c.copy(base).multiplyScalar(R(0.75, 1.18));
      L.rect(i * 20 + (row % 2) * 10, row * 8, 18.4, 6.6, { c: c.getStyle(), z: R(128, 150) });
    }
    blotches(L.c, 512, 512, 24, 30, 120, '0,0,0', 0.16);
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * 128 + 36, y = f * 128 + 30;
      L.rect(x - 14, y - 22, 84, 14, { c: '#d9d0c0', r: 0.85, z: 220 });
      windowAt(L, x, y, 56, 72, { frame: '#f0ede6' }); sill(L, x, y + 79, 56, '#d9d0c0'); streaks(L, x, y + 90, 56);
    }
  },
  cam(L, color) {
    L.rect(0, 0, 512, 512, { c: '#1c232b', r: 0.3, met: 0.8, z: 120 });
    const base = new THREE.Color(color), c = new THREE.Color();
    for (let f = 0; f < 4; f++) for (let b = 0; b < 8; b++) {
      const x = b * 64 + 3, y = f * 128 + 3;
      c.copy(base).multiplyScalar(R(0.8, 1.15));
      glassPane(L, x, y, 58, 94, c.getStyle()); lit(L, x, y, 58, 94, 0.22);
      c.multiplyScalar(0.6); L.rect(x, y + 98, 58, 25, { c: c.getStyle(), r: 0.2, met: 0.85, z: 110 });
    }
    for (let x = 0; x <= 512; x += 64) L.rect(x - 2.5, 0, 5, 512, { c: '#c3c9d0', r: 0.35, met: 0.9, z: 210 });
    for (let y = 0; y <= 512; y += 128) L.rect(0, y - 2.5, 512, 5, { c: '#aab1ba', r: 0.4, met: 0.85, z: 200 });
  },
  balkon(L, color) {
    wall(L, color);
    for (let f = 0; f < 4; f++) {
      const fy = f * 128;
      L.rect(0, fy + 118, 512, 10, { c: '#e4e0d6', r: 0.8, z: 215 }); L.rect(0, fy + 128, 512, 3, { c: 'rgba(0,0,0,0.3)' });
      for (let b = 0; b < 4; b++) {
        const x = b * 128;
        if (b % 2) { windowAt(L, x + 24, fy + 22, 80, 96, { frame: '#f2f0ea', litP: 0.4 }); }
        else { windowAt(L, x + 38, fy + 32, 52, 58); sill(L, x + 38, fy + 97, 52, '#d6d1c6'); streaks(L, x + 38, fy + 106, 50); }
      }
    }
  },
  beton(L, color) {
    wall(L, color, 24);
    for (let x = 0; x <= 512; x += 128) L.rect(x - 1.5, 0, 3, 512, { c: 'rgba(0,0,0,0.3)', z: 80 });
    for (let f = 0; f < 4; f++) {
      const y = f * 128 + 34;
      L.rect(0, y - 8, 512, 8, { c: '#383d44', r: 0.4, met: 0.6, z: 190 });
      for (let b = 0; b < 8; b++) { const x = b * 64 + 2; glassPane(L, x, y, 60, 62, pick(['#2e4152', '#27384a', '#3a4f63'])); lit(L, x, y, 60, 62, 0.28); L.rect(x + 60, y, 4, 62, { c: '#2b2f36', r: 0.4, z: 180 }); }
      L.rect(0, y + 62, 512, 9, { c: '#d3d4d2', r: 0.8, z: 220 }); L.rect(0, y + 71, 512, 4, { c: 'rgba(0,0,0,0.3)' }); streaks(L, R(0, 400), y + 75, 100);
    }
  },
};
export const FACADE_STYLES = [
  ['siva', '#cdb99a'], ['siva', '#c9977a'], ['siva', '#d8d3c7'], ['tugla', '#9c533c'], ['tugla', '#b0704a'],
  ['cam', '#3f6784'], ['cam', '#4a6f68'], ['balkon', '#d9c48f'], ['balkon', '#b9c4bd'], ['balkon', '#cf8f78'], ['beton', '#9b9c99'],
];
export function facadeMaterial(kind, color, night) {
  const L = layers(512, 512);
  FACADES[kind](L, color);
  const mask = toTex(L.mc, false);
  return new THREE.MeshStandardMaterial({
    color: night ? '#8a8ca0' : '#ffffff', map: toTex(L.cc), roughnessMap: mask, metalnessMap: mask, roughness: 1, metalness: 1,
    normalMap: normalFrom(L.hc, 2.4), envMapIntensity: night ? 0.7 : 1.1,
    emissive: night ? '#ffffff' : '#000000', emissiveMap: night ? toTex(L.ec) : null, emissiveIntensity: night ? 1.25 : 0,
  });
}

/* ---------- zemin kat dükkânları: 4 x 2 atlas, her biri 6 x 3.6 m ---------- */
const SHOPS = [['BAKKAL', '#b3261e'], ['ECZANE', '#c8102e'], ['FIRIN', '#8a5a22'], ['BERBER', '#1d3f72'], ['KAFE', '#2f5d43'], ['MARKET', '#d97706'], ['LOKANTA', '#6d1f2c'], ['KİTAPÇI', '#3b3f63']];
export function shopMaterial(night) {
  const L = layers(2048, 616);
  SHOPS.forEach(([name, color], i) => {
    const ox = (i % 4) * 512, oy = Math.floor(i / 4) * 308;
    L.rect(ox, oy, 512, 308, { c: pick(['#6f6a63', '#57534e', '#8a857c']), r: 0.85, z: 170 });
    L.rect(ox + 14, oy + 10, 484, 62, { c: color, r: 0.45, z: 230 });
    L.c.fillStyle = '#fff'; L.c.font = "italic 900 48px 'Barlow Condensed', Arial"; L.c.textAlign = 'center'; L.c.textBaseline = 'middle'; L.c.fillText(name, ox + 256, oy + 43);
    L.e.fillStyle = color; L.e.fillRect(ox + 14, oy + 10, 484, 62);
    L.e.fillStyle = '#fff'; L.e.font = L.c.font; L.e.textAlign = 'center'; L.e.textBaseline = 'middle'; L.e.fillText(name, ox + 256, oy + 43);
    const door = i % 2 ? 350 : 46;
    // vitrin: içerisi, raflar ve mallar
    const vx = ox + (i % 2 ? 26 : 176), vw = 310;
    L.rect(vx - 6, oy + 88, vw + 12, 202, { c: '#20242a', r: 0.4, met: 0.5, z: 190 });
    glassPane(L, vx, oy + 94, vw, 190, '#3a4752');
    const lamp = L.e.createLinearGradient(0, oy + 94, 0, oy + 284); lamp.addColorStop(0, 'rgba(255,220,165,0.75)'); lamp.addColorStop(1, 'rgba(150,100,60,0.3)');
    L.e.fillStyle = lamp; L.e.fillRect(vx, oy + 94, vw, 190);
    for (let row = 0; row < 3; row++) {
      const sy = oy + 140 + row * 52;
      L.c.fillStyle = 'rgba(20,16,12,0.75)'; L.c.fillRect(vx, sy, vw, 6);
      for (let x = vx + 6; x < vx + vw - 26; x += R(18, 34)) { const h = R(12, 34), col = `hsla(${R(0, 360)},${R(25, 60)}%,${R(35, 62)}%,0.85)`; L.c.fillStyle = col; L.c.fillRect(x, sy - h, R(12, 22), h); L.e.fillStyle = 'rgba(30,16,6,0.55)'; L.e.fillRect(x, sy - h, 16, h); }
    }
    for (const x of [vx + vw / 3, vx + vw * 2 / 3]) L.rect(x - 2, oy + 94, 4, 190, { c: '#181b20', z: 200 });
    L.rect(ox + door - 6, oy + 92, 124, 216, { c: '#24282e', r: 0.4, met: 0.5, z: 200 });
    glassPane(L, ox + door + 4, oy + 102, 104, 196, '#2d3843');
    L.e.fillStyle = 'rgba(255,210,140,0.4)'; L.e.fillRect(ox + door + 4, oy + 102, 104, 196);
    L.rect(ox + door + 88, oy + 196, 8, 30, { c: '#d7dbe0', r: 0.2, met: 1, z: 240 });
    L.rect(ox, oy + 290, 512, 18, { c: '#4a4844', r: 0.9, z: 200 });
  });
  grain(L.c, 2048, 616, 12, 0.003);
  const mask = toTex(L.mc, false);
  return new THREE.MeshStandardMaterial({
    map: toTex(L.cc), roughnessMap: mask, metalnessMap: mask, roughness: 1, metalness: 1, normalMap: normalFrom(L.hc, 2),
    emissive: night ? '#ffffff' : '#000000', emissiveMap: night ? toTex(L.ec) : null, emissiveIntensity: night ? 1.1 : 0,
  });
}

/* ---------- küçük dokular ---------- */
export function leafTex(hue) {
  return tex(256, 256, g => {
    g.strokeStyle = '#4a3626'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + R(-90, 90), 128 + R(-90, 90)); g.stroke(); }
    for (let i = 0; i < 420; i++) {
      const a = R(0, 7), r = Math.sqrt(Math.random()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      g.save(); g.translate(x, y); g.rotate(R(0, 7));
      g.fillStyle = `hsl(${hue + R(-12, 12)},${R(38, 58)}%,${R(19, 42)}%)`; g.beginPath(); g.ellipse(0, 0, R(9, 15), R(4, 7), 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(200,220,150,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke();
      g.restore();
    }
  }, false);
}
export function railTex() {
  return tex(256, 64, g => {
    g.fillStyle = '#2b2e34'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 56, 256, 8);
    for (let x = 2; x < 256; x += 16) g.fillRect(x, 0, 4, 64);
  }, true);
}
export function awningTex(color) {
  return tex(128, 32, g => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ece7da' : color; g.fillRect(i * 16, 0, 16, 32); } }, true);
}
export function shutterTex() {
  return tex(256, 192, (g, w, h) => {
    g.fillStyle = '#7c828b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) { g.fillStyle = '#9aa0a9'; g.fillRect(0, y, w, 5); g.fillStyle = '#50555d'; g.fillRect(0, y + 9, w, 3); }
    blotches(g, w, h, 18, 8, 40, '50,30,16', 0.35); grain(g, w, h, 18);
  }, false);
}
export function hazardTex() {
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = '#e0b020'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1c20';
    for (let i = -128; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 32, 128); g.lineTo(i + 160, 0); g.lineTo(i + 128, 0); g.fill(); }
  }, true);
}
export function shadeTex() {
  return tex(16, 64, g => { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 64); }, false);
}
export function glowTex() {
  return tex(128, 128, g => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, 'rgba(255,208,140,0.6)'); r.addColorStop(0.55, 'rgba(255,196,120,0.22)'); r.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, false);
}
export function signTex(text, bg, fg = '#fff', sub = '') {
  return tex(512, 128, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic 900 ${sub ? 58 : 80}px 'Barlow Condensed', Arial`; g.fillText(text, 256, sub ? 48 : 68);
    if (sub) { g.font = "700 34px 'Barlow Condensed', Arial"; g.fillText(sub, 256, 96); }
  }, false);
}
export function priceTex() {
  return tex(256, 384, g => {
    g.fillStyle = '#c4161c'; g.fillRect(0, 0, 256, 384); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = "italic 900 64px 'Barlow Condensed', Arial"; g.fillText('BENZİN', 128, 78);
    g.fillStyle = '#101216'; g.fillRect(18, 108, 220, 252);
    ['95', 'DİZEL', 'LPG'].forEach((n, i) => { g.fillStyle = '#fff'; g.font = "700 38px 'Barlow Condensed', Arial"; g.textAlign = 'left'; g.fillText(n, 34, 172 + i * 76); g.fillStyle = '#ffb020'; g.textAlign = 'right'; g.fillText(['₺₺,9', '₺₺,7', '₺₺,4'][i], 222, 172 + i * 76); });
  }, false);
}
