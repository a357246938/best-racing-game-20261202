// Ember Ridge Grand Prix — sound, generated live with WebAudio.
// No audio files: the engine is two detuned oscillators whose pitch follows
// speed, and skids are filtered noise. Created on the first user gesture, so
// the game stays silent (and error-free) until the player interacts.

import { kmh } from './physics.js';

export class EngineSound {
  constructor() {
    this.ctx = null;
    this.oscA = null;
    this.oscB = null;
    this.gain = null;
    this.skidGain = null;
    this.muted = false;
    this.ready = false;
  }

  ensure() {
    if (this.ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0;
      this.gain.connect(this.ctx.destination);
      this.oscA = this.ctx.createOscillator();
      this.oscA.type = 'sawtooth';
      this.oscA.frequency.value = 55;
      this.oscB = this.ctx.createOscillator();
      this.oscB.type = 'square';
      this.oscB.frequency.value = 28;
      const oscGain = this.ctx.createGain();
      oscGain.gain.value = 0.5;
      this.oscA.connect(oscGain);
      this.oscB.connect(oscGain);
      oscGain.connect(this.gain);
      this.oscA.start();
      this.oscB.start();
      // Skid noise: a looped noise buffer through a band-pass filter.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.8;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      noise.connect(filter);
      filter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      noise.start();
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  update(speedPxS, skidding, racing) {
    if (!this.ready || !this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const speed = Math.abs(kmh(speedPxS));
    const t = this.ctx.currentTime;
    const target = this.muted || !racing ? 0 : 0.05 + Math.min(0.075, speed / 2600);
    this.gain.gain.setTargetAtTime(target, t, 0.08);
    const freq = 52 + speed * 1.15;
    this.oscA.frequency.setTargetAtTime(freq, t, 0.06);
    this.oscB.frequency.setTargetAtTime(freq * 0.5 + 3, t, 0.06);
    const skid = this.muted ? 0 : skidding ? 0.06 : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
