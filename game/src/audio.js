// WebAudio synth for Emberline: prop engine, scoop splash, drop whoosh, fire crackle,
// stall/alarm beeps and a success chime. No audio files; starts on first gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Prop engine: two detuned saws through a lowpass, pitch follows throttle/speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 31;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
    return true;
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function burst({ seconds = 0.6, from = 900, to = 200, gain = 0.3, type = 'bandpass' }) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), ctx.currentTime + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
  }

  function tone(freq, seconds, gain = 0.16, type = 'sine', delay = 0) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + delay;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  return {
    start: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    engine(throttle, speed, flying) {
      if (!ctx || !engineOsc) return;
      const rpm = 48 + throttle * 58 + speed * 0.35;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineOsc._sub.frequency.setTargetAtTime(rpm / 2, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.055 + throttle * 0.05 : 0.012, ctx.currentTime, 0.12);
    },
    scoop() {
      burst({ seconds: 0.9, from: 1400, to: 500, gain: 0.22 });
    },
    tankFull() {
      tone(880, 0.16, 0.14);
      tone(1318, 0.22, 0.14, 'sine', 0.12);
    },
    drop() {
      burst({ seconds: 1.1, from: 700, to: 140, gain: 0.34, type: 'lowpass' });
    },
    splashHit(big) {
      burst({ seconds: 0.8, from: 1800, to: 300, gain: big ? 0.3 : 0.18 });
      if (big) tone(659, 0.18, 0.12);
    },
    crackle() {
      burst({ seconds: 0.16, from: 2600, to: 900, gain: 0.05, type: 'highpass' });
    },
    alarm() {
      tone(1046, 0.14, 0.13, 'square');
      tone(1046, 0.14, 0.13, 'square', 0.2);
    },
    stall() {
      tone(740, 0.12, 0.1, 'triangle');
    },
    thud() {
      burst({ seconds: 0.35, from: 220, to: 60, gain: 0.4, type: 'lowpass' });
    },
    success() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 0.15, 'sine', i * 0.13));
    },
    fail() {
      [392, 330, 262].forEach((f, i) => tone(f, 0.4, 0.14, 'triangle', i * 0.18));
    },
  };
}
