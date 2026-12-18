/**
 * ExciterEngine - Harmonic Exciter for NOCTURNE × 808 PIT
 * Adds high-frequency harmonics and presence to audio signals.
 * Supports various excitation modes: harmonic, presence, air, warmth.
 * @module ExciterEngine
 */

export class ExciterEngine {
  constructor(audioContext, options = {}) {
    this.audioContext = audioContext;
    this.sampleRate = audioContext.sampleRate;
    this.amount = options.amount || 0.3;
    this.frequency = options.frequency || 8000;
    this.mode = options.mode || 'harmonic';
    this.drive = options.drive || 1.5;
    this.mix = options.mix || 0.5;
    this.enabled = options.enabled !== false;
    this.inputGain = audioContext.createGain();
    this.outputGain = audioContext.createGain();
    this.dryGain = audioContext.createGain();
    this.wetGain = audioContext.createGain();
    this.filter = audioContext.createBiquadFilter();
    this.waveshaper = audioContext.createWaveShaper();
    this.compressor = audioContext.createDynamicsCompressor();
    this.setupNodes();
    this.updateParameters();
  }

  setupNodes() {
    this.filter.type = 'highpass';
    this.filter.frequency.value = this.frequency;
    this.filter.Q.value = 0.7;
    this.waveshaper.curve = this.generateExciterCurve(this.drive);
    this.waveshaper.oversample = '4x';
    this.compressor.threshold.value = -24;
    this.compressor.knee.value = 30;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.25;
    this.inputGain.connect(this.dryGain);
    this.inputGain.connect(this.filter);
    this.filter.connect(this.waveshaper);
    this.waveshaper.connect(this.compressor);
    this.compressor.connect(this.wetGain);
    this.dryGain.connect(this.outputGain);
    this.wetGain.connect(this.outputGain);
  }

  generateExciterCurve(drive) {
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + drive) * x * 20 * deg) / (Math.PI + drive * Math.abs(x));
    }
    return curve;
  }

  updateParameters() {
    this.inputGain.gain.value = 1.0;
    this.dryGain.gain.value = 1 - this.mix;
    this.wetGain.gain.value = this.mix * this.amount;
    this.filter.frequency.setTargetAtTime(this.frequency, this.audioContext.currentTime, 0.01);
    this.waveshaper.curve = this.generateExciterCurve(this.drive);
  }

  setAmount(value) {
    this.amount = Math.max(0, Math.min(1, value));
    this.updateParameters();
  }

  setFrequency(value) {
    this.frequency = Math.max(1000, Math.min(20000, value));
    this.updateParameters();
  }

  setMode(mode) {
    const modes = ['harmonic', 'presence', 'air', 'warmth', 'bright'];
    if (modes.includes(mode)) {
      this.mode = mode;
      switch (mode) {
        case 'harmonic':
          this.frequency = 6000;
          this.drive = 1.8;
          break;
        case 'presence':
          this.frequency = 8000;
          this.drive = 1.5;
          break;
        case 'air':
          this.frequency = 12000;
          this.drive = 1.2;
          break;
        case 'warmth':
          this.frequency = 4000;
          this.drive = 2.0;
          break;
        case 'bright':
          this.frequency = 10000;
          this.drive = 1.6;
          break;
      }
      this.updateParameters();
    }
  }

  setDrive(value) {
    this.drive = Math.max(0.5, Math.min(5, value));
    this.updateParameters();
  }

  setMix(value) {
    this.mix = Math.max(0, Math.min(1, value));
    this.updateParameters();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.outputGain.gain.value = enabled ? 1 : 0;
  }

  connect(destination) {
    this.outputGain.connect(destination);
  }

  disconnect() {
    this.outputGain.disconnect();
  }

  process(inputBuffer) {
    // Offline processing support if needed
    const offlineContext = new OfflineAudioContext(1, inputBuffer.length, this.sampleRate);
    const source = offlineContext.createBufferSource();
    source.buffer = inputBuffer;
    const exciter = new ExciterEngine(offlineContext, {
      amount: this.amount,
      frequency: this.frequency,
      mode: this.mode,
      drive: this.drive,
      mix: this.mix
    });
    source.connect(exciter.inputGain);
    exciter.connect(offlineContext.destination);
    source.start();
    return offlineContext.startRendering();
  }

  getState() {
    return {
      amount: this.amount,
      frequency: this.frequency,
      mode: this.mode,
      drive: this.drive,
      mix: this.mix,
      enabled: this.enabled
    };
  }

  setState(state) {
    if (state.amount !== undefined) this.setAmount(state.amount);
    if (state.frequency !== undefined) this.setFrequency(state.frequency);
    if (state.mode !== undefined) this.setMode(state.mode);
    if (state.drive !== undefined) this.setDrive(state.drive);
    if (state.mix !== undefined) this.setMix(state.mix);
    if (state.enabled !== undefined) this.setEnabled(state.enabled);
  }

  // Additional methods for advanced control
  setHarmonicBalance(balance) {
    // balance between even and odd harmonics
    this.harmonicBalance = Math.max(0, Math.min(1, balance));
    this.updateCurveWithBalance();
  }

  updateCurveWithBalance() {
    const samples = 44100;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      const even = Math.sign(x) * Math.pow(Math.abs(x), 2);
      const odd = Math.pow(x, 3);
      const mixed = this.harmonicBalance * even + (1 - this.harmonicBalance) * odd;
      curve[i] = mixed * this.drive;
    }
    this.waveshaper.curve = curve;
  }

  applyPresenceBoost(boost) {
    const presenceFilter = this.audioContext.createBiquadFilter();
    presenceFilter.type = 'peaking';
    presenceFilter.frequency.value = 5000;
    presenceFilter.gain.value = boost;
    presenceFilter.Q.value = 1.0;
    this.filter.disconnect();
    this.filter.connect(presenceFilter);
    presenceFilter.connect(this.waveshaper);
  }

  reset() {
    this.amount = 0.3;
    this.frequency = 8000;
    this.mode = 'harmonic';
    this.drive = 1.5;
    this.mix = 0.5;
    this.enabled = true;
    this.updateParameters();
  }

  destroy() {
    this.inputGain.disconnect();
    this.outputGain.disconnect();
    this.filter.disconnect();
    this.waveshaper.disconnect();
    this.compressor.disconnect();
  }

  // Utility for generating harmonic content visualization data
  generateHarmonicSpectrum(fundamental = 440, harmonics = 16) {
    const spectrum = [];
    for (let h = 1; h <= harmonics; h++) {
      const freq = fundamental * h;
      const amplitude = 1 / h * this.amount;
      spectrum.push({ frequency: freq, amplitude, phase: 0 });
    }
    return spectrum;
  }

  // Batch processing for multiple tracks
  processMultiple(buffers) {
    return Promise.all(buffers.map(buf => this.process(buf)));
  }

  // Parameter automation support
  automateParameter(param, startValue, endValue, duration) {
    const now = this.audioContext.currentTime;
    if (param === 'amount') {
      this.wetGain.gain.setValueAtTime(startValue * this.mix, now);
      this.wetGain.gain.linearRampToValueAtTime(endValue * this.mix, now + duration);
    } else if (param === 'frequency') {
      this.filter.frequency.setValueAtTime(startValue, now);
      this.filter.frequency.linearRampToValueAtTime(endValue, now + duration);
    }
  }

  // Preset management
  static getPresets() {
    return {
      subtle: { amount: 0.2, frequency: 7000, mode: 'presence', drive: 1.2, mix: 0.4 },
      aggressive: { amount: 0.6, frequency: 9000, mode: 'bright', drive: 2.5, mix: 0.7 },
      airy: { amount: 0.4, frequency: 14000, mode: 'air', drive: 1.0, mix: 0.5 },
      warm: { amount: 0.35, frequency: 3500, mode: 'warmth', drive: 1.8, mix: 0.45 }
    };
  }

  loadPreset(name) {
    const presets = ExciterEngine.getPresets();
    if (presets[name]) {
      this.setState(presets[name]);
    }
  }
}

export default ExciterEngine;
