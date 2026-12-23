// Pist geometrisi (üç boyutlu kapalı eğri) ve yol üzerindeki konum hesapları.
import * as THREE from 'three';

export const ROAD_HALF = 7;
export const WALL = 9.6;

export class Track {
  constructor(map) {
    this.map = map;
    const curve = new THREE.CatmullRomCurve3(map.pts.map(p => new THREE.Vector3(p[0], p[2], p[1])), true, 'centripetal');
    curve.arcLengthDivisions = 3000;
    const len = curve.getLength(), n = Math.round(len / 2);
    this.length = len; this.n = n; this.ds = len / n;
    const P = [];
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
      const h = Math.hypot(t.x, t.z) || 1;
      P.push({ x: p.x, y: p.y, z: p.z, tx: t.x / h, tz: t.z / h, nx: t.z / h, nz: -t.x / h, slope: t.y / h, th: Math.atan2(t.x, t.z), k: 0 });
    }
    const raw = P.map((p, i) => {
      const a = P[(i - 2 + n) % n], b = P[(i + 2) % n];
      let d = b.th - a.th; d = Math.atan2(Math.sin(d), Math.cos(d));
      return d / (4 * this.ds);
    });
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -4; j <= 4; j++) s += raw[(i + j + n) % n]; P[i].k = s / 9; }
    this.p = P;
  }
  wrap(i) { return ((i % this.n) + this.n) % this.n; }
  wrapS(s) { return ((s % this.length) + this.length) % this.length; }
  at(s) {
    const f = this.wrapS(s) / this.ds, i = Math.floor(f) % this.n, t = f - Math.floor(f);
    const a = this.p[i], b = this.p[(i + 1) % this.n];
    let dth = b.th - a.th; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    return {
      x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
      tx: a.tx + (b.tx - a.tx) * t, tz: a.tz + (b.tz - a.tz) * t, nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t,
      k: a.k + (b.k - a.k) * t, th: a.th + dth * t, slope: a.slope + (b.slope - a.slope) * t, i,
    };
  }
  // Dünya konumundan pist koordinatı: s (ilerleme), d (merkeze uzaklık, sol +)
  locate(x, z, hint = -1) {
    let best = 0, bd = Infinity;
    const test = i => { const q = this.p[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; best = i; } };
    if (hint < 0) for (let i = 0; i < this.n; i++) test(i);
    else for (let j = -25; j <= 25; j++) test(this.wrap(hint + j));
    const q = this.p[best];
    const along = (x - q.x) * q.tx + (z - q.z) * q.tz;
    const s = this.wrapS(best * this.ds + along), a = this.at(s);
    return { i: best, s, d: (x - a.x) * a.nx + (z - a.z) * a.nz, y: a.y, a };
  }
  pos(s, d) { const a = this.at(s); return { x: a.x + a.nx * d, y: a.y, z: a.z + a.nz * d, a }; }
  // Bir aracın yol tutuşuna göre her noktada ulaşılabilecek güvenli hız
  speedProfile(mu, brake, vmax, df, mass) {
    const g = 9.81, v = this.p.map(p => {
      const k = Math.abs(p.k), den = k - (mu * df) / mass;
      return den <= 1e-5 ? vmax : Math.min(vmax, Math.sqrt(mu * g / den));
    });
    for (let pass = 0; pass < 2; pass++) for (let i = this.n - 1; i >= 0; i--) {
      const next = v[(i + 1) % this.n];
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * brake * g * this.ds));
    }
    return v;
  }
}
