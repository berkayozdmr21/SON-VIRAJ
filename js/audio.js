// Tüm sesler tarayıcıda anlık üretilir: motor, lastik, rüzgar, nitro, çarpma, geri sayım.
let ctx = null, master = null, noiseBuf = null, engine = null, rival = null, skid = null, wind = null, nitro = null;
export const audio = { enabled: true };

export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createDynamicsCompressor();
      const out = ctx.createGain(); out.gain.value = 0.8; master.connect(out); out.connect(ctx.destination); audio.out = out;
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}
export function setSound(on) { audio.enabled = on; if (audio.out) audio.out.gain.value = on ? 0.8 : 0; }

function noiseSource(type, freq, q) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(master); src.start();
  return { src, f, g };
}
function engineVoice(cyl) {
  const out = ctx.createGain(); out.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); }
  shaper.curve = curve;
  const mix = ctx.createGain(); mix.gain.value = 0.5;
  const electric = cyl === 0;
  const parts = (electric ? [['sine', 4, 0.5], ['triangle', 8.02, 0.18], ['sine', 12, 0.08]] : [['sawtooth', 1, 0.55], ['square', 0.5, 0.4], ['sawtooth', 1.502, 0.22], ['triangle', 2.01, 0.2]]).map(([type, mul, vol]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = vol; o.connect(g); g.connect(mix); o.start(); return { o, mul };
  });
  // silindir patlamalarının dokusu
  const am = ctx.createOscillator(), amg = ctx.createGain(); am.type = 'sine'; amg.gain.value = electric ? 0 : 0.22; am.connect(amg); amg.connect(mix.gain); am.start();
  mix.connect(shaper); shaper.connect(lp); lp.connect(out); out.connect(master);
  const base = electric ? 1.4 : Math.max(3, Math.min(cyl, 12)) / 2;
  return {
    set(rpm, load, vol) {
      const t = ctx.currentTime, f = rpm / 60 * base * (cyl >= 10 ? 0.85 : 1);
      for (const p of parts) p.o.frequency.setTargetAtTime(Math.max(20, f * p.mul), t, 0.03);
      am.frequency.setTargetAtTime(Math.max(5, f * 0.25), t, 0.03);
      lp.frequency.setTargetAtTime(electric ? 5000 : 350 + rpm * 0.28 + load * 1800, t, 0.05);
      out.gain.setTargetAtTime(vol * (electric ? 0.35 : 0.22 + load * 0.16), t, 0.05);
    },
    stop() { out.gain.value = 0; parts.forEach(p => p.o.stop()); am.stop(); out.disconnect(); },
  };
}

export function startRaceAudio(cyl) {
  if (!ctx) return;
  stopRaceAudio();
  engine = engineVoice(cyl); rival = engineVoice(8);
  skid = noiseSource('bandpass', 1100, 7); wind = noiseSource('lowpass', 500, 0.7); nitro = noiseSource('highpass', 2500, 0.8);
}
export function updateRaceAudio({ rpm, throttle, slip, speed, boost, rivalDist, rivalRpm, turbo }) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.set(rpm, throttle, 1);
  rival.set(rivalRpm, 0.7, Math.max(0, 1 - rivalDist / 45) * 0.7);
  skid.g.gain.setTargetAtTime(slip * 0.3, t, 0.04);
  skid.f.frequency.setTargetAtTime(850 + speed * 6 + Math.random() * 120, t, 0.03);
  wind.g.gain.setTargetAtTime(Math.min(0.5, (speed / 90) ** 2 * 0.45), t, 0.1);
  wind.f.frequency.setTargetAtTime(250 + speed * 9, t, 0.1);
  nitro.g.gain.setTargetAtTime(boost ? 0.22 : turbo && throttle > 0.5 && rpm > 5500 ? 0.015 * turbo : 0, t, 0.05);
}
export function stopRaceAudio() {
  if (!ctx) return;
  engine?.stop(); rival?.stop();
  for (const n of [skid, wind, nitro]) if (n) { n.src.stop(); n.g.disconnect(); }
  engine = rival = skid = wind = nitro = null;
}
export function hush() {
  if (!ctx || !engine) return;
  engine.set(900, 0, 0); rival.set(900, 0, 0);
  for (const n of [skid, wind, nitro]) n.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

function burst(type, freq, vol, dur, q = 1, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random()); src.stop(t + dur);
}
function tone(freq, dur, vol = 0.25, type = 'sine', delay = 0, to = null) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
}
export const sfx = {
  click() { tone(520, 0.06, 0.12, 'triangle'); },
  ratchet() { for (let i = 0; i < 4; i++) burst('bandpass', 2600, 0.22, 0.035, 9, i * 0.035); },
  air() { burst('highpass', 1800, 0.2, 0.5, 0.8); },
  pump() { burst('lowpass', 420, 0.12, 0.2, 2); },
  hammer() { burst('bandpass', 1500, 0.5, 0.09, 5); tone(260, 0.1, 0.2, 'triangle', 0, 120); },
  clunk() { tone(130, 0.16, 0.35, 'sine', 0, 50); burst('lowpass', 900, 0.25, 0.1); },
  horn() { tone(392, 0.45, 0.14, 'square'); tone(494, 0.45, 0.12, 'square'); },
  cash() { [880, 1175, 1568, 2093].forEach((f, i) => tone(f, 0.25, 0.16, 'triangle', i * 0.07)); },
  deny() { tone(180, 0.2, 0.2, 'square'); },
  beep(go) { tone(go ? 1040 : 520, go ? 0.55 : 0.22, 0.3, 'square'); },
  bump(k) { burst('lowpass', 700, Math.min(0.7, 0.1 + k * 0.05), 0.22); tone(95, 0.18, Math.min(0.5, k * 0.05), 'sine', 0, 40); },
  scrape() { burst('bandpass', 3200, 0.14, 0.12, 4); },
  crash() {
    burst('lowpass', 2500, 1.2, 1.1); burst('highpass', 3500, 0.6, 1.5, 0.7, 0.05); tone(70, 1.0, 0.9, 'sine', 0, 25);
    for (let i = 0; i < 9; i++) burst('bandpass', 500 + Math.random() * 2500, 0.5, 0.18, 6, 0.15 + Math.random() * 1.4);
  },
  thud(k) { burst('lowpass', 500, Math.min(0.8, k * 0.08), 0.3); burst('bandpass', 1800, Math.min(0.4, k * 0.04), 0.2, 3); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 0.22, 'triangle', i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 0.2, 'sawtooth', i * 0.2)); },
};

// polis sireni: iki sesli döngü, uzaklığa göre kısılır
let siren = null;
export function updateSiren(vol) {
  if (!ctx) return;
  if (!siren) {
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 760; lfo.type = 'sine'; lfo.frequency.value = 0.9; depth.gain.value = 230; g.gain.value = 0;
    lfo.connect(depth); depth.connect(o.frequency); o.connect(g); g.connect(master); o.start(); lfo.start();
    siren = { o, lfo, g };
  }
  siren.g.gain.setTargetAtTime(vol * 0.11, ctx.currentTime, 0.1);
}
export function stopSiren() { if (!siren) return; siren.o.stop(); siren.lfo.stop(); siren.g.disconnect(); siren = null; }
