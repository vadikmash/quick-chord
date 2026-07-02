/* Web Audio synth engine: instruments, note scheduling and a bar sequencer. */
(function (global) {
  'use strict';

  const midiToFreq = global.Music.midiToFreq;

  // Instrument definitions. Each describes how a single note is synthesised.
  // `voices` layer oscillators; envelope controls amplitude over time.
  const INSTRUMENTS = {
    piano: {
      label: 'Grand Piano',
      icon: '🎹',
      voices: [
        { type: 'triangle', gain: 0.6, detune: 0 },
        { type: 'sine', gain: 0.4, detune: 0 },
        { type: 'triangle', gain: 0.15, detune: 8 }
      ],
      env: { attack: 0.004, decay: 1.6, sustain: 0.0, release: 0.4 },
      filter: { type: 'lowpass', freq: 4200, q: 0.6 },
      hold: false
    },
    epiano: {
      label: 'Electric Piano',
      icon: '🎼',
      voices: [
        { type: 'sine', gain: 0.7, detune: 0 },
        { type: 'sine', gain: 0.25, detune: 0, ratio: 2 },
        { type: 'triangle', gain: 0.15, detune: -6 }
      ],
      env: { attack: 0.006, decay: 1.2, sustain: 0.12, release: 0.5 },
      filter: { type: 'lowpass', freq: 3200, q: 0.7 },
      tremolo: { rate: 5.2, depth: 0.18 },
      hold: false
    },
    guitar: {
      label: 'Nylon Guitar',
      icon: '🎸',
      pluck: true, // Karplus-Strong style pluck
      env: { attack: 0.002, decay: 2.2, sustain: 0.0, release: 0.3 },
      filter: { type: 'lowpass', freq: 3600, q: 0.4 },
      hold: false
    },
    organ: {
      label: 'Drawbar Organ',
      icon: '🎵',
      voices: [
        { type: 'sine', gain: 0.5, ratio: 1 },
        { type: 'sine', gain: 0.28, ratio: 2 },
        { type: 'sine', gain: 0.16, ratio: 3 },
        { type: 'sine', gain: 0.1, ratio: 4 }
      ],
      env: { attack: 0.02, decay: 0.05, sustain: 0.85, release: 0.12 },
      filter: { type: 'lowpass', freq: 5200, q: 0.4 },
      hold: true
    },
    pad: {
      label: 'Warm Synth Pad',
      icon: '🌫️',
      voices: [
        { type: 'sawtooth', gain: 0.35, detune: -8 },
        { type: 'sawtooth', gain: 0.35, detune: 8 },
        { type: 'triangle', gain: 0.25, detune: 0 }
      ],
      env: { attack: 0.45, decay: 0.6, sustain: 0.75, release: 0.9 },
      filter: { type: 'lowpass', freq: 2000, q: 0.9, sweepTo: 3400, sweepTime: 1.2 },
      hold: true
    }
  };

  // Playing styles determine when notes fire within a bar (4 beats).
  const PATTERNS = {
    block:   { label: 'Block chord (hold)' },
    strum:   { label: 'Strum on 1 & 3' },
    arp_up:  { label: 'Arpeggio up' },
    arp_dn:  { label: 'Arpeggio down' },
    pulse:   { label: 'Quarter-note pulse' },
    waltz:   { label: 'Waltz (bass + chord)' }
  };

  function Engine() {
    this.ctx = null;
    this.master = null;
    this.instrument = 'piano';
    this.pattern = 'block';
    this.volume = 0.8;
    this.playBass = true;
    this.metronome = false;
    this.bpm = 100;

    this._timer = null;
    this._nextBarTime = 0;
    this._barIndex = 0;
    this._bars = [];
    this._loop = true;
    this._onBar = null;   // callback(index)
    this._onStop = null;
    this.playing = false;
  }

  Engine.prototype._ensureCtx = function () {
    if (!this.ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };

  Engine.prototype.setVolume = function (v) {
    this.volume = v;
    if (this.master) {
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
    }
  };

  // Play a single note at absolute audio-context time `when` for `dur` seconds.
  Engine.prototype.playNote = function (midi, when, dur, instKey, velocity) {
    const ctx = this._ensureCtx();
    const inst = INSTRUMENTS[instKey || this.instrument];
    const vel = velocity == null ? 0.9 : velocity;
    const freq = midiToFreq(midi);
    const env = inst.env;

    const amp = ctx.createGain();
    amp.gain.value = 0;

    // Optional low-pass filter shaping the timbre.
    let node = amp;
    let filter = null;
    if (inst.filter) {
      filter = ctx.createBiquadFilter();
      filter.type = inst.filter.type;
      filter.frequency.value = inst.filter.freq;
      filter.Q.value = inst.filter.q || 0.7;
      if (inst.filter.sweepTo) {
        filter.frequency.setValueAtTime(inst.filter.freq, when);
        filter.frequency.linearRampToValueAtTime(
          inst.filter.sweepTo, when + (inst.filter.sweepTime || 1)
        );
      }
      amp.connect(filter);
      node = filter;
    }
    node.connect(this.master);

    const sources = [];

    if (inst.pluck) {
      // Karplus-Strong: filtered noise burst fed through a delay = plucked string.
      this._pluck(freq, when, dur, amp, sources);
    } else {
      inst.voices.forEach((v) => {
        const osc = ctx.createOscillator();
        osc.type = v.type;
        const f = v.ratio ? freq * v.ratio : freq;
        osc.frequency.value = f;
        if (v.detune) osc.detune.value = v.detune;
        const vg = ctx.createGain();
        vg.gain.value = v.gain;
        osc.connect(vg);
        vg.connect(amp);
        sources.push(osc);
      });
    }

    // Optional tremolo (amplitude LFO) for e-piano feel.
    if (inst.tremolo) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = inst.tremolo.rate;
      lfoGain.gain.value = inst.tremolo.depth;
      lfo.connect(lfoGain);
      lfoGain.connect(amp.gain);
      lfo.start(when);
      lfo.stop(when + dur + env.release + 0.1);
    }

    // ADSR amplitude envelope.
    const peak = vel;
    const sustainLevel = peak * env.sustain;
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(peak, when + env.attack);
    if (inst.hold) {
      amp.gain.linearRampToValueAtTime(Math.max(sustainLevel, 0.0001), when + env.attack + env.decay);
      amp.gain.setValueAtTime(Math.max(sustainLevel, 0.0001), when + dur);
      amp.gain.linearRampToValueAtTime(0.0001, when + dur + env.release);
    } else {
      // Percussive: decay toward zero regardless of note length.
      amp.gain.setTargetAtTime(0.0001, when + env.attack, env.decay / 3);
    }

    const stopAt = when + dur + env.release + 0.2;
    sources.forEach((s) => {
      try { s.start(when); s.stop(stopAt); } catch (e) { /* already scheduled */ }
    });
  };

  // Karplus-Strong plucked-string synthesis.
  Engine.prototype._pluck = function (freq, when, dur, dest, sources) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const burstLen = Math.floor(sr * 0.03);
    const buffer = ctx.createBuffer(1, burstLen, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < burstLen; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const delay = ctx.createDelay(1);
    delay.delayTime.value = 1 / freq;

    const fb = ctx.createGain();
    fb.gain.value = 0.965; // decay of the string

    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = Math.min(freq * 6, 6000);

    noise.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    delay.connect(dest);

    noise.start(when);
    noise.stop(when + 0.03);
    // Keep references so the graph isn't garbage-collected mid-note.
    sources.push(noise);
    setTimeout(function () {
      try { delay.disconnect(); fb.disconnect(); damp.disconnect(); } catch (e) {}
    }, (when - ctx.currentTime + dur + 1.5) * 1000);
  };

  // Schedule all notes for one bar (chord) starting at `barStart`.
  Engine.prototype._scheduleBar = function (chord, barStart) {
    if (!chord) return; // empty bar = rest
    const spb = 60 / this.bpm;          // seconds per beat
    const barLen = spb * 4;
    const notes = chord.notes;
    const inst = INSTRUMENTS[this.instrument];

    const strumSpread = 0.045;

    switch (this.pattern) {
      case 'block':
        notes.forEach((n, i) => this.playNote(n, barStart + i * 0.012, barLen * 0.98, null, 0.85));
        break;
      case 'strum':
        [0, 2].forEach((beat) => {
          notes.forEach((n, i) =>
            this.playNote(n, barStart + beat * spb + i * strumSpread, spb * 2 * 0.95, null, 0.8)
          );
        });
        break;
      case 'arp_up':
        notes.forEach((n, i) =>
          this.playNote(n, barStart + i * spb, spb * 0.95, null, 0.85)
        );
        break;
      case 'arp_dn':
        notes.slice().reverse().forEach((n, i) =>
          this.playNote(n, barStart + i * spb, spb * 0.95, null, 0.85)
        );
        break;
      case 'pulse':
        for (let b = 0; b < 4; b++) {
          notes.forEach((n, i) =>
            this.playNote(n, barStart + b * spb + i * 0.008, spb * 0.85, null, 0.7)
          );
        }
        break;
      case 'waltz':
        // bass on 1, chord on 2 and 3
        if (this.playBass) this.playNote(chord.bass, barStart, spb * 0.9, null, 0.9);
        [1, 2].forEach((beat) =>
          notes.forEach((n, i) =>
            this.playNote(n, barStart + beat * spb + i * 0.01, spb * 0.9, null, 0.7)
          )
        );
        break;
      default:
        notes.forEach((n) => this.playNote(n, barStart, barLen * 0.98));
    }

    // Bass line (skip for waltz which handles its own bass).
    if (this.playBass && this.pattern !== 'waltz') {
      this.playNote(chord.bass, barStart, barLen * 0.98, this.instrument, 0.9);
    }

    // Metronome click on each beat.
    if (this.metronome) {
      for (let b = 0; b < 4; b++) this._click(barStart + b * spb, b === 0);
    }
  };

  Engine.prototype._click = function (when, accent) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = accent ? 1600 : 1000;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(accent ? 0.25 : 0.15, when + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    osc.connect(g);
    g.connect(this.master);
    osc.start(when);
    osc.stop(when + 0.06);
  };

  // --- Sequencer -----------------------------------------------------------
  Engine.prototype.play = function (bars, opts) {
    this._ensureCtx();
    this.stop(true);
    this._bars = bars.slice();
    this._loop = opts && opts.loop;
    this._onBar = opts && opts.onBar;
    this._onStop = opts && opts.onStop;
    if (!this._bars.length) return;

    this.playing = true;
    this._barIndex = 0;
    const spb = 60 / this.bpm;
    this._nextBarTime = this.ctx.currentTime + 0.12;

    const self = this;
    const lookahead = 0.1;      // seconds to schedule ahead
    const interval = 25;        // ms between scheduler ticks

    this._timer = setInterval(function () {
      const barLen = (60 / self.bpm) * 4;
      while (self._nextBarTime < self.ctx.currentTime + lookahead) {
        const idx = self._barIndex;
        const chord = self._bars[idx];
        self._scheduleBar(chord, self._nextBarTime);
        const barTime = self._nextBarTime;
        if (self._onBar) {
          const delay = (barTime - self.ctx.currentTime) * 1000;
          setTimeout(function () {
            if (self.playing) self._onBar(idx);
          }, Math.max(0, delay));
        }
        self._nextBarTime += barLen;
        self._barIndex++;
        if (self._barIndex >= self._bars.length) {
          if (self._loop) {
            self._barIndex = 0;
          } else {
            // schedule stop after the final bar finishes
            const endDelay = (self._nextBarTime - self.ctx.currentTime) * 1000;
            setTimeout(function () { self.stop(); }, endDelay + 50);
            clearInterval(self._timer);
            self._timer = null;
            return;
          }
        }
      }
    }, interval);
  };

  Engine.prototype.stop = function (silent) {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this.playing = false;
    if (!silent && this._onStop) this._onStop();
  };

  global.SynthEngine = Engine;
  global.INSTRUMENTS = INSTRUMENTS;
  global.PATTERNS = PATTERNS;
})(window);
