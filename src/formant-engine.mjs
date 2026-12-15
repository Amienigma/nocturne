/**
 * FormantEngine - Advanced formant filtering and vocal synthesis support for NOCTURNE
 * Implements cascade formant filters, vowel morphing, and spectral envelope control.
 * Designed for integration with Web Audio API graphs.
 */
export class FormantEngine {
  constructor(audioContext, options = {}) {
    this.ctx = audioContext;
    this.sampleRate = audioContext.sampleRate;
    this.formants = [];
    this.vowelPresets = this._initVowelPresets();
    this.currentVowel = 'a';
    this.morphAmount = 0;
    this.resonance = options.resonance || 12;
    this.gain = options.gain || 1.0;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.filters = [];
    this._buildFilterCascade(5);
    this.input.connect(this.filters[0]);
    this.filters[this.filters.length - 1].connect(this.output);
    this.setVowel('a');
  }

  _initVowelPresets() {
    return {
      a: [700, 1200, 2500, 3500, 4500],
      e: [400, 1800, 2500, 3500, 4500],
      i: [300, 2200, 3000, 3700, 4500],
      o: [500, 900, 2400, 3200, 4000],
      u: [350, 700, 2200, 3000, 3800],
      ae: [600, 1700, 2400, 3300, 4200],
      schwa: [500, 1500, 2500, 3500, 4500]
    };
  }

  _buildFilterCascade(count) {
    for (let i = 0; i < count; i++) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = this.resonance;
      filter.gain.value = 0;
      this.filters.push(filter);
      if (i > 0) {
        this.filters[i - 1].connect(filter);
      }
    }
  }

  setVowel(vowel, smooth = true) {
    if (!this.vowelPresets[vowel]) vowel = 'a';
    this.currentVowel = vowel;
    const freqs = this.vowelPresets[vowel];
    freqs.forEach((freq, idx) => {
      if (this.filters[idx]) {
        if (smooth) {
          this.filters[idx].frequency.linearRampToValueAtTime(freq, this.ctx.currentTime + 0.05);
        } else {
          this.filters[idx].frequency.setValueAtTime(freq, this.ctx.currentTime);
        }
      }
    });
  }

  morphTo(vowel, amount = 1.0, duration = 0.2) {
    if (!this.vowelPresets[vowel]) return;
    const startFreqs = this.vowelPresets[this.currentVowel];
    const targetFreqs = this.vowelPresets[vowel];
    const now = this.ctx.currentTime;
    startFreqs.forEach((start, idx) => {
      const target = targetFreqs[idx] || start;
      const mid = start + (target - start) * amount;
      if (this.filters[idx]) {
        this.filters[idx].frequency.cancelScheduledValues(now);
        this.filters[idx].frequency.linearRampToValueAtTime(mid, now + duration);
      }
    });
    this.morphAmount = amount;
  }

  setResonance(q) {
    this.resonance = Math.max(0.5, Math.min(40, q));
    this.filters.forEach(f => {
      f.Q.linearRampToValueAtTime(this.resonance, this.ctx.currentTime + 0.02);
    });
  }

  setBandwidth(bw) {
    // Approximate bandwidth control via Q
    const q = Math.max(1, 1000 / bw);
    this.setResonance(q);
  }

  process(inputNode) {
    inputNode.connect(this.input);
    return this.output;
  }

  getFormantFrequencies() {
    return this.filters.map(f => f.frequency.value);
  }

  analyzeSpectrum(analyser) {
    const data = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(data);
    // Simple peak detection for formant estimation
    const peaks = [];
    for (let i = 2; i < data.length - 2; i++) {
      if (data[i] > data[i-1] && data[i] > data[i+1] && data[i] > -60) {
        peaks.push({ bin: i, mag: data[i], freq: (i * this.sampleRate) / analyser.fftSize });
      }
    }
    return peaks.slice(0, 5);
  }

  dispose() {
    this.filters.forEach(f => f.disconnect());
    this.input.disconnect();
    this.output.disconnect();
    this.filters = [];
  }

  // Additional utility methods for advanced control
  randomizeFormants(amount = 0.1) {
    this.filters.forEach(f => {
      const base = f.frequency.value;
      const jitter = base * (Math.random() * amount * 2 - amount);
      f.frequency.setValueAtTime(base + jitter, this.ctx.currentTime);
    });
  }

  setFormantShift(semitones) {
    const ratio = Math.pow(2, semitones / 12);
    const freqs = this.vowelPresets[this.currentVowel];
    freqs.forEach((freq, idx) => {
      if (this.filters[idx]) {
        this.filters[idx].frequency.setValueAtTime(freq * ratio, this.ctx.currentTime);
      }
    });
  }

  exportPreset() {
    return {
      vowel: this.currentVowel,
      resonance: this.resonance,
      gain: this.gain,
      formants: this.getFormantFrequencies()
    };
  }

  importPreset(preset) {
    if (preset.vowel) this.setVowel(preset.vowel, false);
    if (preset.resonance) this.setResonance(preset.resonance);
    if (preset.gain) this.output.gain.value = preset.gain;
  }
}

// Helper for vowel sequence playback
export function createFormantSequence(engine, sequence, bpm = 120) {
  const interval = (60 / bpm) * 1000;
  let step = 0;
  const id = setInterval(() => {
    const vowel = sequence[step % sequence.length];
    engine.setVowel(vowel);
    step++;
  }, interval);
  return () => clearInterval(id);
}
