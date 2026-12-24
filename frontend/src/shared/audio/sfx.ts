import type { Realm } from '../ui/theme';
import { useSettings } from '../store/settings';

/**
 * Sound effects synthesized with Web Audio: no files to download and nothing to license.
 * Every sound is a short recipe of tones and filtered noise sent to a master bus with a little hall reverb.
 */
type Ctx = AudioContext | OfflineAudioContext;

export interface Bus {
  ctx: Ctx;
  dry: GainNode;
  wet: GainNode;
  noise: AudioBuffer;
}

/** Recipes are written quiet; this brings them to a comfortable level before the limiter */
const LEVEL = 2.8;

export function createBus(ctx: Ctx, volume: number): Bus {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 8;
  limiter.connect(ctx.destination);
  const dry = ctx.createGain();
  dry.gain.value = volume * LEVEL;
  dry.connect(limiter);
  // Hall: exponentially decaying noise as the impulse response
  const len = Math.floor(ctx.sampleRate * 1.6);
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
  }
  const hall = ctx.createConvolver();
  hall.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  wet.connect(hall);
  hall.connect(dry);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  return { ctx, dry, wet, noise };
}

const send = (bus: Bus, node: AudioNode, reverb: number) => {
  node.connect(bus.dry);
  if (!reverb) return;
  const g = bus.ctx.createGain();
  g.gain.value = reverb;
  node.connect(g);
  g.connect(bus.wet);
};

interface Tone {
  at?: number;
  f: number;
  /** Glide to this frequency */
  to?: number;
  dur: number;
  gain?: number;
  type?: OscillatorType;
  attack?: number;
  reverb?: number;
}
function tone(bus: Bus, { at = 0, f, to, dur, gain = 0.2, type = 'sine', attack = 0.005, reverb = 1 }: Tone) {
  const t = bus.ctx.currentTime + at;
  const o = bus.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = bus.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  send(bus, g, reverb);
  o.start(t);
  o.stop(t + dur + 0.05);
}

interface Hiss {
  at?: number;
  dur: number;
  gain?: number;
  type?: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  attack?: number;
  reverb?: number;
}
function hiss(bus: Bus, { at = 0, dur, gain = 0.2, type = 'bandpass', f, to, q = 1, attack = 0.005, reverb = 0.6 }: Hiss) {
  const t = bus.ctx.currentTime + at;
  const s = bus.ctx.createBufferSource();
  s.buffer = bus.noise;
  s.loop = true;
  const filter = bus.ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = bus.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * 1.7, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(filter);
  filter.connect(g);
  send(bus, g, reverb);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

/** Bell: a few inharmonic partials */
const bell = (bus: Bus, f: number, at = 0, gain = 0.14, dur = 1.4) => {
  tone(bus, { at, f, dur, gain, reverb: 2 });
  tone(bus, { at, f: f * 2.01, dur: dur * 0.6, gain: gain * 0.5, reverb: 2 });
  tone(bus, { at, f: f * 3.02, dur: dur * 0.35, gain: gain * 0.25, reverb: 2 });
};
const thump = (bus: Bus, at = 0, gain = 0.5, f = 130) => {
  tone(bus, { at, f, to: 42, dur: 0.26, gain, reverb: 0.4 });
  hiss(bus, { at, dur: 0.09, f: 900, type: 'lowpass', gain: gain * 0.5 });
};

const REALM: Record<Realm, (b: Bus) => void> = {
  // Steel: struck metal
  C: (b) => {
    [415, 622, 1245].forEach((f, i) => bell(b, f, i * 0.04, 0.12, 1.1));
    hiss(b, { dur: 0.25, f: 4200, to: 2600, q: 2, gain: 0.12 });
  },
  // Light: rising glassy chord
  W: (b) => [523, 659, 784, 1047].forEach((f, i) => bell(b, f, i * 0.05, 0.1, 1.5)),
  // Water: sweeping filtered wash and drops
  U: (b) => {
    hiss(b, { dur: 0.8, f: 300, to: 2400, q: 1.4, gain: 0.32, attack: 0.18, reverb: 1.4 });
    [880, 1320, 1100].forEach((f, i) => tone(b, { at: 0.12 + i * 0.09, f, to: f * 1.5, dur: 0.16, gain: 0.07, reverb: 2 }));
  },
  // Shadow: low detuned drone falling away
  B: (b) => {
    [98, 103, 147].forEach((f) => tone(b, { f, to: f * 0.55, dur: 0.95, gain: 0.13, type: 'sawtooth', attack: 0.12, reverb: 1.6 }));
    hiss(b, { dur: 0.9, f: 700, to: 130, type: 'lowpass', gain: 0.3, attack: 0.1, reverb: 1.4 });
  },
  // Fire: roar with crackles
  R: (b) => {
    hiss(b, { dur: 0.75, f: 1600, to: 180, type: 'lowpass', gain: 0.6, attack: 0.04, reverb: 1 });
    for (let i = 0; i < 7; i++) hiss(b, { at: 0.08 + i * 0.07 * (0.6 + Math.random()), dur: 0.03, f: 2600 + Math.random() * 2400, q: 4, gain: 0.25 });
    thump(b, 0, 0.35, 110);
  },
  // Nature: woody plucks and rustle
  G: (b) => {
    [294, 370, 440, 587].forEach((f, i) => tone(b, { at: i * 0.055, f, dur: 0.5, gain: 0.13, type: 'triangle', reverb: 1.4 }));
    hiss(b, { dur: 0.5, f: 3200, to: 5200, q: 0.8, gain: 0.09, attack: 0.1 });
  },
};

export const RECIPES = {
  click: (b: Bus) => tone(b, { f: 620, to: 420, dur: 0.05, gain: 0.07, type: 'triangle', reverb: 0 }),
  draw: (b: Bus) => hiss(b, { dur: 0.17, f: 1400, to: 4200, q: 0.9, gain: 0.13, attack: 0.05 }),
  pick: (b: Bus) => hiss(b, { dur: 0.08, f: 2600, to: 3600, q: 1, gain: 0.08, attack: 0.02 }),
  land: (b: Bus) => {
    thump(b, 0, 0.28, 95);
    bell(b, 392, 0.05, 0.07, 1.2);
    bell(b, 587, 0.13, 0.06, 1.2);
  },
  mana: (b: Bus) => bell(b, 988, 0, 0.05, 0.5),
  deploy: (b: Bus) => {
    thump(b, 0.12, 0.5, 120);
    hiss(b, { dur: 0.16, f: 700, to: 2200, q: 0.8, gain: 0.12, attack: 0.09 });
  },
  move: (b: Bus) => {
    hiss(b, { dur: 0.12, f: 480, to: 260, type: 'lowpass', gain: 0.32 });
    hiss(b, { at: 0.12, dur: 0.1, f: 420, to: 220, type: 'lowpass', gain: 0.24 });
  },
  dice: (b: Bus) => {
    // Bounces get closer and softer
    let at = 0.05;
    for (let i = 0; i < 9; i++) {
      const g = 0.24 * (1 - i / 11);
      tone(b, { at, f: 1500 + Math.random() * 700, to: 700, dur: 0.035, gain: g, type: 'square', reverb: 0.5 });
      hiss(b, { at, dur: 0.03, f: 2400, q: 2, gain: g });
      at += 0.16 * 0.88 ** i;
    }
  },
  slash: (b: Bus) => {
    hiss(b, { dur: 0.17, f: 1200, to: 5200, q: 1.6, gain: 0.32, attack: 0.05 });
    tone(b, { at: 0.07, f: 2300, to: 1700, dur: 0.25, gain: 0.05, type: 'sawtooth', reverb: 1.4 });
  },
  shoot: (b: Bus) => {
    tone(b, { f: 240, to: 90, dur: 0.12, gain: 0.2, type: 'triangle' });
    hiss(b, { dur: 0.26, f: 3400, to: 900, q: 1.4, gain: 0.2, attack: 0.03 });
  },
  hit: (b: Bus) => {
    thump(b, 0, 1, 170);
    hiss(b, { dur: 0.12, f: 1500, to: 300, type: 'lowpass', gain: 0.4 });
  },
  bigHit: (b: Bus) => {
    thump(b, 0, 0.85, 120);
    hiss(b, { dur: 0.4, f: 1100, to: 120, type: 'lowpass', gain: 0.5, reverb: 1.2 });
  },
  death: (b: Bus) => {
    hiss(b, { dur: 0.65, f: 2200, to: 160, type: 'lowpass', gain: 0.5, reverb: 1.2 });
    for (let i = 0; i < 6; i++) tone(b, { at: 0.05 + i * 0.05 + Math.random() * 0.04, f: 900 + Math.random() * 1600, dur: 0.07, gain: 0.06, type: 'triangle' });
    tone(b, { f: 170, to: 45, dur: 0.6, gain: 0.35, type: 'triangle' });
  },
  nexusHit: (b: Bus) => {
    thump(b, 0, 0.8, 100);
    bell(b, 311, 0, 0.18, 1.8);
    bell(b, 440, 0.02, 0.09, 1.4);
  },
  nexusBreak: (b: Bus) => {
    hiss(b, { at: 0.35, dur: 1.7, f: 3000, to: 80, type: 'lowpass', gain: 0.9, reverb: 2 });
    thump(b, 0.35, 1, 90);
    for (let i = 0; i < 12; i++) bell(b, 700 + Math.random() * 1900, 0.38 + Math.random() * 0.6, 0.05, 0.7);
  },
  heal: (b: Bus) => [523, 659, 784, 1047, 1319].forEach((f, i) => bell(b, f, i * 0.07, 0.08, 1)),
  shield: (b: Bus) => {
    bell(b, 740, 0, 0.13, 1.4);
    bell(b, 1108, 0.04, 0.08, 1.2);
    hiss(b, { dur: 0.4, f: 5000, to: 8000, q: 2, gain: 0.05, attack: 0.12 });
  },
  empower: (b: Bus) => [196, 294, 392, 587].forEach((f, i) => tone(b, { at: i * 0.05, f, to: f * 1.12, dur: 0.42, gain: 0.09, type: 'sawtooth', attack: 0.04, reverb: 1.4 })),
  haste: (b: Bus) => [0, 0.09, 0.18].forEach((at) => hiss(b, { at, dur: 0.2, f: 900, to: 4400, q: 1.8, gain: 0.17, attack: 0.07 })),
  equip: (b: Bus) => {
    hiss(b, { dur: 0.22, f: 1800, to: 6200, q: 2.4, gain: 0.2, attack: 0.03 });
    bell(b, 1320, 0.1, 0.07, 0.7);
  },
  deny: (b: Bus) => {
    [0, 0.08, 0.16].forEach((at) => tone(b, { at, f: 1100, to: 480, dur: 0.06, gain: 0.1, type: 'square', reverb: 1 }));
    tone(b, { at: 0.2, f: 150, to: 70, dur: 0.4, gain: 0.25, type: 'triangle', reverb: 1.2 });
  },
  combat: (b: Bus) => {
    [0, 0.17, 0.34].forEach((at) => thump(b, at, 0.55, 110));
    [147, 220].forEach((f) => tone(b, { at: 0.34, f, dur: 0.9, gain: 0.09, type: 'sawtooth', attack: 0.05, reverb: 1.6 }));
  },
  tick: (b: Bus) => tone(b, { f: 1250, to: 900, dur: 0.05, gain: 0.09, type: 'square', reverb: 0.4 }),
  myTurn: (b: Bus) => {
    bell(b, 392, 0, 0.15, 1.6);
    bell(b, 587, 0.11, 0.15, 1.9);
  },
  foeTurn: (b: Bus) => bell(b, 220, 0, 0.12, 1.2),
  victory: (b: Bus) => {
    // Brass-like fanfare on a D major chord
    [
      [294, 0, 0.22],
      [370, 0.18, 0.22],
      [440, 0.36, 0.22],
      [587, 0.54, 1.6],
      [440, 0.56, 1.6],
      [370, 0.58, 1.6],
    ].forEach(([f, at, dur]) => {
      tone(b, { at, f, dur, gain: 0.1, type: 'sawtooth', attack: 0.03, reverb: 1.6 });
      tone(b, { at, f: f * 1.004, dur, gain: 0.08, type: 'triangle', attack: 0.03, reverb: 1.6 });
    });
    bell(b, 1175, 0.6, 0.1, 2.2);
  },
  defeat: (b: Bus) =>
    [
      [294, 0],
      [262, 0.32],
      [233, 0.64],
      [147, 0.96],
    ].forEach(([f, at]) => tone(b, { at, f, dur: 1.2, gain: 0.15, type: 'triangle', attack: 0.05, reverb: 2 })),
  coins: (b: Bus) => [0, 0.06, 0.13, 0.17].forEach((at) => bell(b, 1900 + Math.random() * 900, at, 0.06, 0.4)),
  tear: (b: Bus) => {
    for (let i = 0; i < 12; i++) hiss(b, { at: i * 0.035, dur: 0.05, f: 2400 + i * 260, q: 0.8, gain: 0.2 });
    thump(b, 0.45, 0.4, 100);
  },
  flip: (b: Bus) => {
    hiss(b, { dur: 0.13, f: 1800, to: 3600, q: 0.8, gain: 0.16, attack: 0.04 });
    tone(b, { at: 0.12, f: 320, to: 180, dur: 0.07, gain: 0.12, type: 'triangle' });
  },
  rare: (b: Bus) => [523, 784, 1047, 1568].forEach((f, i) => bell(b, f, 0.12 + i * 0.07, 0.11, 1.8)),
  mythic: (b: Bus) => {
    thump(b, 0.1, 0.6, 80);
    [392, 494, 587, 784, 988, 1175].forEach((f, i) => bell(b, f, 0.12 + i * 0.08, 0.12, 2.4));
    [196, 247, 294].forEach((f) => tone(b, { at: 0.1, f, dur: 2, gain: 0.05, type: 'sawtooth', attack: 0.3, reverb: 2 }));
  },
} satisfies Record<string, (b: Bus) => void>;

export type Sfx = keyof typeof RECIPES;
export const realmRecipe = (color: Realm) => REALM[color];

let bus: Bus | null = null;
const last = new Map<string, number>();

function run(name: string, recipe: (b: Bus) => void) {
  const { sound, volume } = useSettings.getState();
  if (!sound || volume <= 0 || document.hidden) return;
  // The same sound twice at once is only louder, not better
  const now = performance.now();
  if (now - (last.get(name) ?? -1000) < 45) return;
  last.set(name, now);
  try {
    if (!bus) bus = createBus(new AudioContext(), volume);
    const ctx = bus.ctx as AudioContext;
    // Browsers keep audio suspended until the first click or key press
    if (ctx.state === 'suspended') void ctx.resume();
    bus.dry.gain.value = volume * LEVEL;
    recipe(bus);
  } catch {
    // Audio is never worth breaking the game for
  }
}

export const playSfx = (name: Sfx) => run(name, RECIPES[name]);
export const playRealm = (color: Realm) => run(`realm-${color}`, REALM[color]);
