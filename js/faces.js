// Ön ve arka yüz çizimleri: her arabanın kendi farı, ızgarası, stop lambası.
// Koordinatlar: u -1..1 (soldan sağa), v 0..1 (tampon altından kaput kenarına).
import * as THREE from 'three';

const W = 1024, H = 384;
// araba sırasıyla [far, ızgara, stop]
const DESIGN = [
  ['tear', 'slot', 'wrap'], ['angle', 'hex', 'c'], ['rect', 'twin', 'slim'], ['rect', 'suv', 'c'], ['tear', 'slot', 'bar'],
  ['quad', 'hex', 'round'], ['rect', 'bars', 'c'], ['quad', 'muscle', 'tri'], ['round', 'slot', 'round'], ['round', 'muscle', 'tri'],
  ['tear', 'hex', 'slim'], ['angle', 'bars', 'round'], ['blade', 'hex', 'slim'], ['angle', 'mouth', 'y'], ['blade', 'mouth', 'y'],
  ['tear', 'mouth', 'bar'], ['cubes', 'mouth', 'bar'], ['blade', 'closed', 'bar'], ['vertical', 'mouth', 'slim'], ['cubes', 'mouth', 'y'],
];

function painter(halfW, height) {
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const color = make(), light = make();
  const g = color.getContext('2d'), e = light.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const unit = ctx => ctx.setTransform(W / 2, 0, 0, -H, W / 2, H);
  const flat = ctx => ctx.setTransform(1, 0, 0, 1, 0, 0);
  // köşeleri yuvarlatılmış çokgen
  const shape = (ctx, pts, soft = 0.22) => {
    unit(ctx); ctx.beginPath();
    const n = pts.length, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = mix(p, pts[(i + n - 1) % n], soft), b = mix(p, pts[(i + 1) % n], soft);
      i ? ctx.lineTo(...a) : ctx.moveTo(...a);
      ctx.quadraticCurveTo(p[0], p[1], ...b);
    }
    ctx.closePath(); flat(ctx);
  };
  const line = (ctx, pts) => { unit(ctx); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); flat(ctx); };
  const oval = (ctx, u, v, r) => { unit(ctx); ctx.beginPath(); ctx.ellipse(u, v, r / halfW, r / height, 0, 0, Math.PI * 2); flat(ctx); };
  const fill = (ctx, style) => { ctx.fillStyle = style; ctx.fill(); };
  const stroke = (ctx, style, width) => { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };
  const grad = (top, bottom, v0, v1) => { const gr = g.createLinearGradient(0, H * (1 - v1), 0, H * (1 - v0)); gr.addColorStop(0, top); gr.addColorStop(1, bottom); return gr; };
  // petekli ızgara dolgusu
  const meshFill = (pts, soft, frame) => {
    shape(g, pts, soft); fill(g, '#030304');
    g.save(); shape(g, pts, soft); g.clip();
    g.strokeStyle = '#262a31'; g.lineWidth = 3;
    const r = 13;
    for (let row = 0, y = 0; y < H + r; y += r * 1.5, row++) for (let x = (row % 2) * r * 0.87; x < W + r; x += r * 1.74) {
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.stroke();
    }
    g.restore();
    if (frame) { shape(g, pts, soft); stroke(g, frame, 7); }
  };
  const drl = (pts, col = '#f4f8ff', width = 10) => { line(g, pts); stroke(g, col, width); line(e, pts); stroke(e, col, width); };
  const projector = (u, v, r) => {
    oval(g, u, v, r); fill(g, '#0b0e13'); stroke(g, '#c3ccd8', 5);
    oval(g, u, v, r * 0.62); fill(g, '#8fa0b4');
    oval(g, u - 0.008, v + 0.018, r * 0.24); fill(g, '#ffffff');
    oval(e, u, v, r * 0.45); fill(e, '#9fb0c8');
  };
  return { g, e, color, light, shape, line, oval, fill, stroke, grad, meshFill, drl, projector };
}

function frontFace(p, head, grille) {
  const { g, shape, fill, stroke, grad, meshFill, drl, projector, oval, line } = p;
  const m = (s, pts) => pts.map(([u, v]) => [u * s, v]);
  const housing = (pts, soft = 0.22) => { shape(g, pts, soft); fill(g, grad('#3b4553', '#07090d', 0.45, 0.9)); stroke(g, '#d5dbe3', 6); };

  if (grille === 'slot') { meshFill([[-0.34, 0.74], [0.34, 0.74], [0.27, 0.58], [-0.27, 0.58]], 0.2, '#aab2bd'); meshFill([[-0.58, 0.4], [0.58, 0.4], [0.48, 0.07], [-0.48, 0.07]], 0.2); }
  if (grille === 'hex') { meshFill([[-0.34, 0.73], [0.34, 0.73], [0.47, 0.46], [0.32, 0.08], [-0.32, 0.08], [-0.47, 0.46]], 0.1, '#8d949e'); }
  if (grille === 'twin') {
    meshFill([[-0.4, 0.78], [0.4, 0.78], [0.3, 0.46], [-0.3, 0.46]], 0.3, '#e3e7ec');
    for (const v of [0.56, 0.66]) { line(g, [[-0.31, v], [0.31, v]]); stroke(g, '#aeb5bf', 6); }
    meshFill([[-0.5, 0.22], [0.5, 0.22], [0.4, 0.06], [-0.4, 0.06]], 0.3);
  }
  if (grille === 'bars' || grille === 'suv') {
    const tall = grille === 'suv', v0 = tall ? 0.3 : 0.22, v1 = tall ? 0.86 : 0.74;
    meshFill([[-0.45, v1], [0.45, v1], [0.38, v0], [-0.38, v0]], 0.14, '#e3e7ec');
    for (let i = 1; i < 5; i++) { const v = v0 + (v1 - v0) * i / 5, w = 0.38 + 0.07 * i / 5; line(g, [[-w + 0.02, v], [w - 0.02, v]]); stroke(g, '#c5ccd5', 8); }
  }
  if (grille === 'muscle') {
    meshFill([[-0.99, 0.86], [0.99, 0.86], [0.95, 0.5], [-0.95, 0.5]], 0.08, '#c9cfd8');
    meshFill([[-0.62, 0.34], [0.62, 0.34], [0.54, 0.07], [-0.54, 0.07]], 0.2);
    line(g, [[-0.5, 0.68], [0.5, 0.68]]); stroke(g, '#dfe4ea', 6);
  }
  if (grille === 'mouth') {
    meshFill([[-0.55, 0.42], [0.55, 0.42], [0.66, 0.06], [-0.66, 0.06]], 0.18);
    for (const s of [1, -1]) { meshFill(m(s, [[0.7, 0.45], [0.97, 0.52], [0.95, 0.08], [0.74, 0.08]]), 0.2); line(g, m(s, [[0.7, 0.24], [0.96, 0.3]])); stroke(g, '#10131a', 12); }
  }
  if (grille === 'closed') {
    shape(g, [[-0.6, 0.3], [0.6, 0.3], [0.5, 0.1], [-0.5, 0.1]], 0.3); fill(g, '#090a0d');
    drl([[-0.4, 0.71], [0.4, 0.71]], '#bfe8ff', 6);
  }
  if (grille !== 'mouth' && grille !== 'muscle' && grille !== 'closed') for (const s of [1, -1]) {
    meshFill(m(s, [[0.66, 0.36], [0.95, 0.42], [0.92, 0.1], [0.7, 0.1]]), 0.3);
    oval(g, 0.8 * s, 0.24, 0.035); fill(g, '#cfd8e4'); stroke(g, '#555d68', 4);
  }

  for (const s of [1, -1]) {
    if (head === 'tear') {
      housing(m(s, [[0.43, 0.7], [0.97, 0.9], [0.99, 0.66], [0.64, 0.55]]));
      projector(0.64 * s, 0.68, 0.045); projector(0.82 * s, 0.73, 0.045);
      drl(m(s, [[0.47, 0.68], [0.66, 0.59], [0.95, 0.67]]));
    } else if (head === 'angle') {
      housing(m(s, [[0.42, 0.74], [0.98, 0.93], [0.9, 0.66], [0.66, 0.6]]), 0.06);
      projector(0.68 * s, 0.73, 0.038); projector(0.82 * s, 0.77, 0.038);
      drl(m(s, [[0.45, 0.73], [0.68, 0.63], [0.89, 0.69], [0.96, 0.89]]));
    } else if (head === 'rect') {
      housing(m(s, [[0.48, 0.85], [0.97, 0.87], [0.96, 0.6], [0.52, 0.58]]), 0.18);
      projector(0.66 * s, 0.72, 0.048); projector(0.84 * s, 0.73, 0.048);
      drl(m(s, [[0.52, 0.83], [0.54, 0.62], [0.93, 0.63]]));
    } else if (head === 'round') {
      projector(0.72 * s, 0.7, 0.105); oval(g, 0.72 * s, 0.7, 0.085); stroke(g, '#f4f8ff', 8); oval(p.e, 0.72 * s, 0.7, 0.085); stroke(p.e, '#f4f8ff', 8);
    } else if (head === 'quad') {
      shape(g, m(s, [[0.48, 0.84], [0.98, 0.86], [0.96, 0.54], [0.5, 0.54]]), 0.2); fill(g, '#06070a');
      projector(0.62 * s, 0.69, 0.065); projector(0.84 * s, 0.7, 0.065);
    } else if (head === 'blade') {
      housing(m(s, [[0.38, 0.77], [0.99, 0.91], [0.99, 0.81], [0.42, 0.69]]), 0.08);
      drl(m(s, [[0.42, 0.74], [0.97, 0.87]]), '#f4f8ff', 12);
      meshFill(m(s, [[0.66, 0.66], [0.96, 0.72], [0.94, 0.52], [0.74, 0.52]]), 0.25);
      projector(0.8 * s, 0.61, 0.035);
    } else if (head === 'vertical') {
      housing(m(s, [[0.76, 0.95], [0.93, 0.95], [0.9, 0.4], [0.79, 0.4]]), 0.3);
      for (let i = 0; i < 3; i++) projector(0.845 * s, 0.83 - i * 0.16, 0.032);
      drl(m(s, [[0.96, 0.92], [0.94, 0.42]]));
    } else {
      housing(m(s, [[0.48, 0.72], [0.97, 0.91], [0.98, 0.69], [0.54, 0.6]]), 0.12);
      for (let i = 0; i < 3; i++) { const u = 0.62 + i * 0.12, v = 0.69 + i * 0.035; drl(m(s, [[u - 0.025, v], [u + 0.025, v + 0.012]]), '#f4f8ff', 20); }
      drl(m(s, [[0.55, 0.62], [0.95, 0.72]]), '#f4f8ff', 6);
    }
  }
  if (grille !== 'muscle' && grille !== 'suv' && grille !== 'bars') { oval(g, 0, 0.85, 0.042); fill(g, '#12151c'); stroke(g, '#e6eaf0', 6); line(g, [[-0.022, 0.83], [0, 0.875], [0.022, 0.83]]); stroke(g, '#e6eaf0', 4); }
  // plaka
  shape(g, [[-0.27, 0.42], [0.27, 0.42], [0.27, 0.27], [-0.27, 0.27]], 0.06); fill(g, '#f2f3f5'); stroke(g, '#20242c', 4);
  g.fillStyle = '#1b4fa8'; g.fillRect(W / 2 * 0.74, H * 0.59, 18, H * 0.13);
  g.fillStyle = '#15171c'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('34 HYL 01', W / 2 + 10, H * 0.657);
}

function rearFace(p, tail) {
  const { g, shape, fill, stroke, grad, drl, oval, line, meshFill } = p;
  const m = (s, pts) => pts.map(([u, v]) => [u * s, v]);
  const red = (pts, soft = 0.2) => { shape(g, pts, soft); fill(g, grad('#8d0b14', '#3a0307', 0.55, 0.9)); stroke(g, '#14070a', 7); p.shape(p.e, pts, soft); p.fill(p.e, '#2a0003'); };
  const led = (pts, width = 11) => drl(pts, '#ff1f2e', width);
  // tampon altı ve difüzör
  shape(g, [[-0.86, 0.3], [0.86, 0.3], [0.7, 0.0], [-0.7, 0.0]], 0.12); fill(g, '#0a0b0e');
  meshFill([[-0.42, 0.25], [0.42, 0.25], [0.36, 0.05], [-0.36, 0.05]], 0.2);
  for (const s of [1, -1]) { line(g, m(s, [[0.62, 0.34], [0.86, 0.35]])); stroke(g, '#a5101a', 10); }
  // plaka yuvası
  shape(g, [[-0.4, 0.66], [0.4, 0.66], [0.36, 0.36], [-0.36, 0.36]], 0.14); fill(g, 'rgba(8,9,12,0.55)');
  if (tail === 'tri' || tail === 'y') { shape(g, [[-0.99, 0.9], [0.99, 0.9], [0.97, 0.67], [-0.97, 0.67]], 0.08); fill(g, '#08090c'); }
  if (tail === 'bar') { red([[-0.99, 0.84], [0.99, 0.84], [0.98, 0.72], [-0.98, 0.72]], 0.08); led([[-0.95, 0.78], [0.95, 0.78]], 8); }
  for (const s of [1, -1]) {
    if (tail === 'wrap') { red(m(s, [[0.55, 0.86], [0.99, 0.92], [0.98, 0.56], [0.66, 0.6]])); led(m(s, [[0.62, 0.81], [0.93, 0.85], [0.92, 0.63]])); }
    if (tail === 'c') { red(m(s, [[0.54, 0.9], [0.99, 0.92], [0.98, 0.54], [0.56, 0.58]]), 0.14); led(m(s, [[0.66, 0.84], [0.92, 0.85], [0.92, 0.63], [0.66, 0.64]]), 14); shape(g, m(s, [[0.62, 0.77], [0.74, 0.77], [0.74, 0.7], [0.62, 0.7]]), 0.2); fill(g, '#e9ecef'); }
    if (tail === 'slim') { red(m(s, [[0.42, 0.83], [0.99, 0.9], [0.99, 0.74], [0.45, 0.73]]), 0.1); led(m(s, [[0.47, 0.78], [0.95, 0.83]]), 9); }
    if (tail === 'bar') { red(m(s, [[0.66, 0.9], [0.99, 0.9], [0.98, 0.64], [0.72, 0.66]])); led(m(s, [[0.78, 0.71], [0.94, 0.72]]), 9); }
    if (tail === 'round') for (const u of [0.6, 0.83]) { oval(g, u * s, 0.74, 0.085); fill(g, '#4d050a'); stroke(g, '#c9cfd8', 5); oval(g, u * s, 0.74, 0.06); stroke(g, '#ff2533', 10); oval(p.e, u * s, 0.74, 0.06); stroke(p.e, '#ff1f2e', 10); oval(g, u * s, 0.74, 0.022); fill(g, '#ff8a8f'); }
    if (tail === 'tri') for (let i = 0; i < 3; i++) { const u = 0.52 + i * 0.15; red(m(s, [[u, 0.87], [u + 0.1, 0.87], [u + 0.09, 0.69], [u - 0.01, 0.69]]), 0.18); led(m(s, [[u + 0.05, 0.84], [u + 0.042, 0.73]]), 9); }
    if (tail === 'y') { led(m(s, [[0.42, 0.78], [0.7, 0.78], [0.96, 0.87]]), 9); led(m(s, [[0.7, 0.78], [0.94, 0.71]]), 9); }
  }
  oval(g, 0, 0.8, 0.038); fill(g, '#12151c'); stroke(g, '#e6eaf0', 6);
}

const cache = new Map();
function toTexture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function faceTextures(car, front, halfW, height) {
  const key = car.id + (front ? 'f' : 'r');
  if (!cache.has(key)) {
    const p = painter(halfW, height), d = DESIGN[car.index];
    if (front) frontFace(p, d[0], d[1]); else rearFace(p, d[2]);
    cache.set(key, { map: toTexture(p.color), light: toTexture(p.light) });
  }
  return cache.get(key);
}
