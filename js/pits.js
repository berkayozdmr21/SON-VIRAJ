// Pist kenarındaki benzinlik ve tamirci cepleri.
import * as THREE from 'three';

// yolun sağ kenarı (d negatif) üzerinde duraklama cebi
export function addPit(scene, track, s, kind) {
  const color = kind === 'fuel' ? '#c4161c' : '#2f9e5a';
  const group = new THREE.Group(); scene.add(group);
  const pos = [], col = new THREE.Color(color);
  for (let k = -14; k < 14; k += 2) {
    const a = track.pos(s + k, -4), b = track.pos(s + k, -8.9), c = track.pos(s + k + 2, -4), d = track.pos(s + k + 2, -8.9);
    for (const p of [a, c, b, b, c, d]) pos.push(p.x, p.y + 0.085, p.z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
  // bariyerin arkasında tente, direk ve tabela
  const p = track.pos(s, -13.5), house = new THREE.Group();
  house.position.set(p.x, p.y, p.z); house.rotation.y = p.a.th;
  const add = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.3 })); m.position.set(x, y, z); m.castShadow = true; house.add(m); };
  add(5, 0.3, 14, '#e9ecef', 1.5, 4.4, 0); add(5.1, 0.14, 14.1, color, 1.5, 4.62, 0);
  for (const z of [-6, 6]) add(0.25, 4.4, 0.25, '#aab0b8', 0, 2.2, z);
  if (kind === 'fuel') for (const z of [-2.5, 2.5]) add(0.7, 1.7, 0.8, '#c4161c', 1.4, 0.85, z);
  else { add(3, 3, 9, '#1d4f91', -0.5, 1.5, 0); add(0.1, 2.4, 3, '#14161c', 1.05, 1.2, 0); }
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 512, 128); x.fillStyle = '#fff'; x.font = "italic 900 84px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kind === 'fuel' ? '⛽ BENZİN' : 'TAMİRCİ', 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  for (const z of [-7.2, 7.2]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    sign.position.set(1.5, 5.4, z); sign.rotation.y = z < 0 ? Math.PI : 0; house.add(sign);
  }
  group.add(house);
  const centre = track.pos(s, -6.5);
  return { s, kind, x: centre.x, z: centre.z, length: track.length };
}
// loc: track.locate sonucu
export function inPit(pit, loc) {
  let ds = loc.s - pit.s; ds -= Math.round(ds / pit.length) * pit.length;
  return Math.abs(ds) < 15 && loc.d < -3.2 && loc.d > -9.6;
}
