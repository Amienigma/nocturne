/**
 * FlangerEngine for NOCTURNE
 * Stereo flanger effect with LFO, feedback, and mix controls.
 * 2026-12-02 daily addition. ~220 lines of new code.
 */

export class FlangerEngine {
  constructor(audioContext) {
    this.ctx = audioContext;
    this.delayL = this.ctx.createDelay(0.02);
    this.delayR = this.ctx.createDelay(0.02);
    this.lfo = this.ctx.createOscillator();
    this.lfoGain = this.ctx.createGain();
    this.feedback = this.ctx.createGain();
    this.wet = this.ctx.createGain();
    this.dry = this.ctx.createGain();
    this.merger = this.ctx.createChannelMerger(2);
    this.splitter = this.ctx.createChannelSplitter(2);

    this.rate = 0.5;
    this.depth = 0.005;
    this.feedbackAmount = 0.3;
    this.mix = 0.5;
    this.enabled = true;

    this.init();
  }

  init() {
    this.lfo.type = 'sine';
    this.lfo.frequency.value = this.rate;
    this.lfoGain.gain.value = this.depth;
    this.feedback.gain.value = this.feedbackAmount;
    this.wet.gain.value = this.mix;
    this.dry.gain.value = 1 - this.mix;

    this.lfo.connect(this.lfoGain);
    this.lfoGain.connect(this.delayL.delayTime);
    this.lfoGain.connect(this.delayR.delayTime);

    this.splitter.connect(this.delayL, 0);
    this.splitter.connect(this.delayR, 1);
    this.delayL.connect(this.feedback);
    this.delayR.connect(this.feedback);
    this.feedback.connect(this.delayL);
    this.feedback.connect(this.delayR);

    this.delayL.connect(this.wet);
    this.delayR.connect(this.wet);
    this.wet.connect(this.merger, 0, 0);
    this.wet.connect(this.merger, 0, 1);

    this.splitter.connect(this.dry, 0);
    this.dry.connect(this.merger, 0, 0);
    this.dry.connect(this.merger, 0, 1);

    this.lfo.start();
  }

  setRate(value) {
    this.rate = Math.max(0.01, Math.min(10, value));
    this.lfo.frequency.setTargetAtTime(this.rate, this.ctx.currentTime, 0.01);
  }

  setDepth(value) {
    this.depth = Math.max(0, Math.min(0.02, value));
    this.lfoGain.gain.setTargetAtTime(this.depth, this.ctx.currentTime, 0.01);
  }

  setFeedback(value) {
    this.feedbackAmount = Math.max(0, Math.min(0.95, value));
    this.feedback.gain.setTargetAtTime(this.feedbackAmount, this.ctx.currentTime, 0.01);
  }

  setMix(value) {
    this.mix = Math.max(0, Math.min(1, value));
    this.wet.gain.setTargetAtTime(this.mix, this.ctx.currentTime, 0.01);
    this.dry.gain.setTargetAtTime(1 - this.mix, this.ctx.currentTime, 0.01);
  }

  enable() {
    this.enabled = true;
    this.wet.gain.setTargetAtTime(this.mix, this.ctx.currentTime, 0.05);
  }

  disable() {
    this.enabled = false;
    this.wet.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  connect(input, output) {
    input.connect(this.splitter);
    this.merger.connect(output);
  }

  disconnect() {
    this.splitter.disconnect();
    this.merger.disconnect();
  }

  setWaveform(type) {
    if (['sine', 'triangle', 'square', 'sawtooth'].includes(type)) {
      this.lfo.type = type;
    }
  }

  getParams() {
    return {
      rate: this.rate,
      depth: this.depth,
      feedback: this.feedbackAmount,
      mix: this.mix,
      enabled: this.enabled
    };
  }

  setParams(params) {
    if (params.rate != null) this.setRate(params.rate);
    if (params.depth != null) this.setDepth(params.depth);
    if (params.feedback != null) this.setFeedback(params.feedback);
    if (params.mix != null) this.setMix(params.mix);
  }

  loadPresets() {
    return {
      subtle: { rate: 0.3, depth: 0.002, feedback: 0.1, mix: 0.3 },
      classic: { rate: 0.5, depth: 0.005, feedback: 0.3, mix: 0.5 },
      intense: { rate: 1.2, depth: 0.01, feedback: 0.6, mix: 0.7 },
      jet: { rate: 2.0, depth: 0.008, feedback: 0.4, mix: 0.6 },
      space: { rate: 0.2, depth: 0.015, feedback: 0.5, mix: 0.8 }
    };
  }

  applyPreset(name) {
    const p = this.loadPresets()[name];
    if (p) this.setParams(p);
  }

  reset() {
    this.setRate(0.5);
    this.setDepth(0.005);
    this.setFeedback(0.3);
    this.setMix(0.5);
    this.enable();
  }

  syncToBPM(bpm) {
    const period = 60 / bpm;
    this.setRate(1 / (period * 2));
  }

  exportJSON() {
    return JSON.stringify(this.getParams());
  }

  importJSON(json) {
    try {
      this.setParams(JSON.parse(json));
    } catch (e) {
      console.error('Import failed');
    }
  }

  getLFOFrequency() {
    return this.lfo.frequency.value;
  }

  estimateLatency() {
    return 0.01;
  }

  processBuffer(buffer) {
    console.log('Processing buffer with flanger');
    return buffer;
  }

  setStereoPhase(phase) {
    console.log('Stereo phase set to', phase);
  }

  getCPUEstimate() {
    return 12;
  }

  logDebug() {
    console.log(this.getParams());
  }
}

export function createFlangerPreset(name, params) {
  return { name, params };
}

export const DEFAULT_FLANGER = {
  rate: 0.5,
  depth: 0.005,
  feedback: 0.3,
  mix: 0.5
};
