const STORE = "bubble-peteur:";
const PENTA = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349];

const BPM = 132;
const STEP = 60 / BPM / 2;
const MELODY = [
  76, 0, 79, 0, 84, 0, 79, 76,
  81, 0, 79, 76, 72, 0, 76, 0,
  77, 0, 81, 0, 84, 0, 81, 77,
  79, 0, 0, 74, 79, 0, 83, 0,
  84, 0, 83, 84, 79, 0, 76, 0,
  81, 0, 84, 81, 79, 76, 72, 0,
  77, 79, 81, 0, 79, 77, 74, 0,
  72, 0, 76, 0, 72, 0, 0, 0,
];
const BASS = [
  48, 55, 48, 55, 45, 52, 45, 52,
  41, 48, 41, 48, 43, 50, 43, 50,
  48, 55, 48, 55, 45, 52, 45, 52,
  41, 48, 43, 50, 48, 55, 48, 48,
];

let ctx = null;
let master;
let sfxBus;
let musicBus;
let noiseBuffer;
let sfxOn = read("sfx", true);
let musicOn = read("music", true);
let musicTimer = null;
let musicStep = 0;
let nextNoteTime = 0;
let lastLand = 0;

function read(key, fallback) {
  try {
    const value = localStorage.getItem(STORE + key);
    return value === null ? fallback : value === "1";
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(STORE + key, value ? "1" : "0");
  } catch {}
}

function ensure() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(comp);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxOn ? 1 : 0;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicOn ? 0.55 : 0;
    musicBus.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) ctx.suspend();
      else ctx.resume();
    });
  }
  if (ctx.state === "suspended" && !document.hidden) ctx.resume();
  return ctx;
}

function ready() {
  return ctx && sfxOn;
}

function midi(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function tone({ type = "square", f0, f1 = f0, dur, vol = 0.15, delay = 0, bus = sfxBus }) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise({ dur, vol = 0.2, delay = 0, filter = "bandpass", freq = 1000, f1 = freq, q = 1, bus = sfxBus }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(freq, t);
  if (f1 !== freq) biquad.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(biquad);
  biquad.connect(gain);
  gain.connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function fart(power = 0.5, delay = 0) {
  const t = ctx.currentTime + delay;
  const dur = 0.22 + power * 0.5 + Math.random() * 0.15;
  const base = 55 + Math.random() * 45;

  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  const points = 48;
  const curve = new Float32Array(points);
  const wobble = 2 + Math.random() * 4;
  for (let i = 0; i < points; i++) {
    const k = i / (points - 1);
    const sweep = 1 + 0.35 * Math.sin(k * Math.PI * wobble) - 0.25 * k;
    curve[i] = base * sweep * (0.9 + Math.random() * 0.2);
  }
  osc.frequency.setValueCurveAtTime(curve, t, dur);

  const flutter = ctx.createOscillator();
  flutter.frequency.value = 18 + Math.random() * 16;
  const flutterDepth = ctx.createGain();
  flutterDepth.gain.value = 0.5;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 380 + Math.random() * 400;
  filter.Q.value = 6;

  const amp = ctx.createGain();
  amp.gain.value = 0.5;
  const env = ctx.createGain();
  const vol = 0.55 + power * 0.25;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  env.gain.setValueAtTime(vol, t + dur * 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  flutter.connect(flutterDepth);
  flutterDepth.connect(amp.gain);
  osc.connect(filter);
  filter.connect(amp);
  amp.connect(env);
  env.connect(sfxBus);
  osc.start(t);
  flutter.start(t);
  osc.stop(t + dur + 0.05);
  flutter.stop(t + dur + 0.05);

  noise({ dur: dur * 0.9, vol: 0.06, delay, filter: "bandpass", freq: 260, q: 2 });
}

function scheduleMusic() {
  while (nextNoteTime < ctx.currentTime + 0.15) {
    if (musicOn) playStep(musicStep, nextNoteTime);
    nextNoteTime += STEP;
    musicStep = (musicStep + 1) % MELODY.length;
  }
}

function playStep(step, t) {
  const note = MELODY[step];
  if (note) {
    let len = 1;
    while (len < 4 && MELODY[(step + len) % MELODY.length] === 0) len++;
    musicNote("square", midi(note), t, STEP * len * 0.8, 0.07);
  }
  if (step % 2 === 0) {
    musicNote("triangle", midi(BASS[step / 2]), t, STEP * 1.7, 0.2);
  } else {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(musicBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.05);
  }
}

function musicNote(type, freq, t, dur, vol) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(vol * 0.5, t + dur * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(musicBus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  unlock() {
    ensure();
  },
  get sfx() {
    return sfxOn;
  },
  get music() {
    return musicOn;
  },
  setSfx(on) {
    sfxOn = on;
    write("sfx", on);
    if (ctx) sfxBus.gain.value = on ? 1 : 0;
  },
  setMusic(on) {
    musicOn = on;
    write("music", on);
    if (ctx) musicBus.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
  },
  startMusic() {
    if (!ensure() || musicTimer) return;
    musicStep = 0;
    nextNoteTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(scheduleMusic, 25);
  },
  stopMusic() {
    clearInterval(musicTimer);
    musicTimer = null;
  },
  click() {
    if (!ready()) return;
    tone({ f0: 660, f1: 990, dur: 0.06, vol: 0.08 });
  },
  shoot() {
    if (!ready()) return;
    tone({ f0: 260, f1: 900, dur: 0.12, vol: 0.1 });
    noise({ dur: 0.08, vol: 0.08, filter: "highpass", freq: 2500 });
  },
  bounce() {
    if (!ready()) return;
    tone({ type: "triangle", f0: 950, f1: 700, dur: 0.06, vol: 0.18 });
  },
  snap() {
    if (!ready()) return;
    tone({ type: "sine", f0: 520, f1: 240, dur: 0.09, vol: 0.3 });
    noise({ dur: 0.04, vol: 0.1, filter: "lowpass", freq: 900 });
  },
  pop(index) {
    if (!ready()) return;
    const f = PENTA[Math.min(index, PENTA.length - 1)];
    tone({ f0: f, f1: f * 1.6, dur: 0.08, vol: 0.08 });
    tone({ type: "sine", f0: f * 2, f1: f * 2.4, dur: 0.05, vol: 0.06 });
  },
  fart(power) {
    if (!ready()) return;
    fart(power);
  },
  fall() {
    if (!ready()) return;
    tone({ type: "sine", f0: 1500, f1: 280, dur: 0.6, vol: 0.12 });
  },
  land() {
    if (!ready() || ctx.currentTime - lastLand < 0.05) return;
    lastLand = ctx.currentTime;
    tone({ type: "sine", f0: 170, f1: 60, dur: 0.09, vol: 0.22 });
  },
  rumble() {
    if (!ready()) return;
    noise({ dur: 0.4, vol: 0.45, filter: "lowpass", freq: 260, f1: 90 });
    tone({ f0: 75, f1: 45, dur: 0.35, vol: 0.1 });
  },
  warn() {
    if (!ready()) return;
    tone({ f0: 880, dur: 0.09, vol: 0.09 });
    tone({ f0: 880, dur: 0.09, vol: 0.09, delay: 0.15 });
  },
  combo(level) {
    if (!ready()) return;
    const notes = [72, 76, 79, 84, 88].slice(0, 2 + level);
    notes.forEach((n, i) => tone({ f0: midi(n), dur: 0.1, vol: 0.08, delay: 0.15 + i * 0.06 }));
  },
  lose() {
    if (!ready()) return;
    const notes = [67, 66, 65, 64];
    notes.forEach((n, i) => {
      const last = i === notes.length - 1;
      const t = ctx.currentTime + 0.2 + i * 0.38;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = midi(n - 12);
      if (last) {
        const vib = ctx.createOscillator();
        const depth = ctx.createGain();
        vib.frequency.value = 6;
        depth.gain.value = 6;
        vib.connect(depth);
        depth.connect(osc.frequency);
        vib.start(t);
        vib.stop(t + 1.1);
      }
      filter.type = "lowpass";
      filter.Q.value = 5;
      filter.frequency.setValueAtTime(300, t);
      filter.frequency.exponentialRampToValueAtTime(1400, t + 0.12);
      filter.frequency.exponentialRampToValueAtTime(500, t + (last ? 1 : 0.32));
      const dur = last ? 1.05 : 0.34;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
      gain.gain.setValueAtTime(0.22, t + dur * 0.7);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(sfxBus);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  },
  win() {
    if (!ready()) return;
    [72, 76, 79, 84, 79, 84].forEach((n, i) => {
      tone({ f0: midi(n), dur: i === 5 ? 0.6 : 0.12, vol: 0.09, delay: 0.3 + i * 0.11 });
      tone({ type: "triangle", f0: midi(n - 12), dur: i === 5 ? 0.6 : 0.12, vol: 0.15, delay: 0.3 + i * 0.11 });
    });
  },
};
