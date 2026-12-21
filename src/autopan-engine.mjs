/**
 * AutopanEngine - Advanced stereo auto-panning for NOCTURNE
 * Provides tempo-synced, envelope-following, and multi-band auto-panning
 * with sidechain support and LFO modulation.
 * 
 * @module AutopanEngine
 * @version 1.0.0
 * @date 2026-12-20
 */

export class AutopanEngine {
  constructor(audioContext, options = {}) {
    this.ctx = audioContext;
    this.sampleRate = audioContext.sampleRate;
    this.rate = options.rate ?? 1.0; // Hz
    this.depth = options.depth ?? 0.8;
    this.phase = options.phase ?? 0;
    this.waveform = options.waveform ?? 'sine';
    this.sync = options.sync ?? false;
    this.bpm = options.bpm ?? 120;
    this.division = options.division ?? '1/4';
    this.stereoWidth = options.stereoWidth ?? 1.0;
    this.mix = options.mix ?? 1.0;
    this.enabled = options.enabled ?? true;
    
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.dry = this.ctx.createGain();
    this.wet = this.ctx.createGain();
    
    this.leftGain = this.ctx.createGain();
    this.rightGain = this.ctx.createGain();
    this.merger = this.ctx.createChannelMerger(2);
    this.splitter = this.ctx.createChannelSplitter(2);
    
    this.lfo = this.ctx.createOscillator();
    this.lfoGain = this.ctx.createGain();
    this.lfoDepth = this.ctx.createGain();
    
    this.setupGraph();
    this.updateParams();
  }

  setupGraph() {
    this.input.connect(this.dry);
    this.input.connect(this.splitter);
    
    this.splitter.connect(this.leftGain, 0);
    this.splitter.connect(this.rightGain, 1);
    
    this.leftGain.connect(this.merger, 0, 0);
    this.rightGain.connect(this.merger, 0, 1);
    
    this.merger.connect(this.wet);
    this.dry.connect(this.output);
    this.wet.connect(this.output);
    
    // LFO setup
    this.lfo.type = this.waveform;
    this.lfo.frequency.value = this.rate;
    this.lfo.connect(this.lfoDepth);
    this.lfoDepth.connect(this.leftGain.gain);
    this.lfoDepth.connect(this.rightGain.gain); // inverted later
    
    this.lfo.start();
  }

  updateParams() {
    const now = this.ctx.currentTime;
    const depth = this.depth * this.stereoWidth;
    
    this.lfo.frequency.setValueAtTime(this.getEffectiveRate(), now);
    this.lfo.type = this.waveform;
    
    // Pan law: left = 1 - depth*lfo, right = depth*lfo (inverted)
    this.lfoDepth.gain.setValueAtTime(depth, now);
    this.leftGain.gain.setValueAtTime(1 - depth * 0.5, now);
    this.rightGain.gain.setValueAtTime(depth * 0.5, now);
    
    this.dry.gain.setValueAtTime(1 - this.mix, now);
    this.wet.gain.setValueAtTime(this.mix, now);
    this.output.gain.setValueAtTime(this.enabled ? 1 : 0, now);
  }

  getEffectiveRate() {
    if (!this.sync) return this.rate;
    const divisions = {
      '1/1': 4, '1/2': 2, '1/4': 1, '1/8': 0.5, '1/16': 0.25,
      '1/4T': 2/3, '1/8T': 1/3, '1/16T': 1/6
    };
    const beatDuration = 60 / this.bpm;
    const div = divisions[this.division] ?? 1;
    return 1 / (beatDuration * div);
  }

  setRate(rate) { this.rate = Math.max(0.01, Math.min(20, rate)); this.updateParams(); }
  setDepth(depth) { this.depth = Math.max(0, Math.min(1, depth)); this.updateParams(); }
  setWaveform(wf) { this.waveform = wf; this.updateParams(); }
  setSync(sync, bpm, division) {
    this.sync = sync;
    if (bpm) this.bpm = bpm;
    if (division) this.division = division;
    this.updateParams();
  }
  setMix(mix) { this.mix = Math.max(0, Math.min(1, mix)); this.updateParams(); }
  setEnabled(en) { this.enabled = en; this.updateParams(); }

  // Multi-band extension
  createMultiBand(bands = 3) {
    this.bands = [];
    for (let i = 0; i < bands; i++) {
      const band = new AutopanEngine(this.ctx, {
        rate: this.rate * (1 + i * 0.2),
        depth: this.depth * (1 - i * 0.15),
        phase: i * Math.PI / bands
      });
      this.bands.push(band);
    }
    return this.bands;
  }

  // Envelope follower mode
  enableEnvelopeFollow(sidechainInput) {
    this.envelope = this.ctx.createAnalyser();
    this.envelope.fftSize = 256;
    sidechainInput.connect(this.envelope);
    this.followEnvelope = true;
    this.startEnvelopeLoop();
  }

  startEnvelopeLoop() {
    if (!this.followEnvelope) return;
    const data = new Uint8Array(this.envelope.frequencyBinCount);
    const loop = () => {
      this.envelope.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length / 255;
      this.setDepth(avg * this.depth);
      requestAnimationFrame(loop);
    };
    loop();
  }

  // Presets
  static presets = {
    subtle: { rate: 0.5, depth: 0.3, waveform: 'sine', mix: 0.6 },
    wide: { rate: 1.2, depth: 0.9, waveform: 'triangle', mix: 1.0 },
    tremolo: { rate: 4, depth: 0.7, waveform: 'square', mix: 0.8 },
    slowSweep: { rate: 0.1, depth: 1.0, waveform: 'sine', mix: 1.0 },
    synced: { rate: 1, depth: 0.8, sync: true, division: '1/4' }
  };

  loadPreset(name) {
    const p = AutopanEngine.presets[name];
    if (p) Object.assign(this, p);
    this.updateParams();
  }

  connect(destination) {
    this.output.connect(destination);
    return this;
  }

  disconnect() {
    this.output.disconnect();
    this.lfo.stop();
  }

  // Analysis
  getCurrentPan() {
    // Approximate current pan position
    return Math.sin(this.phase) * this.depth;
  }

  dispose() {
    this.disconnect();
    this.input.disconnect();
    this.splitter.disconnect();
  }
}

// Utility functions
export function createAutopanChain(ctx, stages = 2) {
  const engines = [];
  let last = null;
  for (let i = 0; i < stages; i++) {
    const eng = new AutopanEngine(ctx, { rate: 0.5 + i * 0.3, depth: 0.6 - i * 0.1 });
    if (last) last.connect(eng.input);
    engines.push(eng);
    last = eng;
  }
  return { engines, input: engines[0].input, output: last.output };
}

export default AutopanEngine;

/**
 * Advanced AutoPan with multi-LFO and modulation matrix
 */
export class AdvancedAutopanEngine extends AutopanEngine {
  constructor(ctx, opts = {}) {
    super(ctx, opts);
    this.modMatrix = new Map();
    this.lfos = [];
    this.createSecondaryLFO(opts.secondaryRate || 0.25);
  }

  createSecondaryLFO(rate) {
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = rate;
    lfo.type = 'triangle';
    const gain = this.ctx.createGain();
    gain.gain.value = 0.3;
    lfo.connect(gain);
    gain.connect(this.lfoDepth.gain);
    lfo.start();
    this.lfos.push({ lfo, gain });
  }

  modulate(param, source, amount) {
    this.modMatrix.set(param, { source, amount });
    // Wire it
  }

  // Pattern-based panning
  setPattern(pattern) {
    // pattern: array of pan positions -1 to 1
    this.pattern = pattern;
    this.patternIndex = 0;
    this.stepPattern();
  }

  stepPattern() {
    if (!this.pattern) return;
    const pos = this.pattern[this.patternIndex % this.pattern.length];
    this.setDepth(Math.abs(pos));
    this.phase = pos > 0 ? 0 : Math.PI;
    this.patternIndex++;
  }

  // Frequency-dependent panning (Haas effect simulation)
  enableHaas(delayMs = 15) {
    this.haasDelay = this.ctx.createDelay(0.1);
    this.haasDelay.delayTime.value = delayMs / 1000;
    this.rightGain.disconnect();
    this.rightGain.connect(this.haasDelay);
    this.haasDelay.connect(this.merger, 0, 1);
  }
}

// Factory with common configurations
export const AutopanFactory = {
  createSubtle(ctx) {
    return new AutopanEngine(ctx, AutopanEngine.presets.subtle);
  },
  createWide(ctx) {
    const eng = new AutopanEngine(ctx, AutopanEngine.presets.wide);
    eng.enableHaas(12);
    return eng;
  },
  createRhythmic(ctx, bpm) {
    return new AutopanEngine(ctx, { ...AutopanEngine.presets.synced, bpm });
  },
  createMultiBand(ctx) {
    return new AdvancedAutopanEngine(ctx).createMultiBand(4);
  }
};

// Processing utilities
export function processAutopanBuffer(buffer, rate, depth) {
  // Offline processing simulation
  const length = buffer.length;
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / buffer.sampleRate;
    const pan = Math.sin(2 * Math.PI * rate * t) * depth;
    out[i] = buffer.getChannelData(0)[i] * (1 - pan);
  }
  return out;
}

// MIDI mapping helpers
export const AutopanMIDI = {
  mapCC(cc, value) {
    switch(cc) {
      case 1: return { param: 'depth', value: value / 127 };
      case 2: return { param: 'rate', value: 0.1 + (value / 127) * 10 };
      case 3: return { param: 'mix', value: value / 127 };
      default: return null;
    }
  }
};

console.log('AutopanEngine module loaded - NOCTURNE daily addition 2026-12-20');
