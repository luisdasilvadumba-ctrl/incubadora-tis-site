/**
 * Efeitos sonoros da esteira, sintetizados com Web Audio (sem ficheiros de som).
 *
 * Regras: cada som tem uma causa clara (hover, clique, transformação), sai no mesmo
 * frame da ação e é discreto. O navegador só deixa tocar som depois de um gesto do
 * utilizador, por isso o contexto de áudio só é criado no primeiro clique/tecla.
 * A preferência (ligado/desligado) fica guardada no navegador.
 */

const KEY = 'inc-sound';
// Pentatónica de dó: uma nota por fase, a subir da Descoberta à Escala
const NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

let ctx = null;
let master = null;
let fx = null;      // envio para a reverberação
let air = null;     // som contínuo do movimento do rato
let noise = null;
let enabled = (() => {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
})();
const listeners = new Set();
let lastHover = 0;

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.55 : 0;
  // compressor suave: nada fica estridente mesmo com vários sons ao mesmo tempo
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);

  // ruído branco reutilizável (sopros e transientes)
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // reverberação curta, gerada (sala pequena e clara)
  const len = Math.round(ctx.sampleRate * 1.4);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = ir.getChannelData(c);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  const verb = ctx.createConvolver();
  verb.buffer = ir;
  fx = ctx.createGain();
  fx.gain.value = 0.28;
  fx.connect(verb).connect(master);

  // "ar": ruído filtrado cujo volume segue a velocidade do rato
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(master);
  src.start();
  air = { filter, gain, level: 0, last: 0 };
  return true;
}

/** Cria/retoma o áudio: chamar dentro de um gesto do utilizador. */
function unlock() {
  if (!ctx && !build()) return;
  if (ctx.state === 'suspended') ctx.resume();
}

const ready = () => enabled && ctx && ctx.state === 'running';

/** Nota com ataque curto e cauda exponencial; `wet` manda parte para a reverberação. */
function tone(freq, { at = 0, dur = 0.35, gain = 0.08, type = 'sine', wet = 0.6, glide = 0 } = {}) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(master);
  if (wet) {
    const send = ctx.createGain();
    send.gain.value = wet;
    g.connect(send).connect(fx);
  }
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Nota com um harmónico por cima: soa a vidro/cristal. */
function glass(freq, opts = {}) {
  tone(freq, opts);
  tone(freq * 2.01, { ...opts, gain: (opts.gain ?? 0.08) * 0.35, dur: (opts.dur ?? 0.35) * 0.6 });
}

/** Sopro de ruído filtrado com a frequência a varrer de `from` para `to`. */
function sweep(from, to, { at = 0, dur = 0.45, gain = 0.09, q = 1.2 } = {}) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  const send = ctx.createGain();
  send.gain.value = 0.4;
  g.connect(send).connect(fx);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

export const sound = {
  unlock,
  get enabled() { return enabled; },
  setEnabled(on) {
    enabled = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* sem armazenamento */ }
    if (on) unlock();
    if (master) master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
    listeners.forEach((fn) => fn(on));
  },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  /** Passar por cima de uma fase: nota curta da fase (0–4). */
  hover(order) {
    if (!ready()) return;
    const now = performance.now();
    if (now - lastHover < 70) return;
    lastHover = now;
    glass(NOTES[order] ?? NOTES[0], { dur: 0.32, gain: 0.045, wet: 0.5 });
  },
  /** Abrir uma fase: sopro de aproximação da câmara e um acorde da fase. */
  open(order) {
    if (!ready()) return;
    sweep(280, 2400, { dur: 0.55, gain: 0.07 });
    const n = NOTES[order] ?? NOTES[0];
    glass(n, { at: 0.22, dur: 0.9, gain: 0.06 });
    glass(n * 1.5, { at: 0.3, dur: 0.9, gain: 0.04 });
  },
  /** Fechar: o mesmo sopro, ao contrário. */
  close() {
    if (!ready()) return;
    sweep(2000, 300, { dur: 0.4, gain: 0.05 });
  },
  /** Botões, separadores e controlos. */
  tap() {
    if (!ready()) return;
    tone(1850, { dur: 0.05, gain: 0.035, wet: 0.15, glide: 0.7 });
    sweep(4000, 3000, { dur: 0.04, gain: 0.02, q: 2 });
  },
  /** Marcar (sobe) ou desmarcar (desce). */
  check(on) {
    if (!ready()) return;
    const [a, b] = on ? [NOTES[2], NOTES[4]] : [NOTES[4], NOTES[2]];
    glass(a, { dur: 0.18, gain: 0.045, wet: 0.35 });
    glass(b, { at: 0.07, dur: 0.28, gain: 0.05, wet: 0.35 });
  },
  /** Passo de um ciclo (construir → mostrar → corrigir). */
  step(i) {
    if (!ready()) return;
    glass(NOTES[i % NOTES.length], { dur: 0.3, gain: 0.05, type: 'triangle', wet: 0.4 });
  },
  /** Lançar a ideia: "pop" e arpejo a subir. */
  launch() {
    if (!ready()) return;
    tone(220, { dur: 0.18, gain: 0.08, glide: 2.4, wet: 0.2 });
    [0, 2, 4, 5].forEach((n, i) => glass(NOTES[n], { at: 0.08 + i * 0.07, dur: 0.5, gain: 0.05 }));
  },
  /** A ideia do utilizador mudou de forma numa estação (1–5): nota cada vez mais alta. */
  transform(form) {
    if (!ready()) return;
    const n = NOTES[Math.min(NOTES.length - 1, form)];
    glass(n, { dur: 0.7, gain: 0.05 });
    glass(n * 1.25, { at: 0.06, dur: 0.6, gain: 0.03 });
  },
  /** A ideia chegou ao mercado. */
  arrive() {
    if (!ready()) return;
    [0, 2, 4, 5, 6].forEach((n, i) => glass(NOTES[n], { at: i * 0.08, dur: 0.9, gain: 0.05 }));
    sweep(1500, 6000, { at: 0.2, dur: 0.7, gain: 0.03, q: 0.7 });
  },
  /** Movimento do rato sobre a cena: px por segundo → volume e brilho do "ar". */
  motion(speed) {
    if (!ready() || !air) return;
    const level = Math.min(1, speed / 2600);
    const t = ctx.currentTime;
    air.gain.gain.setTargetAtTime(level * 0.035, t, 0.08);
    air.filter.frequency.setTargetAtTime(380 + level * 1400, t, 0.12);
    clearTimeout(air.last);
    // pára de soprar pouco depois de o rato parar
    air.last = setTimeout(() => {
      if (ctx) air.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    }, 90);
  },
  quiet() {
    if (air && ctx) air.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  },
};
