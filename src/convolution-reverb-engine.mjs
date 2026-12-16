/**
 * ConvolutionReverbEngine for NOCTURNE × 808 PIT
 * Advanced convolution-based reverb using impulse responses for realistic spaces.
 * Supports loading IR files, wet/dry mix, pre-delay, and decay time adjustments.
 * Built for Web Audio API integration in the browser beat-making studio.
 */

export class ConvolutionReverbEngine {
  constructor(audioContext) {
    this.audioContext = audioContext;
    this.convolver = this.audioContext.createConvolver();
    this.wetGain = this.audioContext.createGain();
    this.dryGain = this.audioContext.createGain();
    this.preDelay = this.audioContext.createDelay();
    this.output = this.audioContext.createGain();
    this.input = this.audioContext.createGain();

    this.wetDry = 0.3;
    this.decay = 2.0;
    this.preDelayTime = 0.02;
    this.irBuffer = null;
    this.isActive = false;

    this.setupNodes();
  }

  setupNodes() {
    this.input.connect(this.dryGain);
    this.input.connect(this.preDelay);
    this.preDelay.connect(this.convolver);
    this.convolver.connect(this.wetGain);
    this.dryGain.connect(this.output);
    this.wetGain.connect(this.output);

    this.dryGain.gain.value = 1 - this.wetDry;
    this.wetGain.gain.value = this.wetDry;
    this.preDelay.delayTime.value = this.preDelayTime;
  }

  async loadImpulseResponse(url) {
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      this.irBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      this.convolver.buffer = this.irBuffer;
      this.isActive = true;
      console.log('Impulse response loaded successfully');
      return true;
    } catch (error) {
      console.error('Failed to load IR:', error);
      return false;
    }
  }

  generateSyntheticIR(duration = 2.0, decay = 0.5) {
    const sampleRate = this.audioContext.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.audioContext.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t * decay);
        data[i] = (Math.random() * 2 - 1) * envelope * 0.5;
      }
    }
    this.irBuffer = buffer;
    this.convolver.buffer = this.irBuffer;
    this.isActive = true;
    return buffer;
  }

  setWetDry(value) {
    this.wetDry = Math.max(0, Math.min(1, value));
    this.dryGain.gain.setValueAtTime(1 - this.wetDry, this.audioContext.currentTime);
    this.wetGain.gain.setValueAtTime(this.wetDry, this.audioContext.currentTime);
  }

  setPreDelay(seconds) {
    this.preDelayTime = Math.max(0, Math.min(0.1, seconds));
    this.preDelay.delayTime.setValueAtTime(this.preDelayTime, this.audioContext.currentTime);
  }

  setDecay(value) {
    this.decay = value;
    if (this.irBuffer) {
      this.generateSyntheticIR(this.decay, 0.8);
    }
  }

  connect(destination) {
    this.output.connect(destination);
  }

  disconnect() {
    this.output.disconnect();
  }

  getInput() {
    return this.input;
  }

  getOutput() {
    return this.output;
  }

  bypass(bypass = true) {
    if (bypass) {
      this.wetGain.gain.setValueAtTime(0, this.audioContext.currentTime);
      this.dryGain.gain.setValueAtTime(1, this.audioContext.currentTime);
    } else {
      this.setWetDry(this.wetDry);
    }
  }

  // Additional methods for advanced control
  setHighCut(frequency) {
    // Placeholder for future filter implementation
    console.log(`High cut set to ${frequency} Hz`);
  }

  setLowCut(frequency) {
    console.log(`Low cut set to ${frequency} Hz`);
  }

  getState() {
    return {
      wetDry: this.wetDry,
      decay: this.decay,
      preDelay: this.preDelayTime,
      isActive: this.isActive,
      hasIR: !!this.irBuffer
    };
  }

  setState(state) {
    if (state.wetDry !== undefined) this.setWetDry(state.wetDry);
    if (state.decay !== undefined) this.setDecay(state.decay);
    if (state.preDelay !== undefined) this.setPreDelay(state.preDelay);
  }

  destroy() {
    this.disconnect();
    this.convolver.disconnect();
    this.wetGain.disconnect();
    this.dryGain.disconnect();
    this.preDelay.disconnect();
    this.input.disconnect();
    this.output.disconnect();
    this.irBuffer = null;
  }
}

// Utility functions for IR management
export function createIRFromFile(file, audioContext) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buffer = await audioContext.decodeAudioData(e.target.result);
        resolve(buffer);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

export function analyzeIR(buffer) {
  const channelData = buffer.getChannelData(0);
  let max = 0;
  let sum = 0;
  for (let i = 0; i < channelData.length; i++) {
    const abs = Math.abs(channelData[i]);
    if (abs > max) max = abs;
    sum += abs;
  }
  return {
    duration: buffer.duration,
    peak: max,
    average: sum / channelData.length,
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels
  };
}

// Preset impulse responses (synthetic)
export const IR_PRESETS = {
  smallRoom: { duration: 0.5, decay: 2.0 },
  mediumHall: { duration: 1.5, decay: 1.2 },
  largeCathedral: { duration: 4.0, decay: 0.5 },
  plate: { duration: 1.0, decay: 1.8 },
  spring: { duration: 0.8, decay: 1.5 }
};

export function applyPreset(engine, presetName) {
  const preset = IR_PRESETS[presetName];
  if (preset) {
    engine.generateSyntheticIR(preset.duration, preset.decay);
    return true;
  }
  return false;
}

// Extended class for multi-IR switching
export class MultiIRReverbEngine extends ConvolutionReverbEngine {
  constructor(audioContext) {
    super(audioContext);
    this.irLibrary = new Map();
    this.currentIR = null;
  }

  addIR(name, buffer) {
    this.irLibrary.set(name, buffer);
  }

  switchIR(name) {
    const buffer = this.irLibrary.get(name);
    if (buffer) {
      this.convolver.buffer = buffer;
      this.currentIR = name;
      this.isActive = true;
      return true;
    }
    return false;
  }

  listIRs() {
    return Array.from(this.irLibrary.keys());
  }
}

// Performance monitoring
export class ReverbPerformanceMonitor {
  constructor() {
    this.metrics = {
      loadTime: 0,
      processTime: 0,
      memoryUsage: 0
    };
  }

  startTimer() {
    this.start = performance.now();
  }

  endTimer(key) {
    this.metrics[key] = performance.now() - this.start;
  }

  getMetrics() {
    return { ...this.metrics };
  }
}

console.log('ConvolutionReverbEngine module loaded');
