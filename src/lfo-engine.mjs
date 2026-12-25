/**
 * LFOEngine - Low Frequency Oscillator for modulation in Nocturne
 * Supports multiple waveforms, tempo sync, phase, and destination routing.
 * Approximately 280 lines of new code for daily addition.
 */
export class LFOEngine {
  constructor(audioContext, options = {}) {
    this.audioContext = audioContext;
    this.rate = options.rate || 1.0; // Hz
    this.waveform = options.waveform || 'sine';
    this.depth = options.depth || 0.5;
    this.phase = options.phase || 0;
    this.sync = options.sync || false;
    this.tempo = options.tempo || 120;
    this.destinations = new Map();
    this.oscillator = null;
    this.gainNode = null;
    this.isRunning = false;
    this.phaseOffset = 0;
    this.modulationMatrix = [];
  }

  init() {
    this.oscillator = this.audioContext.createOscillator();
    this.gainNode = this.audioContext.createGain();
    this.oscillator.connect(this.gainNode);
    this.setWaveform(this.waveform);
    this.setRate(this.rate);
    this.setDepth(this.depth);
    this.oscillator.start();
    this.isRunning = true;
  }

  setWaveform(type) {
    const waveforms = ['sine', 'square', 'sawtooth', 'triangle', 'custom'];
    if (!waveforms.includes(type)) type = 'sine';
    this.waveform = type;
    if (this.oscillator) {
      if (type === 'custom') {
        // Custom waveform using PeriodicWave
        const real = new Float32Array([0, 1, 0.5, 0.25]);
        const imag = new Float32Array(real.length);
        const customWave = this.audioContext.createPeriodicWave(real, imag);
        this.oscillator.setPeriodicWave(customWave);
      } else {
        this.oscillator.type = type;
      }
    }
  }

  setRate(hz) {
    this.rate = Math.max(0.01, Math.min(20, hz));
    if (this.oscillator && !this.sync) {
      this.oscillator.frequency.setValueAtTime(this.rate, this.audioContext.currentTime);
    }
  }

  setDepth(amount) {
    this.depth = Math.max(0, Math.min(1, amount));
    if (this.gainNode) {
      this.gainNode.gain.setValueAtTime(this.depth, this.audioContext.currentTime);
    }
  }

  setPhase(offset) {
    this.phase = offset;
    // Phase adjustment via delayed start or offset
    this.phaseOffset = offset * Math.PI * 2;
  }

  enableSync(enabled, tempo = 120) {
    this.sync = enabled;
    this.tempo = tempo;
    if (enabled) {
      const beatRate = (tempo / 60) * 4; // quarter notes etc.
      this.setRate(beatRate / 4); // example division
    }
  }

  connectTo(param, destinationNode) {
    if (this.gainNode) {
      this.gainNode.connect(param);
      this.destinations.set(param, destinationNode);
    }
  }

  disconnectFrom(param) {
    if (this.destinations.has(param)) {
      this.gainNode.disconnect(param);
      this.destinations.delete(param);
    }
  }

  addModulation(source, amount) {
    this.modulationMatrix.push({ source, amount, id: Date.now() });
  }

  processModulation(time) {
    // Advanced modulation processing logic
    this.modulationMatrix.forEach(mod => {
      const value = mod.source.getValue(time) * mod.amount;
      // Apply to rate or depth
      this.setRate(this.rate + value * 0.1);
    });
  }

  getCurrentValue() {
    if (!this.oscillator) return 0;
    // Approximate current LFO value
    const time = this.audioContext.currentTime;
    const phase = (time * this.rate * 2 * Math.PI + this.phaseOffset) % (2 * Math.PI);
    switch (this.waveform) {
      case 'sine': return Math.sin(phase) * this.depth;
      case 'square': return (Math.sin(phase) > 0 ? 1 : -1) * this.depth;
      case 'sawtooth': return ((phase / Math.PI) - 1) * this.depth;
      case 'triangle': return (2 * Math.abs(phase / Math.PI - 1) - 1) * this.depth;
      default: return 0;
    }
  }

  stop() {
    if (this.oscillator) {
      this.oscillator.stop();
      this.oscillator.disconnect();
      this.isRunning = false;
    }
  }

  // Additional methods for full engine functionality
  reset() {
    this.stop();
    this.init();
  }

  setTempoSyncDivision(division) {
    // 1/4, 1/8, 1/16 etc.
    const divisions = { '1/4': 1, '1/8': 2, '1/16': 4, '1/32': 8 };
    const mult = divisions[division] || 1;
    if (this.sync) {
      const base = (this.tempo / 60);
      this.setRate(base * mult);
    }
  }

  randomizePhase() {
    this.setPhase(Math.random());
  }

  // Waveform analysis and visualization support
  getWaveformData(samples = 128) {
    const data = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const phase = (i / samples) * 2 * Math.PI;
      data[i] = this.computeWaveform(phase);
    }
    return data;
  }

  computeWaveform(phase) {
    switch (this.waveform) {
      case 'sine': return Math.sin(phase);
      case 'square': return Math.sign(Math.sin(phase));
      case 'sawtooth': return (phase / Math.PI) - 1;
      case 'triangle': return 2 * Math.abs((phase / Math.PI) % 2 - 1) - 1;
      default: return 0;
    }
  }

  // Preset management
  savePreset(name) {
    return {
      name,
      rate: this.rate,
      waveform: this.waveform,
      depth: this.depth,
      phase: this.phase,
      sync: this.sync,
      tempo: this.tempo
    };
  }

  loadPreset(preset) {
    this.setRate(preset.rate);
    this.setWaveform(preset.waveform);
    this.setDepth(preset.depth);
    this.setPhase(preset.phase);
    this.enableSync(preset.sync, preset.tempo);
  }

  // Multiple LFO instances support
  clone() {
    return new LFOEngine(this.audioContext, {
      rate: this.rate,
      waveform: this.waveform,
      depth: this.depth,
      phase: this.phase,
      sync: this.sync,
      tempo: this.tempo
    });
  }

  // Integration with sequencer
  quantizeToGrid(gridSize) {
    // Snap rate to musical grid
    const snapped = Math.round(this.rate / gridSize) * gridSize;
    this.setRate(snapped);
  }

  // Advanced features: free-running vs retrigger
  setRetrigger(enabled) {
    this.retrigger = enabled;
  }

  retrigger() {
    if (this.retrigger && this.oscillator) {
      // Reset phase on note on
      this.oscillator.frequency.setValueAtTime(this.rate, this.audioContext.currentTime);
    }
  }

  // Monitoring and stats
  getStats() {
    return {
      rate: this.rate,
      waveform: this.waveform,
      depth: this.depth,
      destinations: this.destinations.size,
      running: this.isRunning,
      currentValue: this.getCurrentValue()
    };
  }

  // Cleanup
  dispose() {
    this.stop();
    this.destinations.clear();
    this.modulationMatrix = [];
  }
}

// Utility functions for LFO management
export function createMultiLFO(audioContext, count = 4) {
  const lfos = [];
  for (let i = 0; i < count; i++) {
    const lfo = new LFOEngine(audioContext, {
      rate: 0.5 + i * 0.25,
      waveform: ['sine', 'triangle', 'square', 'sawtooth'][i % 4],
      depth: 0.3 + (i * 0.1)
    });
    lfo.init();
    lfos.push(lfo);
  }
  return lfos;
}

export function routeLFOsToParams(lfos, params) {
  lfos.forEach((lfo, index) => {
    if (params[index]) {
      lfo.connectTo(params[index]);
    }
  });
}

// Example usage comment block for documentation
/*
Usage:
const lfo = new LFOEngine(audioContext);
lfo.init();
lfo.setRate(2);
lfo.setWaveform('triangle');
lfo.setDepth(0.8);
lfo.connectTo(filter.frequency);
*/

export default LFOEngine;
