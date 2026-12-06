let context: AudioContext | null = null;
let bus: GainNode | null = null;
let analyser: AnalyserNode | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  if (!context) {
    context = new AudioContext(); bus = context.createGain(); bus.gain.value = .6;
    const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -6; limiter.ratio.value = 12;
    analyser = context.createAnalyser(); analyser.fftSize = 512;
    bus.connect(limiter).connect(analyser).connect(context.destination);
  }
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(frequency: number, duration: number, volume: number, endFrequency = frequency, type: OscillatorType = "sine") {
  const ctx = audio(); if (!ctx) return;
  const oscillator = ctx.createOscillator(), gain = ctx.createGain();
  oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), ctx.currentTime + duration);
  gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  oscillator.connect(gain).connect(bus ?? ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration);
}

function noise(duration: number, volume: number) {
  const ctx = audio(); if (!ctx) return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
  source.buffer = buffer; filter.type = "lowpass"; filter.frequency.value = 900;
  gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  source.connect(filter).connect(gain).connect(bus ?? ctx.destination); source.start();
}

export function unlockAudio() { audio(); }
export function audioLevel() {
  if (!analyser) return { state: context?.state ?? "off", peak: 0 };
  const samples = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(samples);
  return { state: context?.state, peak: Math.max(...samples.map(Math.abs)) };
}
export function gameSound(kind: "noise" | "scare" | "shot" | "flash" | "spawn" | "break" | "step" | "jump" | "land" | "empty" | "pickup" | "search" | "vent" | "ui") {
  if (typeof document !== "undefined" && document.hidden) return;
  if (kind === "step") { noise(.08, .045); tone(85, .08, .025, 40); }
  if (kind === "jump") noise(.13, .035);
  if (kind === "land") { noise(.15, .07); tone(72, .14, .05, 30); }
  if (kind === "empty" || kind === "ui") noise(.035, .045);
  if (kind === "pickup") { tone(580, .08, .04, 850); noise(.08, .02); }
  if (kind === "search") { noise(.25, .06); tone(150, .12, .025, 65); }
  if (kind === "vent") { noise(.12, .04); tone(190, .14, .025, 75); }
  if (kind === "noise") { noise(.45, .08); tone(74, .6, .035, 42); }
  if (kind === "scare") { noise(.7, .22); tone(130, .8, .16, 32, "sawtooth"); }
  if (kind === "shot") { noise(.12, .28); tone(110, .16, .15, 45, "square"); }
  if (kind === "flash") { noise(.3, .18); tone(1800, .45, .12, 240); }
  if (kind === "spawn") { tone(58, 1.4, .12, 28, "sawtooth"); }
  if (kind === "break") { noise(.35, .16); tone(90, .25, .07, 45, "square"); }
}
