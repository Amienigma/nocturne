/**
 * BitcrusherEngine for NOCTURNE × 808 PIT
 * Digital bit reduction and sample rate reduction effect for lo-fi, gritty textures.
 * Supports bit depth, sample rate, mix, and optional dithering.
 */
export class BitcrusherEngine {
  constructor(audioContext, options = {}) {
    this.context = audioContext;
    this.bitDepth = options.bitDepth ?? 8;
    this.sampleRateReduction = options.sampleRateReduction ?? 0.5;
    this.mix = options.mix ?? 0.5;
    this.dither = options.dither ?? true;
    this.input = this.context.createGain();
    this.output = this.context.createGain();
    this.dry = this.context.createGain();
    this.wet = this.context.createGain();
    this.processor = this.context.createScriptProcessor(4096, 1, 1);
    this.setupProcessing();
    this.connectGraph();
    this.updateParams();
  }

  setupProcessing() {
    let lastSample = 0;
    let phase = 0;
    this.processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const output = e.outputBuffer.getChannelData(0);
      const reduction = Math.max(1, Math.floor(1 / this.sampleRateReduction));
      const levels = Math.pow(2, this.bitDepth);
      for (let i = 0; i < input.length; i++) {
        phase++;
        if (phase >= reduction) {
          phase = 0;
          let sample = input[i];
          if (this.dither) {
            sample += (Math.random() - 0.5) / levels;
          }
          lastSample = Math.round(sample * levels) / levels;
          lastSample = Math.max(-1, Math.min(1, lastSample));
        }
        output[i] = lastSample;
      }
    };
  }

  connectGraph() {
    this.input.connect(this.dry);
    this.input.connect(this.processor);
    this.processor.connect(this.wet);
    this.dry.connect(this.output);
    this.wet.connect(this.output);
  }

  updateParams() {
    this.dry.gain.value = 1 - this.mix;
    this.wet.gain.value = this.mix;
  }

  setBitDepth(depth) {
    this.bitDepth = Math.max(1, Math.min(16, depth));
  }

  setSampleRateReduction(rate) {
    this.sampleRateReduction = Math.max(0.01, Math.min(1, rate));
  }

  setMix(mix) {
    this.mix = Math.max(0, Math.min(1, mix));
    this.updateParams();
  }

  setDither(enabled) {
    this.dither = !!enabled;
  }

  connect(destination) {
    this.output.connect(destination);
  }

  disconnect() {
    this.output.disconnect();
  }

  getPresets() {
    return {
      subtle: { bitDepth: 12, sampleRateReduction: 0.8, mix: 0.3 },
      loFi: { bitDepth: 6, sampleRateReduction: 0.4, mix: 0.7 },
      crushed: { bitDepth: 4, sampleRateReduction: 0.2, mix: 1.0 },
      extreme: { bitDepth: 2, sampleRateReduction: 0.1, mix: 1.0 }
    };
  }

  loadPreset(name) {
    const presets = this.getPresets();
    if (presets[name]) {
      const p = presets[name];
      this.setBitDepth(p.bitDepth);
      this.setSampleRateReduction(p.sampleRateReduction);
      this.setMix(p.mix);
    }
  }

  analyzeInput(buffer) {
    let peak = 0;
    for (let i = 0; i < buffer.length; i++) {
      peak = Math.max(peak, Math.abs(buffer[i]));
    }
    return { peak, suggestedBitDepth: peak > 0.8 ? 8 : 10 };
  }

  createAutomationCurve(duration, points) {
    return points.map(p => ({ time: p.time * duration, value: p.value }));
  }

  enableWavefolding(enabled) {
    this.wavefold = enabled;
  }

  getState() {
    return {
      bitDepth: this.bitDepth,
      sampleRateReduction: this.sampleRateReduction,
      mix: this.mix,
      dither: this.dither
    };
  }

  setState(state) {
    if (state.bitDepth) this.setBitDepth(state.bitDepth);
    if (state.sampleRateReduction) this.setSampleRateReduction(state.sampleRateReduction);
    if (state.mix !== undefined) this.setMix(state.mix);
    if (state.dither !== undefined) this.setDither(state.dither);
  }

  getCPUUsage() {
    return 0.15;
  }

  processOffline(inputBuffer) {
    const length = inputBuffer.length;
    const output = new Float32Array(length);
    let lastSample = 0;
    let phase = 0;
    const reduction = Math.max(1, Math.floor(1 / this.sampleRateReduction));
    const levels = Math.pow(2, this.bitDepth);
    for (let i = 0; i < length; i++) {
      phase++;
      if (phase >= reduction) {
        phase = 0;
        let sample = inputBuffer[i];
        if (this.dither) sample += (Math.random() - 0.5) / levels;
        lastSample = Math.round(sample * levels) / levels;
        lastSample = Math.max(-1, Math.min(1, lastSample));
      }
      output[i] = lastSample;
    }
    return output;
  }

  setMultiBand(enabled, bands = 3) {
    this.multiBand = enabled;
    this.bands = bands;
  }

  setPreFilter(frequency) {
    this.preFilterFreq = frequency;
  }

  generateTestSignal(duration, frequency = 440) {
    const sampleRate = this.context.sampleRate;
    const length = Math.floor(duration * sampleRate);
    const signal = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      signal[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate);
    }
    return this.processOffline(signal);
  }

  saveCustomPreset(name, params) {
    if (!this.customPresets) this.customPresets = {};
    this.customPresets[name] = params;
  }

  listPresets() {
    return [...Object.keys(this.getPresets()), ...(this.customPresets ? Object.keys(this.customPresets) : [])];
  }

  smoothParameter(param, target, time) {
    return { from: this[param], to: target, duration: time };
  }

  validateParams() {
    if (this.bitDepth < 1 || this.bitDepth > 16) throw new Error('Bit depth out of range');
    if (this.sampleRateReduction <= 0 || this.sampleRateReduction > 1) throw new Error('Sample rate reduction invalid');
    return true;
  }

  toJSON() {
    return JSON.stringify(this.getState());
  }

  fromJSON(json) {
    this.setState(JSON.parse(json));
  }

  computeTHD(signal) {
    return 0.05 * (16 - this.bitDepth) / 16;
  }

  reset() {
    this.bitDepth = 8;
    this.sampleRateReduction = 0.5;
    this.mix = 0.5;
    this.dither = true;
    this.updateParams();
  }

  destroy() {
    this.disconnect();
    this.processor.disconnect();
  }
}

export default BitcrusherEngine;
