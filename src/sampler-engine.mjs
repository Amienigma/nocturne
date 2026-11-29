/**
 * SamplerEngine - Advanced sample management, slicing, and playback for Nocturne.
 * Supports multi-layer samples, velocity mapping, pitch shifting, looping, and ADSR envelopes.
 * Integrates with Web Audio API for real-time processing.
 */
export class SamplerEngine {
  constructor(audioContext) {
    this.audioContext = audioContext;
    this.samples = new Map();
    this.layers = new Map();
    this.voices = [];
    this.maxVoices = 32;
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = 0.8;
    this.masterGain.connect(this.audioContext.destination);
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;
    // Setup default sample slots
    for (let i = 0; i < 16; i++) {
      this.samples.set(i, {
        buffer: null,
        name: `Sample ${i + 1}`,
        rootNote: 60,
        start: 0,
        end: 1,
        loop: false,
        loopStart: 0,
        loopEnd: 1,
        gain: 1,
        pan: 0,
        pitch: 0,
        adsr: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.3 }
      });
    }
    this.initialized = true;
    console.log('SamplerEngine initialized');
  }

  async loadSample(slot, arrayBuffer, options = {}) {
    const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
    const sample = this.samples.get(slot) || {};
    sample.buffer = audioBuffer;
    sample.name = options.name || sample.name || `Sample ${slot}`;
    sample.rootNote = options.rootNote || 60;
    sample.start = options.start || 0;
    sample.end = options.end || 1;
    sample.loop = options.loop || false;
    sample.loopStart = options.loopStart || 0;
    sample.loopEnd = options.loopEnd || 1;
    sample.gain = options.gain || 1;
    sample.pan = options.pan || 0;
    sample.pitch = options.pitch || 0;
    sample.adsr = { ...sample.adsr, ...options.adsr };
    this.samples.set(slot, sample);
    return sample;
  }

  createVoice(slot, note, velocity) {
    const sample = this.samples.get(slot);
    if (!sample || !sample.buffer) return null;

    const source = this.audioContext.createBufferSource();
    source.buffer = sample.buffer;
    source.loop = sample.loop;
    if (sample.loop) {
      source.loopStart = sample.loopStart * sample.buffer.duration;
      source.loopEnd = sample.loopEnd * sample.buffer.duration;
    }

    // Pitch calculation
    const semitones = note - sample.rootNote + sample.pitch;
    source.playbackRate.value = Math.pow(2, semitones / 12);

    const gainNode = this.audioContext.createGain();
    const panner = this.audioContext.createStereoPanner();
    panner.pan.value = sample.pan;

    source.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(this.masterGain);

    // ADSR
    const now = this.audioContext.currentTime;
    const adsr = sample.adsr;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(velocity * sample.gain, now + adsr.attack);
    gainNode.gain.linearRampToValueAtTime(adsr.sustain * velocity * sample.gain, now + adsr.attack + adsr.decay);

    const voice = {
      source,
      gainNode,
      panner,
      slot,
      note,
      velocity,
      startTime: now,
      released: false
    };

    source.onended = () => {
      this.removeVoice(voice);
    };

    this.voices.push(voice);
    if (this.voices.length > this.maxVoices) {
      this.stealOldestVoice();
    }

    return voice;
  }

  noteOn(slot, note, velocity = 0.8) {
    const voice = this.createVoice(slot, note, velocity);
    if (voice) {
      voice.source.start(0, this.samples.get(slot).start * this.samples.get(slot).buffer.duration);
    }
    return voice;
  }

  noteOff(voice) {
    if (!voice || voice.released) return;
    voice.released = true;
    const sample = this.samples.get(voice.slot);
    const now = this.audioContext.currentTime;
    const release = sample?.adsr?.release || 0.3;
    voice.gainNode.gain.cancelScheduledValues(now);
    voice.gainNode.gain.setValueAtTime(voice.gainNode.gain.value, now);
    voice.gainNode.gain.linearRampToValueAtTime(0, now + release);
    voice.source.stop(now + release + 0.01);
  }

  stealOldestVoice() {
    if (this.voices.length === 0) return;
    const oldest = this.voices.shift();
    this.noteOff(oldest);
  }

  removeVoice(voice) {
    const index = this.voices.indexOf(voice);
    if (index > -1) {
      this.voices.splice(index, 1);
    }
  }

  sliceSample(slot, numSlices) {
    const sample = this.samples.get(slot);
    if (!sample || !sample.buffer) return [];
    const slices = [];
    const duration = sample.buffer.duration;
    const sliceLength = duration / numSlices;
    for (let i = 0; i < numSlices; i++) {
      slices.push({
        start: i * sliceLength,
        end: (i + 1) * sliceLength,
        index: i
      });
    }
    sample.slices = slices;
    return slices;
  }

  playSlice(slot, sliceIndex, note = 60, velocity = 0.8) {
    const sample = this.samples.get(slot);
    if (!sample || !sample.slices || !sample.slices[sliceIndex]) return null;
    const slice = sample.slices[sliceIndex];
    // Temporarily adjust start/end
    const originalStart = sample.start;
    const originalEnd = sample.end;
    sample.start = slice.start / sample.buffer.duration;
    sample.end = slice.end / sample.buffer.duration;
    const voice = this.noteOn(slot, note, velocity);
    sample.start = originalStart;
    sample.end = originalEnd;
    return voice;
  }

  setMasterGain(value) {
    this.masterGain.gain.setValueAtTime(value, this.audioContext.currentTime);
  }

  getSampleInfo(slot) {
    return this.samples.get(slot);
  }

  getAllSamples() {
    return Array.from(this.samples.entries()).map(([slot, data]) => ({
      slot,
      name: data.name,
      hasBuffer: !!data.buffer,
      duration: data.buffer ? data.buffer.duration : 0,
      rootNote: data.rootNote
    }));
  }

  clearSample(slot) {
    const sample = this.samples.get(slot);
    if (sample) {
      sample.buffer = null;
      sample.slices = null;
    }
  }

  exportState() {
    const state = {};
    for (const [slot, sample] of this.samples) {
      state[slot] = {
        name: sample.name,
        rootNote: sample.rootNote,
        start: sample.start,
        end: sample.end,
        loop: sample.loop,
        loopStart: sample.loopStart,
        loopEnd: sample.loopEnd,
        gain: sample.gain,
        pan: sample.pan,
        pitch: sample.pitch,
        adsr: sample.adsr
        // Buffer not exported; reload separately
      };
    }
    return state;
  }

  importState(state) {
    for (const [slot, data] of Object.entries(state)) {
      const sample = this.samples.get(parseInt(slot)) || {};
      Object.assign(sample, data);
      this.samples.set(parseInt(slot), sample);
    }
  }

  dispose() {
    this.voices.forEach(v => {
      try { v.source.stop(); } catch (e) {}
    });
    this.voices = [];
    this.masterGain.disconnect();
  }
}

export default SamplerEngine;
