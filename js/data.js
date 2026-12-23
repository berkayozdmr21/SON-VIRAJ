// Oyunun bütün sabit verileri: arabalar, haritalar, zorluklar, yükseltmeler.

// [ad, sınıf, kasa, fiyat, kW, kg, son hız km/h, yol tutuş, çekiş, silindir, renk, jant]
const RAW = [
  ['Anka 1.4', 'Şehir', 'hatch', 0, 80, 1100, 178, 1.02, 'FWD', 4, '#b9bec6', 'five'],
  ['Poyraz Sport', 'Sıcak Hatch', 'hatch', 12000, 125, 1180, 208, 1.09, 'FWD', 4, '#c4161c', 'multi'],
  ['Bora 2.0', 'Sedan', 'sedan', 24000, 145, 1420, 222, 1.09, 'RWD', 4, '#17325c', 'multi'],
  ['Toros 4x4', 'SUV', 'suv', 36000, 195, 1850, 218, 1.08, 'AWD', 6, '#2f4a33', 'five'],
  ['Lodos Coupé', 'Coupé', 'coupe', 50000, 190, 1350, 242, 1.14, 'RWD', 4, '#e8e9ec', 'y'],
  ['Meltem Turbo', 'Tuner', 'tuner', 68000, 240, 1380, 258, 1.18, 'RWD', 6, '#1565d8', 'y'],
  ['Kartal RS', 'Ralli', 'rally', 88000, 260, 1300, 252, 1.24, 'AWD', 4, '#f1f1f1', 'multi'],
  ['Yıldırım V8', 'Muscle', 'muscle', 110000, 335, 1700, 272, 1.14, 'RWD', 8, '#f2a900', 'five'],
  ['Atmaca Roadster', 'Spor', 'roadster', 138000, 280, 1250, 278, 1.27, 'RWD', 6, '#8b0f14', 'mesh'],
  ['Demir Kurt 427', 'Muscle', 'muscle', 170000, 425, 1720, 292, 1.17, 'RWD', 8, '#15161a', 'turbo'],
  ['Pars S', 'Spor', 'sports', 210000, 350, 1420, 302, 1.30, 'RWD', 6, '#0f7a6c', 'y'],
  ['Kasırga GT-R', 'Spor', 'tuner', 255000, 425, 1600, 316, 1.35, 'AWD', 6, '#565d68', 'multi'],
  ['Vega Gran Turismo', 'GT', 'gt', 305000, 455, 1550, 322, 1.36, 'RWD', 8, '#3a0d52', 'mesh'],
  ['Alaz V10', 'Süper', 'super', 365000, 475, 1450, 328, 1.42, 'AWD', 10, '#e55a00', 'y'],
  ['Corvus SV', 'Süper', 'super', 440000, 545, 1420, 342, 1.47, 'AWD', 12, '#9ad400', 'turbo'],
  ['Pars GT3', 'Yarış GT', 'gtrace', 520000, 435, 1240, 305, 1.66, 'RWD', 8, '#d8d8d8', 'multi'],
  ['Tayfun V12', 'Hiper', 'hyper', 620000, 640, 1400, 362, 1.53, 'AWD', 12, '#0b3fa8', 'y'],
  ['Volta E-Hiper', 'Elektrikli', 'hyper', 740000, 850, 1650, 372, 1.55, 'AWD', 0, '#cfe8ef', 'turbo'],
  ['Zirve LMP', 'Prototip', 'proto', 870000, 570, 980, 352, 1.86, 'RWD', 8, '#c40f2e', 'turbo'],
  ['Hayalet One', 'Efsane', 'hyper', 1100000, 920, 1280, 422, 1.80, 'AWD', 16, '#0c0d10', 'mesh'],
];

export const CARS = RAW.map((r, i) => ({
  id: 'c' + i, index: i, name: r[0], cls: r[1], body: r[2], price: r[3], kw: r[4], mass: r[5],
  vmax: r[6], grip: r[7], drive: r[8], cyl: r[9], color: r[10], rim: r[11],
}));

export const UPGRADES = [
  { key: 'engine', name: 'Motor', desc: 'Güç ve son hız artar', max: 5 },
  { key: 'turbo', name: 'Turbo', desc: 'Hızlanma artar', max: 5 },
  { key: 'tires', name: 'Lastik', desc: 'Virajda yol tutuş artar', max: 5 },
  { key: 'brakes', name: 'Fren', desc: 'Fren mesafesi kısalır', max: 5 },
  { key: 'weight', name: 'Hafifletme', desc: 'Araç daha çevik olur', max: 5 },
  { key: 'aero', name: 'Aerodinamik', desc: 'Yüksek hızda yere basar', max: 5 },
  { key: 'nitro', name: 'Nitro', desc: 'Anlık güç patlaması (N₂O)', max: 3 },
];

export function upgradeCost(car, key, nextLevel) {
  const base = Math.max(1500, car.price * 0.045);
  const k = key === 'nitro' ? 1.8 : key === 'engine' ? 1.3 : 1;
  return Math.round(base * k * nextLevel / 100) * 100;
}

// Yükseltmeler uygulanmış gerçek sürüş değerleri
export function buildSpec(car, up = {}) {
  const g = k => up[k] || 0;
  const mass = car.mass * (1 - 0.032 * g('weight'));
  return {
    car,
    mass,
    power: car.kw * 1000 * (1 + 0.07 * g('engine') + 0.05 * g('turbo')),
    vmax: (car.vmax / 3.6) * (1 + 0.024 * g('engine')),
    grip: car.grip * (1 + 0.035 * g('tires')),
    brake: (0.98 + (car.grip - 1) * 0.55) * (1 + 0.07 * g('brakes')),
    downforce: (car.grip > 1.55 ? 1.6 : car.grip > 1.3 ? 0.8 : 0.3) + 0.35 * g('aero'),
    drive: car.drive,
    nitro: g('nitro'),
    turbo: g('turbo'),
    cyl: car.cyl,
  };
}

export const COLORS = [
  '#c4161c', '#e55a00', '#f2a900', '#f4e409', '#9ad400', '#12753a', '#0f7a6c', '#10b5cb',
  '#1565d8', '#17325c', '#3a0d52', '#c2187a', '#f1f1f1', '#b9bec6', '#565d68', '#0c0d10',
];
export const FINISHES = [
  { key: 'metalik', name: 'Metalik', price: 0 },
  { key: 'mat', name: 'Mat', price: 5000 },
  { key: 'sedef', name: 'Sedefli', price: 9000 },
  { key: 'krom', name: 'Krom', price: 30000 },
];
export const RIMS = [
  { key: 'five', name: '5 Kol' }, { key: 'multi', name: 'Çok Kollu' }, { key: 'y', name: 'Y Kol' },
  { key: 'mesh', name: 'Örgü' }, { key: 'turbo', name: 'Turbofan' },
];
export const RIM_COLORS = ['#c9ccd2', '#1b1c20', '#d4af37', '#8c5a2b', '#f3f3f3', '#b3141c'];
export const SPOILERS = [
  { key: 'std', name: 'Fabrika', price: 0 }, { key: 'none', name: 'Yok', price: 500 },
  { key: 'lip', name: 'Dudak', price: 2500 }, { key: 'wing', name: 'Spor Kanat', price: 7000 },
  { key: 'gtwing', name: 'GT Kanat', price: 14000 },
];
export const NEONS = [null, '#00e5ff', '#ff1fbf', '#39ff14', '#ff6a00', '#8a5cff', '#ff2030'];
export const PRICES = { color: 1500, rim: 3500, rimColor: 1500, stripe: 3000, neon: 8000 };

export const DIFFICULTIES = [
  { key: 'kolay', name: 'KOLAY', color: '#37d67a', prize: 6000, power: 0.78, grip: 0.68, brake: 0.62, rubber: 0.10, crash: 19 },
  { key: 'orta', name: 'ORTA', color: '#ffc233', prize: 13000, power: 0.94, grip: 0.82, brake: 0.78, rubber: 0.07, crash: 17.5 },
  { key: 'zor', name: 'ZOR', color: '#ff7a2f', prize: 28000, power: 1.10, grip: 0.97, brake: 0.95, rubber: 0.04, crash: 16.5 },
  { key: 'imkansiz', name: 'İMKANSIZ', color: '#ff2d55', prize: 65000, power: 1.34, grip: 1.15, brake: 1.15, rubber: 0.02, crash: 15.5 },
];

export const PLACE_SHARE = [1, 0.5, 0.25, 0, 0, 0];

export function prizeFor(diff, map, car, place) {
  return Math.round(diff.prize * map.prizeMul * (1 + car.index * 0.14) * PLACE_SHARE[place - 1] / 100) * 100;
}

// pts: [x, z, yükseklik]
export const MAPS = [
  {
    key: 'sahil', name: 'Sahil Yolu', desc: 'Gün batımında okyanus kıyısı', laps: 3, prizeMul: 1.0, gripMul: 1.0, theme: 'coast',
    pts: [[0, 0, 2], [0, 180, 2], [10, 300, 4], [70, 390, 9], [180, 420, 14], [300, 380, 12], [340, 270, 8], [275, 170, 6], [300, 50, 5], [410, -60, 10], [400, -210, 12], [280, -300, 7], [120, -270, 3], [20, -160, 2]],
  },
  {
    key: 'dag', name: 'Dağ Geçidi', desc: 'Çam ormanı ve karlı zirveler', laps: 3, prizeMul: 1.15, gripMul: 0.97, theme: 'alpine',
    pts: [[0, 0, 4], [0, 170, 8], [-55, 295, 18], [-190, 335, 26], [-265, 245, 30], [-195, 150, 27], [-235, 40, 22], [-375, 15, 30], [-440, -110, 36], [-355, -235, 28], [-215, -190, 18], [-110, -285, 10], [20, -215, 5]],
  },
  {
    key: 'col', name: 'Kızıl Kanyon', desc: 'Uzun düzlükler, yakıcı çöl', laps: 3, prizeMul: 1.3, gripMul: 0.95, theme: 'desert',
    pts: [[0, 0, 3], [0, 160, 3], [0, 320, 6], [60, 445, 10], [200, 475, 10], [380, 440, 7], [525, 375, 4], [555, 255, 4], [455, 180, 7], [315, 135, 9], [285, 5, 8], [420, -135, 4], [365, -285, 3], [170, -310, 3], [25, -210, 3]],
  },
  {
    key: 'sehir', name: 'Gece Şehri', desc: 'Yağmurlu neon caddeler', laps: 3, prizeMul: 1.5, gripMul: 0.90, theme: 'city',
    pts: [[0, 0, 0], [0, 130, 0], [0, 260, 0], [25, 305, 0], [75, 322, 0], [170, 320, 0], [260, 320, 0], [305, 298, 0], [320, 250, 0], [322, 160, 0], [350, 110, 0], [405, 92, 0], [470, 88, 0], [512, 60, 0], [522, 0, 0], [522, -90, 0], [520, -180, 0], [498, -232, 0], [445, -250, 0], [260, -250, 0], [80, -250, 0], [25, -228, 0], [2, -170, 0]],
  },
  {
    key: 'kar', name: 'Buz Vadisi', desc: 'Kar yağışı, kaygan asfalt', laps: 3, prizeMul: 1.75, gripMul: 0.80, theme: 'snow',
    pts: [[0, 0, 2], [-18, 165, 5], [55, 285, 11], [215, 295, 16], [285, 190, 12], [205, 100, 8], [240, -10, 7], [380, -40, 12], [440, -165, 14], [345, -280, 9], [195, -232, 5], [80, -300, 3], [-30, -195, 2]],
  },
];

export const fmt = n => '₺' + Math.round(n).toLocaleString('tr-TR');
