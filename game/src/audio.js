// Synthesised sound, one job: every sound the game makes, generated with
// WebAudio. No audio files are loaded.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseNode = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Engine drone: a low sawtooth plus filtered noise, both tied to throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass';
    oscFilter.frequency.value = 320;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(oscFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseNode = ctx.createBufferSource();
    noiseNode.buffer = buffer;
    noiseNode.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 420;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noiseNode.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
    noiseNode.start();
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function beep(freq, dur, type, vol, when = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock,
    // throttle 0..1, speed m/s: keep the drone alive while flying.
    engine(throttle, speed) {
      const c = ensure();
      if (!c || muted) return;
      if (c.state === 'suspended') return;
      const t = c.currentTime;
      engineOsc.frequency.setTargetAtTime(48 + throttle * 66 + speed * 0.4, t, 0.08);
      engineGain.gain.setTargetAtTime(0.02 + throttle * 0.05, t, 0.1);
      noiseGain.gain.setTargetAtTime(0.008 + speed * 0.0006, t, 0.1);
    },
    engineOff() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    ring() {
      beep(880, 0.35, 'sine', 0.22);
      beep(1318, 0.4, 'sine', 0.16, 0.07);
    },
    touchdown() {
      beep(140, 0.25, 'triangle', 0.3);
      beep(90, 0.3, 'sine', 0.25, 0.05);
    },
    crash() {
      beep(70, 0.7, 'sawtooth', 0.3);
      beep(45, 0.9, 'square', 0.2, 0.08);
    },
    warning() {
      beep(660, 0.12, 'square', 0.1);
    },
    click() {
      beep(520, 0.07, 'sine', 0.12);
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.engineOff();
      return muted;
    },
  };
}
