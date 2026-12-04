/**
 * GateEngine - Advanced noise gate and sidechain gate for NOCTURNE
 * Provides threshold-based gating with attack, release, hold, hysteresis,
 * and sidechain filtering for professional beat production.
 */

export class GateEngine {
  constructor(audioContext) {
    this.ctx = audioContext;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.gateGain = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.sidechainAnalyser = this.ctx.createAnalyser();
    
    this.input.connect(this.analyser);
    this.input.connect(this.gateGain);
    this.gateGain.connect(this.output);
    
    // Parameters
    this.threshold = -40; // dB
    this.ratio = 10;
    this.attack = 0.005; // seconds
    this.release = 0.1;
    this.hold = 0.05;
    this.hysteresis = 3; // dB
    this.range = -60; // dB reduction when closed
    this.lookahead = 0.005;
    this.sidechainEnabled = false;
    this.sidechainFilterFreq = 100;
    this.sidechainFilterQ = 1;
    
    this.isOpen = false;
    this.holdTimer = 0;
    this.envelope = 0;
    
    this.analyser.fftSize = 256;
    this.sidechainAnalyser.fftSize = 256;
    this.dataArray = new Float32Array(this.analyser.frequencyBinCount);
    this.sidechainData = new Float32Array(this.sidechainAnalyser.frequencyBinCount);
    
    this.lastProcessTime = 0;
  }

  setThreshold(db) {
    this.threshold = Math.max(-100, Math.min(0, db));
  }

  setAttack(ms) {
    this.attack = Math.max(0.0001, Math.min(1, ms / 1000));
  }

  setRelease(ms) {
    this.release = Math.max(0.001, Math.min(5, ms / 1000));
  }

  setHold(ms) {
    this.hold = Math.max(0, Math.min(2, ms / 1000));
  }

  setHysteresis(db) {
    this.hysteresis = Math.max(0, Math.min(12, db));
  }

  setRange(db) {
    this.range = Math.max(-100, Math.min(0, db));
  }

  enableSidechain(enabled) {
    this.sidechainEnabled = !!enabled;
  }

  setSidechainFilter(freq, q) {
    this.sidechainFilterFreq = Math.max(20, Math.min(20000, freq));
    this.sidechainFilterQ = Math.max(0.1, Math.min(20, q));
  }

  connect(destination) {
    this.output.connect(destination);
  }

  disconnect() {
    this.output.disconnect();
  }

  process(currentTime) {
    const delta = currentTime - this.lastProcessTime;
    this.lastProcessTime = currentTime;
    if (delta <= 0 || delta > 0.1) return;

    this.analyser.getFloatTimeDomainData(this.dataArray);
    let rms = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      rms += this.dataArray[i] * this.dataArray[i];
    }
    rms = Math.sqrt(rms / this.dataArray.length);
    const inputDb = 20 * Math.log10(Math.max(rms, 1e-8));

    let detectionDb = inputDb;
    if (this.sidechainEnabled) {
      this.sidechainAnalyser.getFloatTimeDomainData(this.sidechainData);
      let scRms = 0;
      for (let i = 0; i < this.sidechainData.length; i++) {
        scRms += this.sidechainData[i] * this.sidechainData[i];
      }
      scRms = Math.sqrt(scRms / this.sidechainData.length);
      detectionDb = 20 * Math.log10(Math.max(scRms, 1e-8));
    }

    const openThreshold = this.threshold + (this.isOpen ? 0 : this.hysteresis);
    const closeThreshold = this.threshold - (this.isOpen ? this.hysteresis : 0);

    if (detectionDb > openThreshold) {
      this.isOpen = true;
      this.holdTimer = this.hold;
    } else if (detectionDb < closeThreshold) {
      this.holdTimer -= delta;
      if (this.holdTimer <= 0) {
        this.isOpen = false;
      }
    }

    const target = this.isOpen ? 1 : Math.pow(10, this.range / 20);
    const coeff = this.isOpen ? Math.exp(-delta / Math.max(this.attack, 1e-6)) : Math.exp(-delta / Math.max(this.release, 1e-6));
    this.envelope = target + (this.envelope - target) * coeff;

    this.gateGain.gain.setValueAtTime(this.envelope, currentTime);
  }

  getState() {
    return {
      threshold: this.threshold,
      attack: this.attack * 1000,
      release: this.release * 1000,
      hold: this.hold * 1000,
      hysteresis: this.hysteresis,
      range: this.range,
      sidechainEnabled: this.sidechainEnabled,
      isOpen: this.isOpen,
      envelope: this.envelope
    };
  }

  setRatio(ratio) {
    this.ratio = Math.max(1, Math.min(100, ratio));
  }

  getReduction() {
    return this.isOpen ? 0 : this.range;
  }

  reset() {
    this.isOpen = false;
    this.envelope = 0;
    this.holdTimer = 0;
    this.gateGain.gain.value = 0;
  }

  static presets = {
    soft: { threshold: -30, attack: 10, release: 200, hold: 50, hysteresis: 2, range: -40 },
    hard: { threshold: -20, attack: 1, release: 50, hold: 10, hysteresis: 6, range: -80 },
    vocal: { threshold: -35, attack: 5, release: 150, hold: 80, hysteresis: 3, range: -60 },
    drum: { threshold: -25, attack: 0.5, release: 30, hold: 5, hysteresis: 4, range: -70 }
  };

  loadPreset(name) {
    const preset = GateEngine.presets[name];
    if (preset) {
      this.setThreshold(preset.threshold);
      this.setAttack(preset.attack);
      this.setRelease(preset.release);
      this.setHold(preset.hold);
      this.setHysteresis(preset.hysteresis);
      this.setRange(preset.range);
    }
  }
}

export function createGateChain(ctx, count = 1) {
  const gates = [];
  for (let i = 0; i < count; i++) {
    gates.push(new GateEngine(ctx));
  }
  return gates;
}

export function dbToLinear(db) {
  return Math.pow(10, db / 20);
}

export function linearToDb(linear) {
  return 20 * Math.log10(Math.max(linear, 1e-8));
}

export class SidechainProcessor {
  constructor(ctx) {
    this.ctx = ctx;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'highpass';
    this.filter.frequency.value = 80;
    this.analyser = ctx.createAnalyser();
    this.filter.connect(this.analyser);
  }

  connectInput(source) {
    source.connect(this.filter);
  }

  getLevel() {
    const data = new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatTimeDomainData(data);
    let rms = 0;
    for (let i = 0; i < data.length; i++) {
      rms += data[i] * data[i];
    }
    return Math.sqrt(rms / data.length);
  }

  setFrequency(freq) {
    this.filter.frequency.value = freq;
  }
}

export default GateEngine;
