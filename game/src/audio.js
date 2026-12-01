// Emberfall Isle — sound, synthesized live with WebAudio. No audio files, so the
// game stays fully offline: every effect is a few oscillators shaped in code.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Browsers only allow audio after a gesture; call from the first key/click. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol = 0.3, lowpass = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  chop() { this.noise(0.09, 0.5, 900); this.tone(140, 0.08, 'triangle', 0.4, 70); }
  pickup() { this.tone(660, 0.09, 'sine', 0.4, 990); }
  eat() { this.tone(320, 0.1, 'sine', 0.35, 240); this.tone(420, 0.1, 'sine', 0.3, 300, 0.09); }
  hurt() { this.tone(180, 0.25, 'sawtooth', 0.4, 70); this.noise(0.15, 0.3, 500); }
  swing() { this.noise(0.12, 0.25, 2400); }
  hit() { this.tone(220, 0.1, 'square', 0.35, 110); this.noise(0.08, 0.3, 1400); }
  craft() { this.tone(523, 0.12, 'triangle', 0.4); this.tone(659, 0.12, 'triangle', 0.4, null, 0.1); this.tone(784, 0.18, 'triangle', 0.4, null, 0.2); }
  fire() { this.noise(0.5, 0.2, 700); this.tone(90, 0.4, 'sine', 0.25, 140); }
  howl() { this.tone(420, 0.9, 'sine', 0.22, 640); this.tone(640, 0.7, 'sine', 0.16, 380, 0.5); }
  dawn() { this.tone(392, 0.3, 'triangle', 0.35); this.tone(523, 0.3, 'triangle', 0.35, null, 0.2); this.tone(659, 0.5, 'triangle', 0.35, null, 0.4); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.4, null, i * 0.16)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.35, null, i * 0.22)); }
  drink() { this.tone(500, 0.08, 'sine', 0.3, 700); this.tone(600, 0.08, 'sine', 0.25, 800, 0.08); }
}
