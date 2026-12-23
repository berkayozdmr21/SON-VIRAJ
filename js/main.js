// Menüler, garaj, mobil kontroller ve ana döngü.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CARS, MAPS, DIFFICULTIES, UPGRADES, COLORS, FINISHES, RIMS, RIM_COLORS, SPOILERS, NEONS, PRICES, upgradeCost, buildSpec, prizeFor, fmt } from './data.js';
import { save, persist, resetSave, newCar, connectCloud } from './save.js';
import { buildCar, disposeCar } from './cars.js';
import { Track } from './track.js';
import { Race, timeText } from './race.js';
import { unlockAudio, setSound, sfx, hush, stopRaceAudio } from './audio.js';
import { Drive, DELIVERY, POLICE, PARK_LEVELS } from './drive.js';
import { Workshop } from './workshop.js';
import { care, DRIVE_LIMIT, RACE_NEED, repairPrice, fullTankPrice, charge, isElectric } from './care.js';
import { setAction, runAction } from './hud.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/* ---------- çizici ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
let composer = null, bloom = null, renderPass = null;

function setupPipeline() {
  const q = save.settings.quality;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'yuksek' ? 2 : q === 'orta' ? 1.4 : 1));
  renderer.setSize(innerWidth, innerHeight, false);
  composer?.renderTarget1.dispose(); composer?.renderTarget2.dispose(); bloom?.dispose();
  composer = null; bloom = null;
  if (q !== 'dusuk') {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q === 'yuksek' ? 4 : 2 }));
    renderPass = new RenderPass(showScene, showCam);
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.5, 1.05);
    composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());
  }
}
function draw(scene, camera, strength) {
  if (!composer) { renderer.render(scene, camera); return; }
  renderPass.scene = scene; renderPass.camera = camera; bloom.strength = strength;
  composer.render();
}
// yalnızca sürüş ya da atölye yarıda kalıyorsa kaydet: boşta duran eski bir sekme buluttaki kaydı ezmesin
addEventListener('pagehide', () => { if (race || shop) persist(); });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(innerWidth, innerHeight);
});

/* ---------- galeri (garaj) sahnesi ---------- */
const showScene = new THREE.Scene();
showScene.background = new THREE.Color('#07090e');
showScene.fog = new THREE.Fog('#07090e', 14, 34);
const showCam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
{
  const env = new THREE.Scene();
  env.background = new THREE.Color('#11141c');
  const panel = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panel('#ffffff', 2.2, 0, 9, 0, 10, 4);
  for (const s of [-1, 1]) { panel('#ffffff', 2.2, s * 9, 3, 0, 9, 1.1); panel('#8fbcff', 1.6, s * 6, 2, -8, 1, 5); panel('#ffb27a', 1.4, s * 6, 2, 8, 1, 5); }
  const pm = new THREE.PMREMGenerator(renderer);
  showScene.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: '#0b0d12', metalness: 0.45, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; showScene.add(floor);
  for (const [r, c, i] of [[3.5, '#29d3ff', 1.8], [6.5, '#ff2d55', 1.0]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.035, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008; showScene.add(ring);
  }
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, tube = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.4, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color('#bcd4ff').multiplyScalar(1.6) }));
    tube.position.set(Math.cos(a) * 12, 1.8, Math.sin(a) * 12); showScene.add(tube);
  }
  const key = new THREE.SpotLight('#ffffff', 90, 30, 0.7, 0.8, 1.8); key.position.set(3, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; showScene.add(key);
  const rim = new THREE.SpotLight('#6aa8ff', 90, 30, 0.8, 0.8, 1.8); rim.position.set(-6, 4, -5); showScene.add(rim);
  showScene.add(new THREE.HemisphereLight('#aab8d8', '#101014', 0.6));
}
let showCar = null, showAngle = 0.7, dragX = null, spin = 0.25;
let viewIndex = 0;
function refreshShowCar(index = viewIndex) {
  viewIndex = index;
  const car = CARS[index];
  if (showCar) disposeCar(showCar);
  showCar = buildCar(car, save.cars[car.id]?.look || {});
  showScene.add(showCar.group);
}
$('view').addEventListener('pointerdown', e => { dragX = e.clientX; spin = 0; race?.startCountdown(); });
addEventListener('pointerup', () => { if (dragX !== null) spin = 0.25; dragX = null; });
addEventListener('pointermove', e => { if (dragX !== null) { showAngle += (e.clientX - dragX) * 0.008; dragX = e.clientX; } });

/* ---------- ekranlar ---------- */
let screen = 'menu', race = null, paused = false, tab = 'up';
function show(name) {
  screen = name;
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== name;
  $('hud').hidden = name !== 'race';
  if (name === 'menu') { refreshShowCar(CARS.findIndex(c => c.id === save.selected)); }
  if (name === 'garage') renderGarage();
  if (name === 'select') renderSelect();
  if (name === 'settings') renderSettings();
  if (name === 'modes') renderModes();
  if (name === 'setup') renderSetup();
  updateMoney();
}
function updateMoney() {
  for (const e of document.querySelectorAll('.money')) e.textContent = fmt(save.money);
  const car = CARS.find(c => c.id === save.selected);
  $('menuCar').textContent = car.name + ' • ' + car.cls;
  $('menuStats').textContent = save.races ? `${save.races} yarış • ${save.wins} birincilik` : 'Kariyerin şimdi başlıyor';
}
let toastT = 0;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
function pay(cost) {
  if (save.money < cost) { sfx.deny(); toast(`Yetersiz bakiye: ${fmt(cost - save.money)} daha kazanmalısın`); return false; }
  save.money -= cost; sfx.cash(); return true;
}

/* ---------- garaj ---------- */
function statBar(label, value, max, preview, text) {
  const row = el('div', 'stat'); row.append(el('span', '', label));
  const bar = el('div', 'bar'), fill = el('i'); fill.style.width = Math.min(100, value / max * 100) + '%'; bar.append(fill);
  row.append(bar, el('b', '', text));
  return row;
}
function renderGarage() {
  const car = CARS[viewIndex], mine = save.cars[car.id], spec = buildSpec(car, mine?.up || {});
  $('gName').textContent = car.name;
  $('gClass').textContent = `${car.cls} • ${car.drive} • ${car.cyl ? (car.cyl < 8 ? car.cyl + ' silindir' : 'V' + car.cyl) : 'elektrik'} • ${viewIndex + 1}/${CARS.length}`;
  const hp = Math.round(spec.power / 735.5), t100 = Math.max(1.9, 27.8 / Math.min(spec.grip * 9.81 * (car.drive === 'AWD' ? 0.95 : 0.65), spec.power * 0.8 / spec.mass / 14));
  const st = $('gStats'); st.textContent = '';
  st.append(
    statBar('Güç', spec.power / 1000, 1400, 0, hp + ' HP'),
    statBar('Son hız', spec.vmax * 3.6, 470, 0, Math.round(spec.vmax * 3.6) + ' km/s'),
    statBar('0-100', 13 - t100, 11.5, 0, t100.toFixed(1) + ' sn'),
    statBar('Yol tutuş', spec.grip - 0.6, 1.6, 0, spec.grip.toFixed(2) + ' g'),
    statBar('Ağırlık', spec.mass, 1900, 0, Math.round(spec.mass) + ' kg'),
  );
  const act = $('gAction'); act.textContent = '';
  if (!mine) {
    const b = el('button', 'big' + (save.money < car.price ? ' locked' : ''), `🔒 SATIN AL  ${fmt(car.price)}`);
    b.onclick = () => { if (!pay(car.price)) return; save.cars[car.id] = newCar(); save.selected = car.id; persist(); toast(car.name + ' artık senin!'); renderGarage(); updateMoney(); };
    act.append(b);
  } else {
    const sel = save.selected === car.id;
    const b = el('button', 'big' + (sel ? ' done' : ''), sel ? '✓ SEÇİLİ ARAÇ' : 'BU ARABAYI SEÇ');
    b.onclick = () => { save.selected = car.id; persist(); sfx.click(); renderGarage(); updateMoney(); };
    act.append(b);
  }
  renderCare($('gCare'), car, mine, () => show('garage'));
  const list = $('gList'); list.textContent = '';
  CARS.forEach((c, i) => {
    const b = el('button', 'chip' + (i === viewIndex ? ' on' : '') + (save.cars[c.id] ? '' : ' lock'));
    b.append(el('b', '', c.name), el('small', '', save.cars[c.id] ? (save.selected === c.id ? 'seçili' : 'garajda') : '🔒 ' + fmt(c.price)));
    b.onclick = () => { sfx.click(); refreshShowCar(i); renderGarage(); };
    list.append(b);
    if (i === viewIndex) requestAnimationFrame(() => b.scrollIntoView({ inline: 'center', block: 'nearest' }));
  });
  for (const t of document.querySelectorAll('[data-tab]')) t.classList.toggle('on', t.dataset.tab === tab);
  renderTab(car, mine);
}
function renderTab(car, mine) {
  const box = $('gTab'); box.textContent = '';
  if (!mine) { box.append(el('p', 'note', 'Yükseltme ve boya için önce bu arabayı satın al.')); return; }
  const look = mine.look;
  const changed = () => { persist(); refreshShowCar(); renderGarage(); updateMoney(); };
  if (tab === 'up') {
    for (const u of UPGRADES) {
      const lv = mine.up[u.key] || 0, row = el('div', 'up'), info = el('div');
      info.append(el('b', '', u.name), el('small', '', u.desc));
      const pips = el('div', 'pips'); for (let i = 0; i < u.max; i++) pips.append(el('i', i < lv ? 'on' : ''));
      info.append(pips);
      const cost = upgradeCost(car, u.key, lv + 1);
      const b = el('button', lv >= u.max ? 'done' : save.money < cost ? 'locked' : '', lv >= u.max ? 'TAM' : fmt(cost));
      b.onclick = () => { if (lv >= u.max) return; if (save.money < cost) { pay(cost); return; } fitUpgrade(car, mine, u.key); };
      row.append(info, b); box.append(row);
    }
    return;
  }
  // parası bir kez ödenen görünüm parçaları
  const option = (parent, cls, label, key, price, active, apply, style, job) => {
    const owned = !price || mine.owned.includes(key);
    const b = el('button', cls + (active ? ' on' : ''), label);
    if (style) b.style.cssText = style;
    if (!owned && cls !== 'swatch') b.append(el('small', '', fmt(price)));
    if (!owned && cls === 'swatch') b.classList.add('lock');
    b.title = owned ? '' : fmt(price);
    b.setAttribute('aria-label', (label || key) + (owned ? '' : ' ' + fmt(price)));
    b.onclick = () => {
      if (owned) { sfx.click(); apply(); changed(); return; }
      if (save.money < price) { pay(price); return; }
      if (!job) { pay(price); mine.owned.push(key); apply(); changed(); return; }
      // parayı iş bitince öde
      openShop(car, mine, {}, async w => { await job(w); save.money -= price; mine.owned.push(key); apply(); sfx.cash(); await w.cheer(); }, () => show('garage'));
    };
    parent.append(b);
  };
  const group = title => { box.append(el('h4', '', title)); const g = el('div', 'opts'); box.append(g); return g; };
  if (tab === 'paint') {
    const g = group(`Renk — her yeni renk ${fmt(PRICES.color)}`);
    for (const c of COLORS) option(g, 'swatch', '', 'col' + c, c === car.color ? 0 : PRICES.color, (look.color || car.color) === c, () => { look.color = c; }, 'background:' + c, w => w.paint(c, look.finish || 'metalik'));
    if (!COLORS.includes(car.color)) option(g, 'swatch', '', 'col' + car.color, 0, !look.color || look.color === car.color, () => { delete look.color; }, 'background:' + car.color);
    const f = group('Boya türü');
    for (const x of FINISHES) option(f, 'opt', x.name, 'fin' + x.key, x.price, (look.finish || 'metalik') === x.key, () => { look.finish = x.key; }, '', w => w.paint(look.color || car.color, x.key));
    const s = group('Yarış şeridi');
    option(s, 'opt', 'Yok', 'nostripe', 0, !look.stripe, () => { look.stripe = false; });
    option(s, 'opt', 'Çift şerit', 'stripe', PRICES.stripe, !!look.stripe, () => { look.stripe = true; }, '', w => w.paint(look.color || car.color, look.finish || 'metalik'));
    return;
  }
  const r = group('Jant modeli');
  for (const x of RIMS) option(r, 'opt', x.name, 'rim' + x.key, x.key === car.rim ? 0 : PRICES.rim, (look.rim || car.rim) === x.key, () => { look.rim = x.key; }, '', w => w.wheel({ rim: x.key, text: 'Yeni jantı tak' }));
  const rc = group(`Jant rengi — ${fmt(PRICES.rimColor)}`);
  RIM_COLORS.forEach((c, i) => option(rc, 'swatch', '', 'rc' + c, i ? PRICES.rimColor : 0, (look.rimColor || RIM_COLORS[0]) === c, () => { look.rimColor = c; }, 'background:' + c, w => w.wheel({ rimColor: c, text: 'Boyalı jantı tak' })));
  const sp = group('Rüzgarlık');
  for (const x of SPOILERS) option(sp, 'opt', x.name, 'sp' + x.key, x.price, (look.spoiler || 'std') === x.key, () => { look.spoiler = x.key; }, '', x.key === 'none' ? null : w => w.aero('Rüzgarlık'));
  const n = group(`Neon alt ışık — ${fmt(PRICES.neon)}`);
  for (const c of NEONS) option(n, c ? 'swatch' : 'opt', c ? '' : 'Kapalı', 'neon' + c, c ? PRICES.neon : 0, (look.neon || null) === c, () => { look.neon = c; }, c ? 'background:' + c : '', c ? w => w.neon(c) : null);
}
for (const t of document.querySelectorAll('[data-tab]')) t.onclick = () => { tab = t.dataset.tab; sfx.click(); renderGarage(); };
$('gPrev').onclick = () => { refreshShowCar((viewIndex + CARS.length - 1) % CARS.length); renderGarage(); sfx.click(); };
$('gNext').onclick = () => { refreshShowCar((viewIndex + 1) % CARS.length); renderGarage(); sfx.click(); };

/* ---------- yarış seçimi ---------- */
const outlines = {};
function outline(map) {
  if (outlines[map.key]) return outlines[map.key];
  const p = new Track(map).p, c = el('canvas'); c.width = 200; c.height = 130;
  const xs = p.map(q => q.x), zs = p.map(q => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const s = Math.min(180 / (x1 - x0), 110 / (z1 - z0)), g = c.getContext('2d');
  g.beginPath(); p.forEach((q, i) => { const x = 100 - (q.x - (x0 + x1) / 2) * s, y = 65 - (q.z - (z0 + z1) / 2) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8; g.stroke();
  return (outlines[map.key] = c);
}
function renderSelect() {
  const maps = $('maps'); maps.textContent = '';
  for (const m of MAPS) {
    const b = el('button', 'map ' + m.theme + (save.map === m.key ? ' on' : ''));
    b.append(outline(m), el('b', '', m.name), el('small', '', m.desc), el('em', '', `${m.laps} tur • ödül ×${m.prizeMul}`));
    b.onclick = () => { save.map = m.key; sfx.click(); persist(); renderSelect(); };
    maps.append(b);
  }
  const car = CARS.find(c => c.id === save.selected), map = MAPS.find(m => m.key === save.map);
  const diffs = $('diffs'); diffs.textContent = '';
  for (const d of DIFFICULTIES) {
    const b = el('button', 'diff' + (save.diff === d.key ? ' on' : '')); b.style.setProperty('--c', d.color);
    b.append(el('b', '', d.name), el('small', '', '1. ödülü ' + fmt(prizeFor(d, map, car, 1))));
    b.onclick = () => { save.diff = d.key; sfx.click(); persist(); renderSelect(); };
    diffs.append(b);
  }
  $('selCar').textContent = car.name;
  renderCare($('selCare'), car, save.cars[car.id], () => show('select'), true);
}

/* ---------- atölye ve benzinlik ---------- */
let shop = null;
const selectedCar = () => CARS.find(c => c.id === save.selected);
async function openShop(car, mine, options, task, after) {
  if (shop) return;
  unlockAudio(); care(mine);
  for (const e of document.querySelectorAll('.screen')) e.hidden = true;
  const hudWas = !$('hud').hidden; $('hud').hidden = true;
  $('msg').className = '';
  const w = shop = new Workshop({ env: showScene.environment, car, mine, save, ...options });
  $('shopClose').onclick = () => w.cancel();
  $('shop').hidden = false;
  renderer.toneMappingExposure = 1.05;
  let ok = false;
  try { ok = await w.run(() => task(w)); } catch (err) { console.error(err); toast('Atölyede bir sorun oldu: ' + err.message); }
  persist();
  w.dispose(); shop = null; $('shop').hidden = true;
  $('hud').hidden = !hudWas;
  updateMoney();
  after?.(ok);
}
function refuel(car, mine, after, can = false) {
  openShop(car, mine, { kind: can ? 'garage' : 'station' }, w => w.refuel({ can }), after);
}
function repair(car, mine, after) {
  openShop(car, mine, { hood: true }, async w => {
    const cost = repairPrice(car, mine.damage);
    await w.repair();
    const paid = charge(save, cost);
    toast(paid < cost ? `Parası sonra: ${fmt(paid)} ödendi` : `Tamir tamam: ${fmt(paid)}`);
  }, after);
}
// yükseltmeyi elle tak; parası iş bitince kesilir
function fitUpgrade(car, mine, key) {
  const engine = ['engine', 'turbo', 'nitro'], name = k => UPGRADES.find(u => u.key === k);
  const next = k => (mine.up[k] || 0) + 1;
  openShop(car, mine, { hood: engine.includes(key) }, async w => {
    let chosen = key;
    if (engine.includes(key)) {
      chosen = await w.engineBay(key, engine.map(k => {
        const full = next(k) > name(k).max, cost = full ? 0 : upgradeCost(car, k, next(k));
        return { value: k, label: name(k).name, sub: full ? 'tam' : `seviye ${next(k)} · ${fmt(cost)}`, disabled: full || save.money < cost };
      }));
    } else if (key === 'tires') await w.wheel({ text: 'Yeni lastikleri tak' });
    else if (key === 'brakes') await w.wheel({ brakes: true, text: 'Frenleri yenile' });
    else if (key === 'weight') await w.lighten();
    else await w.aero('Aerodinamik kanat');
    save.money -= upgradeCost(car, chosen, next(chosen));
    mine.up[chosen] = next(chosen);
    sfx.cash(); toast(`${name(chosen).name} seviye ${mine.up[chosen]}`);
    await w.cheer();
  }, () => show('garage'));
}
function renderCare(box, car, mine, back, race = false) {
  box.textContent = '';
  if (!mine) return;
  care(mine);
  const el_ = isElectric(car);
  const fuel = el('span', mine.fuel < (race ? RACE_NEED : 0.25) ? 'bad' : '', `${el_ ? '⚡ Şarj' : '⛽ Benzin'} %${Math.round(mine.fuel * 100)}${race && mine.fuel < RACE_NEED ? ' · yarışı bitirmeye yetmez' : ''}`);
  const fill = el('button', '', el_ ? 'ŞARJ ET' : 'BENZİN DOLDUR'); fill.disabled = mine.fuel > 0.98;
  if (!fill.disabled) fill.textContent += ' ' + fmt(fullTankPrice(car) * (1 - mine.fuel));
  fill.onclick = () => refuel(car, mine, back);
  const dmg = el('span', mine.damage >= DRIVE_LIMIT ? 'bad' : '', `🔧 Hasar %${Math.round(mine.damage)}${mine.damage >= DRIVE_LIMIT ? ' · önce tamir ettir' : ''}`);
  const fix = el('button', '', 'TAMİR ET'); fix.disabled = mine.damage < 1;
  if (!fix.disabled) fix.textContent += ' ' + fmt(repairPrice(car, mine.damage));
  fix.onclick = () => repair(car, mine, back);
  box.append(fuel, fill, dmg, fix);
}

/* ---------- modlar ---------- */
const MODES = [
  { key: 'race', name: 'YARIŞ', desc: '5 haritada botlarla yarış.', pay: 'Para ödüllü', color: '#a3102c' },
  { key: 'free', name: 'SERBEST GEZİNTİ', desc: 'Büyük şehirde ya da yarış haritalarında trafikte gez.', pay: 'Ödülsüz', color: '#1d6f4a' },
  { key: 'park', name: 'PARK', desc: '6 bölümlük park etme görevi.', pay: 'Ödülsüz', color: '#3b3f8f' },
  { key: 'delivery', name: 'ZAMANA KARŞI', desc: 'Süre dolmadan bir yerden bir yere yetiş.', pay: 'Para ödüllü', color: '#9a5a10' },
  { key: 'police', name: 'POLİSTEN KAÇ', desc: 'Gece şehrinde sokak sokak kaç ve saklan.', pay: 'Para ödüllü', color: '#1450a8' },
];
const setup = { mode: 'free', map: 'sehirbuyuk', traffic: 'orta', diff: 'kolay', level: 0 };
function renderModes() {
  const box = $('modeCards'); box.textContent = '';
  for (const m of MODES) {
    const b = el('button', 'mode'); b.style.setProperty('--c', m.color);
    b.append(el('b', '', m.name), el('small', '', m.desc), el('em', '', m.pay));
    b.onclick = () => { sfx.click(); if (m.key === 'race') { show('select'); return; } setup.mode = m.key; if (m.key === 'park') setup.level = Math.min(save.park, PARK_LEVELS.length - 1); show('setup'); };
    box.append(b);
  }
}
function renderSetup() {
  const m = MODES.find(x => x.key === setup.mode), box = $('setupOpts'); box.textContent = '';
  $('setupTitle').textContent = m.name;
  $('setupDesc').textContent = {
    free: 'Benzinlik ve tamirci haritada. İstediğin yerde dur, park et, gez. Trafiğin yoğunluğunu sen seç.',
    park: 'Mavi kutuya arabayı tam oturtup dur. FREN tuşu dururken geri vites yapar. 3 kez çarparsan bölüm biter.',
    delivery: 'Yeşil ışık sütununa süre dolmadan ulaş. Ok sana yolu gösterir.',
    police: 'Polisin görüş alanından çık ve gizlenme çubuğu dolana kadar görünme. Mavi P otoparklarında saklanırsan çok daha hızlı dolar. Yanında durursan yakalanırsın.',
  }[setup.mode];
  const group = (title, items, value, set) => {
    box.append(el('h4', '', title)); const g = el('div', 'opts'); box.append(g);
    for (const it of items) {
      const b = el('button', 'opt' + (it.v === value ? ' on' : '') + (it.color ? ' tint' : ''), it.name);
      if (it.color) b.style.setProperty('--c', it.color);
      if (it.sub) b.append(el('small', '', it.sub));
      b.disabled = !!it.locked;
      b.onclick = () => { sfx.click(); set(it.v); renderSetup(); };
      g.append(b);
    }
  };
  if (setup.mode === 'free') {
    group('Harita', [{ v: 'sehirbuyuk', name: 'Büyük Şehir' }, ...MAPS.map(x => ({ v: x.key, name: x.name }))], setup.map, v => { setup.map = v; });
    group('Trafik', [{ v: 'yok', name: 'Yok' }, { v: 'az', name: 'Az' }, { v: 'orta', name: 'Orta' }, { v: 'cok', name: 'Kalabalık' }], setup.traffic, v => { setup.traffic = v; });
  }
  if (setup.mode === 'park') group('Bölüm', PARK_LEVELS.map((l, i) => ({ v: i, name: `${i + 1}. ${l.name}`, locked: i > save.park })), setup.level, v => { setup.level = v; });
  if (setup.mode === 'delivery') group('Zorluk', Object.entries(DELIVERY).map(([v, d]) => ({ v, name: d.name, color: d.color, sub: fmt(d.prize) })), setup.diff, v => { setup.diff = v; });
  if (setup.mode === 'police') group('Zorluk', Object.entries(POLICE).map(([v, d]) => ({ v, name: d.name, color: d.color, sub: `${d.desc} · ${fmt(d.prize)}` })), setup.diff, v => { setup.diff = v; });
  const car = selectedCar();
  box.append(el('h4', '', 'Araba: ' + car.name));
  renderCare($('setupCare'), car, save.cars[car.id], () => show('setup'));
}

/* ---------- ayarlar ---------- */
function renderSettings() {
  const box = $('setList'); box.textContent = '';
  const s = save.settings;
  const row = (label, options, value, set) => {
    const r = el('div', 'set'); r.append(el('span', '', label)); const g = el('div', 'opts');
    for (const [v, name] of options) { const b = el('button', 'opt' + (v === value ? ' on' : ''), name); b.onclick = () => { set(v); persist(); sfx.click(); renderSettings(); }; g.append(b); }
    r.append(g); box.append(r);
  };
  row('Ses', [[true, 'Açık'], [false, 'Kapalı']], s.sound, v => { s.sound = v; setSound(v); });
  row('Grafik kalitesi', [['dusuk', 'Düşük'], ['orta', 'Orta'], ['yuksek', 'Yüksek']], s.quality, v => { s.quality = v; setupPipeline(); });
  row('Direksiyon', [['buton', 'Ok tuşları'], ['direksiyon', 'Kaydırmalı']], s.control, v => { s.control = v; });
  row('Otomatik gaz', [[true, 'Açık'], [false, 'Kapalı']], s.autoGas, v => { s.autoGas = v; });
  row('Sürüş yardımı', [[true, 'Açık'], [false, 'Kapalı (profesyonel)']], s.assist, v => { s.assist = v; });
  const reset = el('button', 'opt danger', 'Kariyeri sıfırla');
  let armed = false;
  reset.onclick = () => { if (!armed) { armed = true; reset.textContent = 'Emin misin? Tüm para ve arabalar silinir. Tekrar dokun.'; return; } resetSave(); toast('Kariyer sıfırlandı'); show('menu'); };
  box.append(reset);
}

/* ---------- kontroller ---------- */
const keys = {}, touch = { steer: 0, gas: false, brake: false, nitro: false, hand: false };
function holdButton(id, key) {
  const b = $(id);
  const set = v => { touch[key] = v; b.classList.toggle('press', v); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false));
}
holdButton('btnGas', 'gas'); holdButton('btnBrake', 'brake'); holdButton('btnNitro', 'nitro'); holdButton('btnHand', 'hand');
{
  const pad = $('steerPad'), wheel = $('wheel');
  let id = null, start = 0;
  const move = e => {
    if (e.pointerId !== id) return;
    const r = pad.getBoundingClientRect();
    if (save.settings.control === 'buton') touch.steer = e.clientX < r.left + r.width / 2 ? 1 : -1;
    else touch.steer = THREE.MathUtils.clamp((start - e.clientX) / 70, -1, 1);
    paintPad();
  };
  const end = e => { if (e.pointerId !== id) return; id = null; touch.steer = 0; paintPad(); };
  function paintPad() {
    $('arrowL').classList.toggle('press', touch.steer > 0); $('arrowR').classList.toggle('press', touch.steer < 0);
    wheel.style.transform = `rotate(${-touch.steer * 110}deg)`;
  }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; start = e.clientX; pad.setPointerCapture(id); move(e); });
  pad.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);
}
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (screen !== 'race' || !race) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyC') race.nextCamera();
  if (e.code === 'KeyP' || e.code === 'Escape') setPause(!paused);
  if (e.code === 'Enter') race.startCountdown();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden && race && !race.ended) setPause(true); });

let steerSmooth = 0;
function readInput(dt) {
  const i = race.input, s = save.settings;
  const kb = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0);
  const target = kb || touch.steer;
  if (s.control === 'direksiyon' && !kb) steerSmooth = target;
  else {
    const rate = target === 0 || Math.sign(target) !== Math.sign(steerSmooth) ? 7 : 3.6;
    steerSmooth += THREE.MathUtils.clamp(target - steerSmooth, -dt * rate, dt * rate);
  }
  i.steer = steerSmooth;
  i.brake = keys.ArrowDown || keys.KeyS || touch.brake ? 1 : 0;
  i.throttle = keys.ArrowUp || keys.KeyW || touch.gas || (s.autoGas && !(race instanceof Drive) && !i.brake) ? 1 : 0;
  i.nitro = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyN || touch.nitro);
  i.handbrake = !!(keys.Space || touch.hand);
}

/* ---------- yarış ve mod akışı ---------- */
let lastLaunch = null;
function begin(create, after) {
  unlockAudio();
  $('loading').hidden = false;
  setTimeout(() => {
    try {
      endRace();
      race = create();
      race.exposure = renderer.toneMappingExposure;
      paused = false; steerSmooth = 0;
      for (const k in touch) touch[k] = k === 'steer' ? 0 : false;
      const free = race instanceof Drive;
      $('wheel').hidden = save.settings.control !== 'direksiyon';
      $('arrows').hidden = save.settings.control === 'direksiyon';
      $('btnGas').hidden = save.settings.autoGas && !free;
      $('btnBrake').textContent = free ? 'FREN GERİ' : 'FREN';
      $('pause').hidden = true;
      show('race');
      after?.();
    } catch (err) { console.error(err); endRace(); toast('Yüklenemedi: ' + err.message); show('menu'); }
    $('loading').hidden = true;
  }, 60);
}
function startRace() {
  const car = selectedCar(), mine = care(save.cars[car.id]);
  if (mine.damage >= DRIVE_LIMIT) { endRace(); show('select'); sfx.deny(); toast('Araban çok hasarlı: önce tamir ettir'); return; }
  const map = MAPS.find(m => m.key === save.map), diff = DIFFICULTIES.find(d => d.key === save.diff);
  lastLaunch = startRace;
  begin(() => new Race({ renderer, map, diff, car, up: mine.up, look: mine.look, mine, settings: save.settings, onEnd: result => finishRace(result, map, diff, car), onShop: kind => sessionShop(kind) }),
    () => { $('hudBadge').textContent = diff.name; $('hudBadge').style.background = diff.color; });
}
function startDrive(cfg) {
  const car = selectedCar(), mine = care(save.cars[car.id]);
  if ((cfg.mode === 'delivery' || cfg.mode === 'police') && mine.damage >= DRIVE_LIMIT) { endRace(); setup.mode = cfg.mode; show('setup'); sfx.deny(); toast('Araban çok hasarlı: önce tamir ettir'); return; }
  if (cfg.mode === 'park' && mine.damage >= 100) { endRace(); setup.mode = cfg.mode; show('setup'); toast('Önce arabayı tamir ettir'); return; }
  lastLaunch = () => startDrive(cfg);
  begin(() => new Drive({
    renderer, ...cfg, car, mine, settings: save.settings, onEnd: finishDrive, onShop: kind => sessionShop(kind), onToast: toast,
    onPark: level => { save.park = Math.max(save.park, Math.min(PARK_LEVELS.length - 1, level + 1)); persist(); },
  }));
}
// sürüş sırasında benzin al / tamir ettir
function sessionShop(kind) {
  const session = race;
  if (!session || shop) return;
  const car = selectedCar(), mine = save.cars[car.id];
  session.pitting = true; setAction(null); hush();
  const back = ok => {
    if (race !== session || session.ended) return;
    session.pitting = false;
    for (const k in touch) touch[k] = k === 'steer' ? 0 : false;
    show('race');
    if (kind === 'repair' && ok) session.recover();
  };
  if (kind === 'repair') repair(car, mine, back); else refuel(car, mine, back, kind === 'can');
}
function finishDrive(r) {
  const session = race;
  shop?.cancel();
  const prize = r.won && r.prize ? r.prize : 0;
  save.money += prize; persist();
  setTimeout(() => {
    if (race !== session) return;
    hush(); stopRaceAudio();
    const mine = save.cars[save.selected];
    const title = { police: ['KAÇTIN!', 'YAKALANDIN'], delivery: ['ZAMANINDA VARDIN', 'GÖREV BAŞARISIZ'], park: ['PARK TAMAM ' + '★'.repeat(r.stars || 0), 'OLMADI'] }[r.mode];
    $('resTitle').textContent = title[r.won ? 0 : 1];
    $('resTitle').className = r.won ? 'good' : 'bad';
    $('resInfo').textContent = r.reason + (mine.damage >= 1 ? ` · Hasar %${Math.round(mine.damage)}` : '');
    $('resTable').textContent = '';
    $('resPrize').textContent = prize ? '+ ' + fmt(prize) : '';
    if (prize) sfx.cash(); else if (r.won) sfx.win(); else sfx.lose();
    show('results');
  }, 1600);
}
function endRace() {
  if (!race) return;
  race.dispose(); race = null; paused = false;
  persist();
  $('pause').hidden = true;
}
function finishRace(r, map, diff, car) {
  shop?.cancel();
  const prize = r.crashed || r.stranded ? 0 : prizeFor(diff, map, car, r.place);
  save.money += prize; save.races++; if (!r.crashed && !r.stranded && r.place === 1) save.wins++;
  persist();
  hush(); stopRaceAudio();
  $('resTitle').textContent = r.crashed ? 'KAZA! YARIŞI KAYBETTİN' : r.stranded ? 'YOLDA KALDIN' : r.place === 1 ? 'ŞAMPİYON!' : r.place <= 3 ? `${r.place}. SIRA — PODYUM` : `${r.place}. SIRA`;
  $('resTitle').className = r.crashed || r.stranded ? 'bad' : r.place <= 3 ? 'good' : '';
  $('resInfo').textContent = r.crashed ? 'Arabanda ağır hasar var. Garajdan tamir ettirmeden tekrar yarışamazsın.' : r.stranded ? 'Benzinin bitti. Yarıştan önce depoyu doldur ya da yarışta pite gir.' : `Süre ${timeText(r.time)} • En iyi tur ${timeText(r.bestLap)} • En yüksek hız ${r.topSpeed} km/s`;
  const t = $('resTable'); t.textContent = '';
  r.rows.forEach((row, i) => {
    const d = el('div', 'row' + (row.me ? ' me' : ''));
    d.append(el('b', '', row.out ? '—' : String(i + 1)), el('span', '', row.name + (row.car ? ' • ' + row.car : '')), el('span', '', row.dry ? 'BENZİN' : row.out ? 'KAZA' : timeText(row.time)));
    t.append(d);
  });
  const p = $('resPrize');
  let shown = 0;
  p.textContent = prize ? '+ ₺0' : r.crashed || r.stranded ? 'Ödül yok' : 'İlk 3’e gir, para kazan';
  if (prize) {
    sfx.cash();
    const t0 = performance.now();
    const tick = now => { shown = Math.min(prize, prize * (now - t0) / 900); p.textContent = '+ ' + fmt(shown); if (shown < prize) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  show('results');
}
function setPause(v) {
  if (!race || race.ended || shop) return;
  paused = v; $('pause').hidden = !v;
  if (v) hush();
  for (const k in keys) keys[k] = false;
}

/* ---------- düğmeler ---------- */
const nav = (id, fn) => { $(id).onclick = () => { unlockAudio(); setSound(save.settings.sound); sfx.click(); fn(); }; };
nav('mRace', () => show('select'));
nav('mModes', () => show('modes'));
nav('modesBack', () => show('menu'));
nav('setupBack', () => show('modes'));
nav('setupGo', () => startDrive({ mode: setup.mode, mapKey: setup.map, traffic: setup.traffic, diff: setup.diff, level: setup.level }));
nav('btnAct', runAction);
nav('mGarage', () => { tab = 'up'; show('garage'); });
nav('mSettings', () => show('settings'));
nav('gBack', () => show('menu'));
nav('sBack', () => show('menu'));
nav('setBack', () => show('menu'));
nav('sGarage', () => { show('menu'); show('garage'); });
nav('sGo', startRace);
nav('btnCam', () => race?.nextCamera());
nav('btnPause', () => setPause(true));
nav('pResume', () => setPause(false));
nav('pRestart', () => lastLaunch?.());
nav('pQuit', () => { endRace(); show('menu'); });
nav('rAgain', () => lastLaunch?.());
nav('rGarage', () => { endRace(); show('menu'); tab = 'up'; show('garage'); });
nav('rMenu', () => { endRace(); show('menu'); });
nav('full', () => {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  document.documentElement.requestFullscreen?.().then(() => window.screen.orientation?.lock?.('landscape')).catch(() => toast('Bu görünümde tam ekran açılamıyor'));
});

/* ---------- döngü ---------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (shop) {
    // süreli modlarda ve yarışta dünya akmaya devam eder
    if (race && race.pitting && !race.ended && (race instanceof Race || race.live)) race.update(dt);
    shop.update(dt);
    renderer.toneMappingExposure = 1.05;
    draw(shop.scene, shop.camera, 0.12);
  } else if (race) {
    if (race.world) renderer.toneMappingExposure = race.exposure ?? (race.exposure = renderer.toneMappingExposure);
    if (!paused) {
      if (!race.ended) { readInput(dt); race.update(dt); }
      else { race.stateT += dt; race.updateCamera(dt); race.fx.update(dt * 0.6, renderer.domElement.height, race.camera.fov); race.world.update(dt, race.camera.position, race.player.model.group.position, race.camera); }
    }
    draw(race.scene, race.camera, race.world.night ? 0.55 : 0.18);
  } else {
    showAngle += spin * dt;
    const aspect = innerWidth / innerHeight;
    const dist = (aspect < 1 ? 7.4 + (1 - aspect) * 6 : 7.4) * (screen === 'garage' ? 1.18 : 1);
    showCam.aspect = aspect;
    // menü panelleri arabayı kapatmasın diye görüntüyü kaydır
    const panel = screen === 'garage' && aspect > 1.15;
    if (panel) showCam.setViewOffset(innerWidth, innerHeight, innerWidth * 0.02, -innerHeight * 0.04, innerWidth, innerHeight);
    else if (screen === 'garage') showCam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.06, innerWidth, innerHeight);
    else if (aspect < 1) showCam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.12, innerWidth, innerHeight);
    else if (aspect > 1.15) showCam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.14, 0, innerWidth, innerHeight);
    else showCam.clearViewOffset();
    showCam.position.set(Math.sin(0.6) * dist, 2.1, Math.cos(0.6) * dist);
    showCam.lookAt(0, 0.55, 0);
    showCam.updateProjectionMatrix();
    if (showCar) showCar.group.rotation.y = showAngle;
    renderer.toneMappingExposure = 1.05;
    draw(showScene, showCam, 0.12);
  }
}

setupPipeline();
setSound(save.settings.sound);
show('menu');
$('loading').hidden = true;
requestAnimationFrame(frame);
connectCloud(() => { if (!race && !shop) { setSound(save.settings.sound); setupPipeline(); show(screen === 'results' ? 'menu' : screen); } });
