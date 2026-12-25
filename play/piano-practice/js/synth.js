/*
 * 간단한 피아노 소리 (Web Audio).
 * 실제 디지털 피아노가 있으면 그 소리를 쓰는 게 더 좋고, 이건 터치·자동 연주용이다.
 */
(function (global) {
  'use strict';

  function PianoSynth() {
    this.ctx = null;
    this.out = null;
    this.voices = new Map();
    this.sustain = false; // 서스테인 페달
    this.held = new Set(); // 페달 때문에 소리가 남아 있는 음
  }

  PianoSynth.prototype.ensure = function () {
    if (!this.ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.7;
      this.out.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };

  PianoSynth.prototype.noteOn = function (pitch, velocity) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.noteOff(pitch, 0.03);

    const now = ctx.currentTime;
    const freq = 440 * Math.pow(2, (pitch - 69) / 12);
    const v = Math.max(0.15, Math.min(1, (velocity || 90) / 127));
    const decay = Math.max(0.8, Math.min(5, 3.5 - (pitch - 60) * 0.045));

    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(12000, freq * (3 + 9 * v));

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.002;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    o1.connect(filter);
    o2.connect(g2).connect(filter);
    filter.connect(gain).connect(this.out);

    const peak = 0.05 + 0.3 * v;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(peak * 0.35, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + decay);

    o1.start(now);
    o2.start(now);
    o1.stop(now + decay + 0.05);
    o2.stop(now + decay + 0.05);

    const voice = { gain, oscs: [o1, o2] };
    this.voices.set(pitch, voice);
    o1.onended = () => {
      if (this.voices.get(pitch) === voice) this.voices.delete(pitch);
    };
  };

  PianoSynth.prototype.noteOff = function (pitch, release) {
    // 페달을 밟고 있으면 손을 떼도 소리를 남겨 둔다 (release 를 직접 준 경우는 바로 끈다)
    if (this.sustain && release === undefined) {
      if (this.voices.has(pitch)) this.held.add(pitch);
      return;
    }
    this.held.delete(pitch);
    const voice = this.voices.get(pitch);
    if (!voice || !this.ctx) return;
    this.voices.delete(pitch);
    const now = this.ctx.currentTime;
    const r = release || 0.18;
    const g = voice.gain.gain;
    if (g.cancelAndHoldAtTime) {
      g.cancelAndHoldAtTime(now);
    } else {
      const current = g.value;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(current, 0.0001), now);
    }
    g.setTargetAtTime(0, now, r / 4);
    voice.oscs.forEach((o) => {
      try { o.stop(now + r + 0.05); } catch (e) { /* 이미 멈춤 */ }
    });
  };

  // 박자 소리 (똑딱). 첫 박은 조금 높고 크게
  PianoSynth.prototype.click = function (strong) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = strong ? 1760 : 1175;
    g.gain.setValueAtTime(strong ? 0.14 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
    o.connect(g).connect(this.out);
    o.start(now);
    o.stop(now + 0.06);
  };

  PianoSynth.prototype.allOff = function () {
    this.held.clear();
    Array.from(this.voices.keys()).forEach((p) => this.noteOff(p, 0.05));
  };

  // 서스테인 페달 밟기/떼기. 떼면 페달로 남아 있던 음을 끈다
  PianoSynth.prototype.setSustain = function (on) {
    on = !!on;
    if (on === this.sustain) return;
    this.sustain = on;
    if (!on) {
      const list = Array.from(this.held);
      this.held.clear();
      list.forEach((p) => this.noteOff(p, 0.25));
    }
  };

  global.PianoSynth = PianoSynth;
})(typeof window !== 'undefined' ? window : globalThis);
