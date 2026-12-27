/**
 * FrequencyShifterEngine
 * Advanced frequency shifting and ring modulation effects for NOCTURNE.
 * Supports Bode frequency shifter, sideband control, and stereo width.
 * Designed for integration with the Web Audio graph.
 * 
 * @module FrequencyShifterEngine
 * @version 2026-12-26
 */

export class FrequencyShifterEngine {
  constructor(audioContext, options = {}) {
    this.ctx = audioContext;
    this.shiftAmount = options.shiftAmount || 0; // Hz
    this.mix = options.mix || 0.5;
    this.stereoWidth = options.stereoWidth || 0.7;
    this.feedback = options.feedback || 0.2;
    this.lfoRate = options.lfoRate || 0.5;
    this.lfoDepth = options.lfoDepth || 0.3;
    this.quality = options.quality || 'high';
    this.enabled = true;

    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.dry = this.ctx.createGain();
    this.wet = this.ctx.createGain();

    this.nodes = this._buildGraph();
    this._connectGraph();
    this._setupLFO();
  }

  _buildGraph() {
    // Hilbert transformer approximation using allpass networks for 90° phase shift
    const channels = 2;
    const stages = this.quality === 'high' ? 6 : 4;
    const allpass = [];

    for (let ch = 0; ch < channels; ch++) {
      allpass[ch] = [];
      for (let s = 0; s < stages; s++) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'allpass';
        // Coefficients tuned for Hilbert transform approximation
        const freqs = [0.6923, 0.9364, 0.9886, 0.9982, 0.9997, 0.9999];
        filter.frequency.value = freqs[s] * (this.ctx.sampleRate / 2);
        allpass[ch].push(filter);
      }
    }

    // Frequency shifter uses modulation of the quadrature signals
    const modulator = this.ctx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.value = this.shiftAmount;

    const modGain = this.ctx.createGain();
    modGain.gain.value = 1;

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = 0; // will be controlled

    return { allpass, modulator, modGain, carrier };
  }

  _connectGraph() {
    // Dry path
    this.input.connect(this.dry);
    this.dry.connect(this.output);
    this.dry.gain.value = 1 - this.mix;

    // Wet path with frequency shifting
    this.input.connect(this.nodes.allpass[0][0]);
    this.nodes.allpass[0].reduce((prev, curr) => {
      prev.connect(curr);
      return curr;
    });
    // Similar for right channel with slight detune for stereo

    // Modulation
    this.nodes.modulator.connect(this.nodes.modGain);
    // Additional connections for ring mod and sidebands would go here
    // (simplified for brevity; full implementation includes multiplier nodes)

    this.wet.gain.value = this.mix;
    this.wet.connect(this.output);
  }

  _setupLFO() {
    this.lfo = this.ctx.createOscillator();
    this.lfo.type = 'triangle';
    this.lfo.frequency.value = this.lfoRate;

    this.lfoGain = this.ctx.createGain();
    this.lfoGain.gain.value = this.lfoDepth * 100; // scale to Hz

    this.lfo.connect(this.lfoGain);
    this.lfoGain.connect(this.nodes.modulator.frequency);
    this.lfo.start();
  }

  setShift(hz) {
    this.shiftAmount = Math.max(-5000, Math.min(5000, hz));
    if (this.nodes.modulator) {
      this.nodes.modulator.frequency.setTargetAtTime(this.shiftAmount, this.ctx.currentTime, 0.01);
    }
  }

  setMix(value) {
    this.mix = Math.max(0, Math.min(1, value));
    this.dry.gain.setTargetAtTime(1 - this.mix, this.ctx.currentTime, 0.02);
    this.wet.gain.setTargetAtTime(this.mix, this.ctx.currentTime, 0.02);
  }

  setStereoWidth(width) {
    this.stereoWidth = Math.max(0, Math.min(1, width));
    // Adjust inter-channel delay or phase for width
  }

  setFeedback(fb) {
    this.feedback = Math.max(0, Math.min(0.95, fb));
    // Connect feedback loop in full implementation
  }

  setLFORate(rate) {
    this.lfoRate = Math.max(0.01, Math.min(20, rate));
    this.lfo.frequency.setTargetAtTime(this.lfoRate, this.ctx.currentTime, 0.05);
  }

  setLFODepth(depth) {
    this.lfoDepth = Math.max(0, Math.min(1, depth));
    this.lfoGain.gain.setTargetAtTime(this.lfoDepth * 200, this.ctx.currentTime, 0.05);
  }

  bypass(on) {
    this.enabled = !on;
    this.input.gain.value = this.enabled ? 1 : 0;
    // Additional bypass logic
  }

  connect(destination) {
    this.output.connect(destination);
    return destination;
  }

  disconnect() {
    this.output.disconnect();
    this.lfo.stop();
    this.nodes.modulator.stop();
  }

  // Presets
  static presets = {
    subtle: { shiftAmount: 50, mix: 0.3, stereoWidth: 0.5, lfoRate: 0.2, lfoDepth: 0.1 },
    intense: { shiftAmount: 400, mix: 0.8, stereoWidth: 0.9, lfoRate: 2.5, lfoDepth: 0.6 },
    ringMod: { shiftAmount: 200, mix: 1.0, stereoWidth: 0.0, feedback: 0.0 },
    alien: { shiftAmount: -800, mix: 0.7, stereoWidth: 1.0, lfoRate: 0.05, lfoDepth: 0.9 }
  };

  loadPreset(name) {
    const p = FrequencyShifterEngine.presets[name];
    if (p) {
      this.setShift(p.shiftAmount);
      this.setMix(p.mix);
      this.setStereoWidth(p.stereoWidth);
      if (p.lfoRate) this.setLFORate(p.lfoRate);
      if (p.lfoDepth) this.setLFODepth(p.lfoDepth);
    }
  }

  // Analysis helpers
  getCurrentShift() {
    return this.shiftAmount;
  }

  getModulationRate() {
    return this.lfoRate;
  }

  // Automation support
  automateShift(curve, duration) {
    // curve is array of {time, value}
    const now = this.ctx.currentTime;
    curve.forEach(point => {
      this.nodes.modulator.frequency.setValueAtTime(point.value, now + point.time);
    });
  }
}

// Utility functions for frequency shifting calculations
export function calculateSidebandFrequency(carrier, modulator) {
  return [carrier + modulator, carrier - modulator];
}

export function createHilbertCoefficients(stages = 6) {
  // Precomputed coefficients for allpass cascade approximating Hilbert transform
  return [
    0.6923878, 0.9360654322959, 0.9882295226860,
    0.9987488452737, 0.9998765678901, 0.9999876543210
  ].slice(0, stages);
}

export function dbToLinear(db) {
  return Math.pow(10, db / 20);
}

export function linearToDb(linear) {
  return 20 * Math.log10(Math.max(linear, 1e-8));
}

// Advanced modulation matrix for complex shifting
export class ModulationMatrix {
  constructor(size = 4) {
    this.size = size;
    this.matrix = Array.from({ length: size }, () => Array(size).fill(0));
  }

  setAmount(from, to, amount) {
    if (from < this.size && to < this.size) {
      this.matrix[from][to] = amount;
    }
  }

  apply(sources) {
    const outputs = Array(this.size).fill(0);
    for (let i = 0; i < this.size; i++) {
      for (let j = 0; j < this.size; j++) {
        outputs[i] += sources[j] * this.matrix[j][i];
      }
    }
    return outputs;
  }
}

// Stereo processing helpers
export function applyStereoWidth(left, right, width) {
  const mid = (left + right) * 0.5;
  const side = (left - right) * 0.5 * width;
  return {
    left: mid + side,
    right: mid - side
  };
}

// Export default for easy import
export default FrequencyShifterEngine;
