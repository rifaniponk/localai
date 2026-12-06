// Serpent Grove 3D — procedural Web Audio synth (no assets, safe mute toggle).
const PENTATONIC = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];

export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  _ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  unlock() {
    if (this._ensure() && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _chime(freq, t0, dur, gain, type = 'sine') {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  eat(combo = 1) {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const step = PENTATONIC[Math.min(PENTATONIC.length - 1, combo - 1)];
    const base = 523.25 * step; // C5 up the pentatonic with combo
    this._chime(base, t, 0.22, 0.5, 'sine');
    this._chime(base * 2, t + 0.02, 0.14, 0.18, 'triangle');
    this._chime(base * 0.5, t, 0.3, 0.22, 'sine');
  }

  turn() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const len = 0.06;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    const g = this.ctx.createGain();
    g.gain.value = 0.12;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
  }

  bonus() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    [659.25, 830.6, 987.77, 1318.5].forEach((f, i) => {
      this._chime(f, t + i * 0.09, 0.3, 0.4, 'triangle');
      this._chime(f * 2, t + i * 0.09, 0.18, 0.12, 'sine');
    });
  }

  gameover() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(98, t + 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.7);
  }

  win() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._chime(f, t + i * 0.12, 0.5, 0.35, 'triangle');
    });
  }
}