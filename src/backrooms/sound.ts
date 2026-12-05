let context: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(frequency: number, duration: number, volume: number, endFrequency = frequency, type: OscillatorType = "sine") {
  const ctx = audio(); if (!ctx) return;
  const oscillator = ctx.createOscillator(), gain = ctx.createGain();
  oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), ctx.currentTime + duration);
  gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  oscillator.connect(gain).connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration);
}

function noise(duration: number, volume: number) {
  const ctx = audio(); if (!ctx) return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
  source.buffer = buffer; filter.type = "lowpass"; filter.frequency.value = 900;
  gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  source.connect(filter).connect(gain).connect(ctx.destination); source.start();
}

export function gameSound(kind: "noise" | "scare" | "shot" | "flash" | "spawn" | "break") {
  if (kind === "noise") { noise(.45, .08); tone(74, .6, .035, 42); }
  if (kind === "scare") { noise(.7, .22); tone(130, .8, .16, 32, "sawtooth"); }
  if (kind === "shot") { noise(.12, .28); tone(110, .16, .15, 45, "square"); }
  if (kind === "flash") { noise(.3, .18); tone(1800, .45, .12, 240); }
  if (kind === "spawn") { tone(58, 1.4, .12, 28, "sawtooth"); }
  if (kind === "break") { noise(.35, .16); tone(90, .25, .07, 45, "square"); }
}
