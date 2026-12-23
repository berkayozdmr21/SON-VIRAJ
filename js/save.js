// Kariyer kaydı: tarayıcıda saklanır; claude.ai üzerinde açılırsa hesaba da yedeklenir.
const KEY = 'son-viraj-kayit-v1';

const fresh = () => ({
  money: 0, selected: 'c0', cars: { c0: newCar() }, races: 0, wins: 0, park: 0, updated: 0, map: 'sahil', diff: 'kolay',
  settings: { sound: true, assist: true, autoGas: false, control: 'buton', quality: matchMedia('(pointer: coarse)').matches ? 'orta' : 'yuksek', cam: 0 },
});
export function newCar() { return { up: {}, look: {}, owned: [], fuel: 1, damage: 0 }; }

function normalize(d) {
  const f = fresh();
  return { ...f, ...d, settings: { ...f.settings, ...(d.settings || {}) }, cars: { ...f.cars, ...(d.cars || {}) } };
}

export let save = fresh();
try { const raw = localStorage.getItem(KEY); if (raw) save = normalize(JSON.parse(raw)); } catch {}

let ref = null, writing = false, dirty = false;
function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} }
async function push() {
  if (!ref) return;
  if (writing) { dirty = true; return; }
  writing = true;
  try { await ref.set(JSON.parse(JSON.stringify(save))); } catch {}
  writing = false;
  if (dirty) { dirty = false; push(); }
}
export function persist() { save.updated = Date.now(); writeLocal(); push(); }
export function resetSave() { const s = save.settings; save = fresh(); save.settings = s; persist(); }

export async function connectCloud(onLoaded) {
  try {
    if (!window.claude?.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const doc = db.doc('data/users/' + (await user.id()) + '/career');
    const snap = await doc.get();
    ref = doc;
    if (snap.exists && (snap.data().updated || 0) > (save.updated || 0)) {
      save = normalize(JSON.parse(JSON.stringify(snap.data())));
      writeLocal(); onLoaded?.();
    } else if (save.updated) push();
  } catch {}
}
