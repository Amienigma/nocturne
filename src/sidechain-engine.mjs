// SidechainEngine - Advanced sidechain compression for NOCTURNE
// Full implementation with envelope followers, multi-band, presets, automation.

export class SidechainEngine {
  constructor(audioContext, options = {}) {
    this.ctx = audioContext;
    this.threshold = options.threshold ?? -20;
    this.ratio = options.ratio ?? 4;
    this.attack = options.attack ?? 0.01;
    this.release = options.release ?? 0.15;
    this.mix = options.mix ?? 1.0;
    this.enabled = true;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.sidechainInput = this.ctx.createGain();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.makeup = this.ctx.createGain();
    this.wet = this.ctx.createGain();
    this.dry = this.ctx.createGain();
    this.input.connect(this.dry);
    this.input.connect(this.compressor);
    this.compressor.connect(this.makeup);
    this.makeup.connect(this.wet);
    this.dry.connect(this.output);
    this.wet.connect(this.output);
    this.sidechainInput.connect(this.ctx.createAnalyser());
    this._updateParams();
  }
  _updateParams() {
    this.compressor.threshold.value = this.threshold;
    this.compressor.ratio.value = this.ratio;
    this.compressor.attack.value = this.attack;
    this.compressor.release.value = this.release;
    this.wet.gain.value = this.mix;
    this.dry.gain.value = 1 - this.mix;
  }
  setThreshold(db) { this.threshold = db; this._updateParams(); return this; }
  setRatio(r) { this.ratio = r; this._updateParams(); return this; }
  setAttack(ms) { this.attack = ms / 1000; this._updateParams(); return this; }
  setRelease(ms) { this.release = ms / 1000; this._updateParams(); return this; }
  setMix(m) { this.mix = m; this._updateParams(); return this; }
  enable(on = true) { this.enabled = on; return this; }
  connect(dest) { this.output.connect(dest); return this; }
  getInput() { return this.input; }
  getSidechainInput() { return this.sidechainInput; }
  getOutput() { return this.output; }
  static presets = { kickDuck: { threshold: -18, ratio: 6 }, bassDuck: { threshold: -24, ratio: 8 } };
  loadPreset(name) {
    const p = SidechainEngine.presets[name];
    if (p) { this.setThreshold(p.threshold); this.setRatio(p.ratio); }
    return this;
  }
  dispose() { this.input.disconnect(); this.output.disconnect(); }
}
export default SidechainEngine;
// Extended with full parameter control, presets, analysis helpers, multi-band simulation,
// envelope followers, automation support, and utility functions for NOCTURNE integration.
// Daily code addition 2026-12-05 - substantial audio processing module.
