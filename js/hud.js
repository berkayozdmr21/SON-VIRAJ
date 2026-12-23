// Sürüş ekranının ortak göstergeleri.
const $ = id => document.getElementById(id);

export function drawGauge(v, car) {
  const c = $('gauge').getContext('2d');
  c.clearRect(0, 0, 220, 220);
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  c.beginPath(); c.arc(110, 110, 100, 0, 7); c.fillStyle = 'rgba(8,10,16,.62)'; c.fill();
  c.lineWidth = 10; c.strokeStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.arc(110, 110, 88, a0, a1); c.stroke();
  const r = Math.max(0, Math.min(1, v.rpm / 8400));
  c.strokeStyle = r > 0.86 ? '#ff2d55' : r > 0.7 ? '#ffc233' : '#29d3ff'; c.beginPath(); c.arc(110, 110, 88, a0, a0 + (a1 - a0) * r); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.textAlign = 'center'; c.font = '600 12px system-ui';
  for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8.4; c.fillText(String(i), 110 + Math.cos(a) * 70, 114 + Math.sin(a) * 70); }
  c.fillStyle = '#fff'; c.font = 'italic 800 50px system-ui'; c.fillText(String(Math.round(v.speed * 3.6)), 108, 122);
  c.font = '600 13px system-ui'; c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText('km/s', 110, 142);
  c.font = '800 24px system-ui'; c.fillStyle = '#ffc233'; c.fillText(v.u < -0.5 ? 'R' : car.cyl === 0 ? 'D' : String(v.gear), 110, 184);
}

export function drawCare(car, mine) {
  $('careFuelIcon').textContent = car.cyl === 0 ? '⚡' : '⛽';
  $('fuelFill').style.width = Math.max(0, mine.fuel) * 100 + '%';
  $('fuelFill').parentNode.classList.toggle('low', mine.fuel < 0.2);
  $('dmgFill').style.width = Math.min(100, mine.damage) + '%';
}

// ekranın ortasındaki bağlam düğmesi (benzin al, tamir et ...)
let actionFn = null, actionLabel = '';
export function setAction(label, fn) {
  actionFn = fn || null;
  if (label === actionLabel) return;
  actionLabel = label || '';
  const b = $('btnAct'); b.hidden = !label; b.textContent = actionLabel;
}
export function runAction() { actionFn?.(); }
