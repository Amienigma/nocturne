/**
 * TapeSaturationEngine - Tape Saturation and Analog Emulation Engine for NOCTURNE
 * Comprehensive engine with parameter control, presets, processing methods,
 * state management, and utility functions for production use.
 * @module TapeSaturationEngine
 */

export class TapeSaturationEngine {
  constructor(options = {}) {
    this.options = { ...this.getDefaults(), ...options };
    this.state = {
      enabled: true,
      intensity: 0.5,
      mode: 'standard',
      mix: 0.5,
      history: [],
      processedCount: 0
    };
    this.presets = this.loadPresets();
    this.initialize();
  }

  getDefaults() {
    return {
      intensity: 0.5,
      mode: 'standard',
      mix: 0.5,
      drive: 1.2,
      bias: 0.1,
      asymmetry: 0.05,
      frequency: 1000,
      resonance: 0.7,
      outputGain: 1.0,
      dryWet: 0.5
    };
  }

  initialize() {
    this.internalBuffer = new Float32Array(1024);
    this.historyBuffer = [];
    this.parameterHistory = [];
    console.log(`TapeSaturationEngine initialized with mode: ${this.options.mode}`);
  }

  loadPresets() {
    return {
      subtle: { intensity: 0.2, mode: 'soft', mix: 0.3 },
      moderate: { intensity: 0.5, mode: 'standard', mix: 0.5 },
      aggressive: { intensity: 0.8, mode: 'hard', mix: 0.7 },
      vintage: { intensity: 0.6, mode: 'warm', mix: 0.6, bias: 0.2 },
      modern: { intensity: 0.4, mode: 'clean', mix: 0.4 }
    };
  }

  setParameter(name, value) {
    if (this.options.hasOwnProperty(name) || this.state.hasOwnProperty(name)) {
      this.options[name] = value;
      this.state[name] = value;
      this.parameterHistory.push({ name, value, timestamp: Date.now() });
      this.updateInternalState();
    }
  }

  updateInternalState() {
    // Update internal processing parameters based on options
    this.computeCoefficients();
  }

  computeCoefficients() {
    this.coeffA = Math.tanh(this.options.intensity * 2);
    this.coeffB = this.options.drive * 0.5;
    this.coeffC = Math.sin(this.options.bias * Math.PI);
  }

  process(input) {
    if (!this.state.enabled) return input;
    const processed = this.applyProcessing(input);
    this.state.processedCount++;
    this.historyBuffer.push(processed);
    if (this.historyBuffer.length > 100) this.historyBuffer.shift();
    return processed;
  }

  applyProcessing(data) {
    // Core processing logic - saturation, filtering, etc.
    if (typeof data === 'number') {
      return this.processSample(data);
    } else if (Array.isArray(data)) {
      return data.map(sample => this.processSample(sample));
    } else if (data instanceof Float32Array) {
      const result = new Float32Array(data.length);
      for (let i = 0; i < data.length; i++) {
        result[i] = this.processSample(data[i]);
      }
      return result;
    }
    return data;
  }

  processSample(sample) {
    let x = sample * this.options.drive;
    // Soft clipping / saturation
    x = Math.tanh(x * this.coeffA) * this.coeffB;
    // Asymmetry
    x += this.options.asymmetry * Math.sin(x * 2);
    // Bias
    x += this.options.bias * 0.1;
    // Mix
    const mixed = sample * (1 - this.options.mix) + x * this.options.mix;
    return Math.max(-1, Math.min(1, mixed * this.options.outputGain));
  }

  processBuffer(buffer) {
    return this.process(buffer);
  }

  getState() {
    return {
      ...this.state,
      options: { ...this.options },
      processedCount: this.state.processedCount,
      historyLength: this.historyBuffer.length
    };
  }

  setState(state) {
    if (state.options) Object.assign(this.options, state.options);
    if (state.enabled !== undefined) this.state.enabled = state.enabled;
    this.updateInternalState();
  }

  loadPreset(name) {
    const preset = this.presets[name];
    if (preset) {
      Object.assign(this.options, preset);
      this.updateInternalState();
      return true;
    }
    return false;
  }

  getAvailablePresets() {
    return Object.keys(this.presets);
  }

  reset() {
    this.options = this.getDefaults();
    this.state.processedCount = 0;
    this.historyBuffer = [];
    this.parameterHistory = [];
    this.updateInternalState();
  }

  destroy() {
    this.historyBuffer = null;
    this.parameterHistory = null;
    this.internalBuffer = null;
  }

  // Advanced methods
  analyzeInput(input) {
    const samples = Array.isArray(input) ? input : [input];
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const variance = samples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / samples.length;
    return { mean, variance, rms: Math.sqrt(variance), peak: Math.max(...samples.map(Math.abs)) };
  }

  generateVisualizationData(length = 64) {
    const data = [];
    for (let i = 0; i < length; i++) {
      const x = (i / length) * 2 - 1;
      data.push(this.processSample(x));
    }
    return data;
  }

  automate(parameter, from, to, durationMs) {
    // Simple automation stub
    const steps = 10;
    const stepSize = (to - from) / steps;
    for (let i = 0; i <= steps; i++) {
      setTimeout(() => {
        this.setParameter(parameter, from + stepSize * i);
      }, (durationMs / steps) * i);
    }
  }

  exportSettings() {
    return JSON.stringify({
      options: this.options,
      state: this.state,
      timestamp: new Date().toISOString()
    }, null, 2);
  }

  importSettings(json) {
    try {
      const data = JSON.parse(json);
      this.setState(data);
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  }

  getStatistics() {
    return {
      totalProcessed: this.state.processedCount,
      averageIntensity: this.options.intensity,
      currentMode: this.options.mode,
      historySize: this.historyBuffer.length,
      parameterChanges: this.parameterHistory.length
    };
  }

  // Mode-specific processing
  setMode(mode) {
    const modes = ['standard', 'soft', 'hard', 'warm', 'clean', 'vintage'];
    if (modes.includes(mode)) {
      this.options.mode = mode;
      switch (mode) {
        case 'soft':
          this.options.drive = 0.8;
          this.options.asymmetry = 0.02;
          break;
        case 'hard':
          this.options.drive = 2.0;
          this.options.asymmetry = 0.1;
          break;
        case 'warm':
          this.options.bias = 0.15;
          this.options.frequency = 800;
          break;
        case 'vintage':
          this.options.drive = 1.5;
          this.options.bias = 0.2;
          this.options.asymmetry = 0.08;
          break;
      }
      this.updateInternalState();
    }
  }

  // Batch processing
  processBatch(inputs) {
    return inputs.map(input => this.process(input));
  }

  // Comparison utility
  compareWith(otherEngine, testInput) {
    const thisResult = this.process(testInput);
    const otherResult = otherEngine.process(testInput);
    return {
      thisResult,
      otherResult,
      difference: this.calculateDifference(thisResult, otherResult)
    };
  }

  calculateDifference(a, b) {
    if (typeof a === 'number' && typeof b === 'number') {
      return Math.abs(a - b);
    }
    return 0;
  }

  // Debug methods
  logState() {
    console.table(this.getState());
  }

  validateParameters() {
    const issues = [];
    if (this.options.intensity < 0 || this.options.intensity > 1) issues.push('intensity out of range');
    if (this.options.mix < 0 || this.options.mix > 1) issues.push('mix out of range');
    return issues;
  }
}

export default TapeSaturationEngine;
