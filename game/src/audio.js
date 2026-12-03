// Monsoon GP — sound. WebAudio synth only, no audio files: an engine hum
// pitched with speed, a filtered-noise skid, countdown beeps, a checkpoint
// chime and a short finish fanfare. Created lazily on the first user gesture.

export const AudioSys = {
  ctx: null,
  muted: false,
  engineOsc: null,
  engineGain: null,
  skidGain: null,

  ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      this.ctx = null;
      return;
    }
    // Engine: two detuned saws through a lowpass, gain by throttle.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 90;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filt);
    osc2.connect(filt);
    filt.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    osc2.start();
    this.engineOsc2 = osc2;
    // Skid: looped noise buffer through a bandpass.
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    noise.start();
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
    return this.muted;
  },

  // Call every frame while racing: speed in px/s, drifting flag.
  update(speed, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const f = 55 + Math.abs(speed) * 0.42;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + Math.abs(speed) / 540 * 0.05 : 0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, t, 0.05);
  },

  beep(freq, dur = 0.12, type = 'square', vol = 0.12) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur);
  },

  countdownBeep(light) {
    this.beep(light >= 3 ? 880 : 440, light >= 3 ? 0.3 : 0.12);
  },

  chime() {
    this.beep(1318, 0.15, 'sine', 0.08);
    setTimeout(() => this.beep(1760, 0.2, 'sine', 0.07), 90);
  },

  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => this.beep(n, 0.28, 'triangle', 0.14), i * 140));
  },
};
