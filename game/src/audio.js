// audio.js — every sound in DRIFTVALE is synthesised live with WebAudio:
// footsteps, the skiff's hum, quest chimes and a slow vale melody.
// No audio files, nothing to download.

export class ValeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.melodyTimer = 0;
    this.noteIndex = 0;
  }

  // Browsers only allow sound after a gesture; the first key or click
  // wakes the vale up.
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  step(onRoad) { this.tone(onRoad ? 140 : 95, 0.07, 'triangle', 0.05, 60); }
  mount() { this.tone(220, 0.35, 'sine', 0.14, 440); this.tone(330, 0.4, 'sine', 0.1, 660, 0.08); }
  dismount() { this.tone(440, 0.3, 'sine', 0.12, 196); }
  pickup() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.13, null, i * 0.07)); }
  questDone() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.15, null, i * 0.11)); }
  fanfare() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, null, i * 0.13)); }
  bump() { this.tone(90, 0.09, 'square', 0.05, 55); }
  uiClick() { this.tone(660, 0.08, 'sine', 0.08); }

  // A gentle pentatonic drift, one note every couple of seconds, quieter
  // at night. Called from the game loop with the frame's dt.
  update(dt, isNight) {
    if (!this.ctx || this.muted) return;
    this.melodyTimer -= dt;
    if (this.melodyTimer > 0) return;
    this.melodyTimer = isNight ? 3.4 : 2.3;
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
    const steps = [0, 2, 4, 3, 5, 4, 2, 1, 2, 4, 6, 5, 4, 2];
    const f = scale[steps[this.noteIndex % steps.length] % scale.length];
    this.noteIndex++;
    this.tone(f, 1.6, 'sine', isNight ? 0.035 : 0.05);
    this.tone(f / 2, 1.8, 'triangle', 0.025);
  }

  toggleMute() { this.muted = !this.muted; return this.muted; }
}
