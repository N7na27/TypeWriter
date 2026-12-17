// All sounds are synthesized with WebAudio: no audio files to load.
class Sound {
  constructor() { this.on = true; this.ctx = null; this.buf = null; }
  ac() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const len = this.ctx.sampleRate * 0.5;
      this.buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  burst({ dur = 0.05, freq = 2000, q = 1, gain = 0.3, type = 'bandpass', when = 0 }) {
    if (!this.on) return;
    const c = this.ac(), t = c.currentTime + when;
    const n = c.createBufferSource(); n.buffer = this.buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    n.connect(f).connect(g).connect(c.destination);
    n.start(t, Math.random() * 0.4); n.stop(t + dur + 0.01);
  }
  tone({ freq = 880, dur = 0.3, gain = 0.15, type = 'sine', when = 0 }) {
    if (!this.on) return;
    const c = this.ac(), t = c.currentTime + when;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  key(vol = 1) {
    this.burst({ dur: 0.03, freq: 1700 + Math.random() * 900, q: 2.5, gain: 0.32 * vol });
    this.burst({ dur: 0.07, freq: 260 + Math.random() * 90, q: 1.2, gain: 0.3 * vol, type: 'lowpass', when: 0.004 });
  }
  space() { this.burst({ dur: 0.07, freq: 420, q: 1, gain: 0.3, type: 'lowpass' }); this.burst({ dur: 0.03, freq: 1400, q: 2, gain: 0.12 }); }
  bell() { this.tone({ freq: 2093, dur: 1.3, gain: 0.12 }); this.tone({ freq: 4186, dur: 0.7, gain: 0.04 }); }
  carriage() {
    for (let i = 0; i < 16; i++) this.burst({ dur: 0.018, freq: 2600 + i * 50, q: 5, gain: 0.1, when: i * 0.022 });
    this.burst({ dur: 0.09, freq: 380, q: 1, gain: 0.35, type: 'lowpass', when: 0.37 });
  }
  printer(seconds) {
    if (!this.on) return;
    const steps = Math.floor(seconds / 0.05);
    for (let i = 0; i < steps; i++) this.burst({ dur: 0.035, freq: 900 + (i % 3) * 90, q: 7, gain: 0.07, when: i * 0.05 });
    const c = this.ac(), t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 96;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.1); g.gain.setValueAtTime(0.035, t + seconds - 0.1); g.gain.linearRampToValueAtTime(0.0001, t + seconds);
    o.connect(f).connect(g).connect(c.destination); o.start(t); o.stop(t + seconds + 0.05);
  }
  tear() { for (let i = 0; i < 12; i++) this.burst({ dur: 0.03, freq: 2500 + Math.random() * 3500, q: 0.7, gain: 0.2, type: 'highpass', when: i * 0.016 + Math.random() * 0.01 }); }
  blip() { this.tone({ freq: 880, dur: 0.16, gain: 0.07 }); this.tone({ freq: 1320, dur: 0.24, gain: 0.06, when: 0.13 }); }
  shutter() { this.burst({ dur: 0.03, freq: 3200, q: 1, gain: 0.4 }); this.burst({ dur: 0.06, freq: 1100, q: 1, gain: 0.3, when: 0.07 }); }
  tick() { this.tone({ freq: 1200, dur: 0.05, gain: 0.05, type: 'square' }); }
  tap() { this.burst({ dur: 0.05, freq: 1400, q: 3, gain: 0.22 }); this.burst({ dur: 0.08, freq: 300, q: 1, gain: 0.15, type: 'lowpass', when: 0.01 }); }
}
export const sound = new Sound();
