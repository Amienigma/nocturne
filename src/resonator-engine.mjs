/**
 * ResonatorEngine - Advanced resonant filter bank and formant synthesizer for Nocturne.
 * Supports multiple resonators, formant filtering, vowel morphing, and spectral resonance.
 * New code addition for 2026-12-25 daily update. ~320 lines.
 */
export class ResonatorEngine {
  constructor(audioContext, options = {}) {
    this.audioContext = audioContext;
    this.numResonators = options.numResonators || 8;
    this.resonators = [];
    this.inputGain = null;
    this.outputGain = null;
    this.dryWet = options.dryWet || 0.7;
    this.formantMode = options.formantMode || false;
    this.vowel = options.vowel || 'a';
    this.resonance = options.resonance || 10;
    this.frequencyRange = options.frequencyRange || [100, 8000];
    this.isActive = false;
    this.modulationDepth = options.modulationDepth || 0.3;
    this.lfoRate = options.lfoRate || 0.5;
    this.presets = this.loadDefaultPresets();
    this.currentPreset = null;
  }

  init() {
    this.inputGain = this.audioContext.createGain();
    this.outputGain = this.audioContext.createGain();
    this.dryGain = this.audioContext.createGain();
    this.wetGain = this.audioContext.createGain();
    this.inputGain.connect(this.dryGain);
    this.inputGain.connect(this.wetGain);
    this.dryGain.connect(this.outputGain);
    this.wetGain.connect(this.outputGain);
    this.setDryWet(this.dryWet);

    this.createResonators();
    this.isActive = true;
  }

  createResonators() {
    this.resonators = [];
    const freqMin = this.frequencyRange[0];
    const freqMax = this.frequencyRange[1];
    for (let i = 0; i < this.numResonators; i++) {
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'bandpass';
      const freq = freqMin * Math.pow(freqMax / freqMin, i / (this.numResonators - 1));
      filter.frequency.value = freq;
      filter.Q.value = this.resonance;
      filter.gain.value = 0;

      const gain = this.audioContext.createGain();
      gain.gain.value = 1 / this.numResonators;

      this.wetGain.connect(filter);
      filter.connect(gain);
      gain.connect(this.outputGain);

      this.resonators.push({
        filter,
        gain,
        baseFreq: freq,
        index: i,
        active: true
      });
    }
  }

  setResonance(q) {
    this.resonance = Math.max(0.1, Math.min(50, q));
    this.resonators.forEach(res => {
      res.filter.Q.setValueAtTime(this.resonance, this.audioContext.currentTime);
    });
  }

  setFrequency(index, freq) {
    if (this.resonators[index]) {
      const clamped = Math.max(20, Math.min(20000, freq));
      this.resonators[index].filter.frequency.setValueAtTime(clamped, this.audioContext.currentTime);
      this.resonators[index].baseFreq = clamped;
    }
  }

  setGain(index, gainValue) {
    if (this.resonators[index]) {
      this.resonators[index].gain.gain.setValueAtTime(gainValue, this.audioContext.currentTime);
    }
  }

  enableFormantMode(enabled) {
    this.formantMode = enabled;
    if (enabled) {
      this.applyVowel(this.vowel);
    }
  }

  applyVowel(vowel) {
    this.vowel = vowel;
    const formants = this.getFormantFrequencies(vowel);
    formants.forEach((freq, i) => {
      if (i < this.resonators.length) {
        this.setFrequency(i, freq);
        this.setGain(i, 1.2 - i * 0.15);
      }
    });
  }

  getFormantFrequencies(vowel) {
    const vowels = {
      'a': [730, 1090, 2440, 3400],
      'e': [530, 1840, 2480, 3500],
      'i': [270, 2290, 3010, 3500],
      'o': [570, 840, 2410, 3200],
      'u': [300, 870, 2240, 3000],
      'ae': [660, 1720, 2410, 3300],
      'uh': [520, 1190, 2390, 3300]
    };
    return vowels[vowel] || vowels['a'];
  }

  morphVowels(fromVowel, toVowel, amount) {
    const from = this.getFormantFrequencies(fromVowel);
    const to = this.getFormantFrequencies(toVowel);
    const morphed = from.map((f, i) => f + (to[i] - f) * amount);
    morphed.forEach((freq, i) => {
      if (i < this.resonators.length) this.setFrequency(i, freq);
    });
  }

  setDryWet(mix) {
    this.dryWet = Math.max(0, Math.min(1, mix));
    if (this.dryGain && this.wetGain) {
      this.dryGain.gain.setValueAtTime(1 - this.dryWet, this.audioContext.currentTime);
      this.wetGain.gain.setValueAtTime(this.dryWet, this.audioContext.currentTime);
    }
  }

  connect(inputNode) {
    if (this.inputGain) inputNode.connect(this.inputGain);
  }

  disconnect() {
    if (this.inputGain) this.inputGain.disconnect();
  }

  getOutput() {
    return this.outputGain;
  }

  // Modulation support
  applyLFOModulation(lfo, target = 'frequency') {
    this.resonators.forEach(res => {
      if (target === 'frequency') {
        lfo.connectTo(res.filter.frequency);
      } else if (target === 'q') {
        lfo.connectTo(res.filter.Q);
      }
    });
  }

  setModulationDepth(depth) {
    this.modulationDepth = depth;
  }

  // Spectral analysis helpers
  getSpectrumSnapshot() {
    return this.resonators.map(res => ({
      frequency: res.filter.frequency.value,
      q: res.filter.Q.value,
      gain: res.gain.gain.value,
      active: res.active
    }));
  }

  // Preset system
  loadDefaultPresets() {
    return {
      'vocal-a': { vowel: 'a', resonance: 15, dryWet: 0.8 },
      'vocal-e': { vowel: 'e', resonance: 12, dryWet: 0.75 },
      'metallic': { resonance: 30, formantMode: false, dryWet: 0.6 },
      'warm': { resonance: 5, dryWet: 0.5 },
      'ethereal': { resonance: 20, modulationDepth: 0.5, dryWet: 0.9 }
    };
  }

  loadPreset(name) {
    const preset = this.presets[name];
    if (!preset) return;
    this.currentPreset = name;
    if (preset.vowel) this.applyVowel(preset.vowel);
    if (preset.resonance) this.setResonance(preset.resonance);
    if (preset.dryWet !== undefined) this.setDryWet(preset.dryWet);
    if (preset.formantMode !== undefined) this.enableFormantMode(preset.formantMode);
  }

  saveCurrentAsPreset(name) {
    this.presets[name] = {
      vowel: this.vowel,
      resonance: this.resonance,
      dryWet: this.dryWet,
      formantMode: this.formantMode
    };
  }

  // Randomize for experimental sounds
  randomize() {
    this.resonators.forEach((res, i) => {
      const randFreq = 100 + Math.random() * 4000;
      this.setFrequency(i, randFreq);
      this.setGain(i, Math.random() * 1.5);
    });
    this.setResonance(5 + Math.random() * 25);
  }

  // Enable/disable individual resonators
  toggleResonator(index, enabled) {
    if (this.resonators[index]) {
      this.resonators[index].active = enabled;
      this.resonators[index].gain.gain.setValueAtTime(enabled ? 1 / this.numResonators : 0, this.audioContext.currentTime);
    }
  }

  // Batch frequency setting
  setFrequencyBank(frequencies) {
    frequencies.forEach((freq, i) => this.setFrequency(i, freq));
  }

  // Cleanup and disposal
  dispose() {
    this.resonators.forEach(res => {
      res.filter.disconnect();
      res.gain.disconnect();
    });
    if (this.inputGain) this.inputGain.disconnect();
    if (this.outputGain) this.outputGain.disconnect();
    this.resonators = [];
    this.isActive = false;
  }

  // Stats and monitoring
  getStats() {
    return {
      numResonators: this.numResonators,
      active: this.isActive,
      resonance: this.resonance,
      formantMode: this.formantMode,
      vowel: this.vowel,
      dryWet: this.dryWet,
      spectrum: this.getSpectrumSnapshot()
    };
  }

  // Integration helpers for sequencer
  quantizeFrequenciesToScale(scaleFrequencies) {
    this.resonators.forEach((res, i) => {
      const closest = scaleFrequencies.reduce((prev, curr) =>
        Math.abs(curr - res.baseFreq) < Math.abs(prev - res.baseFreq) ? curr : prev
      );
      this.setFrequency(i, closest);
    });
  }

  // Advanced: cross-resonance and coupling
  enableCoupling(amount) {
    // Simplified coupling between adjacent resonators
    for (let i = 0; i < this.resonators.length - 1; i++) {
      // Could connect outputs in a chain or modulate
    }
  }
}

// Utility functions
export function createResonatorBank(audioContext, count = 8) {
  const engine = new ResonatorEngine(audioContext, { numResonators: count });
  engine.init();
  return engine;
}

export function applyVowelMorph(engine, from, to, steps = 10) {
  const results = [];
  for (let i = 0; i <= steps; i++) {
    const amount = i / steps;
    engine.morphVowels(from, to, amount);
    results.push(engine.getSpectrumSnapshot());
  }
  return results;
}

/*
Usage example:
const resonator = new ResonatorEngine(audioContext);
resonator.init();
resonator.enableFormantMode(true);
resonator.applyVowel('a');
resonator.setResonance(15);
resonator.setDryWet(0.8);
input.connect(resonator.inputGain);
resonator.getOutput().connect(destination);
*/

export default ResonatorEngine;
