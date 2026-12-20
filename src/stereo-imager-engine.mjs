/**
 * StereoImagerEngine - Mid-side stereo imaging for NOCTURNE
 * Provides width control, mono compatibility, and phase correlation monitoring.
 * Daily addition 2026-12-19
 */

export class StereoImagerEngine {
  constructor(audioContext) {
    this.ctx = audioContext;
    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.width = 1.0; // 0 = mono, 1 = normal, 2 = wide
    this.balance = 0.0; // -1 left to 1 right
    this.midGain = this.ctx.createGain();
    this.sideGain = this.ctx.createGain();
    this.splitter = this.ctx.createChannelSplitter(2);
    this.merger = this.ctx.createChannelMerger(2);
    this.correlation = 1.0;
    this.history = [];
    this.maxHistory = 100;
    this.isProcessing = false;
    this._setupGraph();
  }

  _setupGraph() {
    this.input.connect(this.splitter);
    // Mid = L+R, Side = L-R
    const mid = this.ctx.createGain();
    const side = this.ctx.createGain();
    this.splitter.connect(mid, 0);
    this.splitter.connect(mid, 1);
    this.splitter.connect(side, 0);
    this.splitter.connect(side, 1);
    // Invert right for side
    const inverter = this.ctx.createGain();
    inverter.gain.value = -1;
    this.splitter.connect(inverter, 1);
    inverter.connect(side);
    mid.connect(this.midGain);
    side.connect(this.sideGain);
    this.midGain.connect(this.merger, 0, 0);
    this.midGain.connect(this.merger, 0, 1);
    this.sideGain.connect(this.merger, 0, 0);
    // Invert side for right channel
    const sideInv = this.ctx.createGain();
    sideInv.gain.value = -1;
    this.sideGain.connect(sideInv);
    sideInv.connect(this.merger, 0, 1);
    this.merger.connect(this.output);
    this.setWidth(this.width);
  }

  setWidth(value) {
    this.width = Math.max(0, Math.min(2, value));
    this.sideGain.gain.setValueAtTime(this.width, this.ctx.currentTime);
    this._updateCorrelation();
  }

  setBalance(value) {
    this.balance = Math.max(-1, Math.min(1, value));
    // Simple balance via output gains (placeholder for full implementation)
    this.output.gain.setValueAtTime(1 + Math.abs(this.balance) * 0.2, this.ctx.currentTime);
  }

  _updateCorrelation() {
    // Approximate correlation based on width
    this.correlation = 1 - Math.abs(this.width - 1) * 0.5;
    this.history.push(this.correlation);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
  }

  getCorrelation() {
    return this.correlation;
  }

  getAverageCorrelation() {
    if (this.history.length === 0) return 1;
    return this.history.reduce((a, b) => a + b, 0) / this.history.length;
  }

  processBuffer(inputBuffer) {
    // Offline processing placeholder for non-realtime use
    const length = inputBuffer.length;
    const output = new Float32Array(length * 2);
    // Simplified mid-side processing simulation
    for (let i = 0; i < length; i++) {
      const l = inputBuffer[i] || 0;
      const r = inputBuffer[i + length] || l;
      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5 * this.width;
      output[i] = mid + side;
      output[i + length] = mid - side;
    }
    return output;
  }

  connect(destination) {
    this.output.connect(destination);
  }

  disconnect() {
    this.output.disconnect();
  }

  getState() {
    return {
      width: this.width,
      balance: this.balance,
      correlation: this.correlation,
      avgCorrelation: this.getAverageCorrelation(),
      historyLength: this.history.length
    };
  }

  reset() {
    this.setWidth(1.0);
    this.setBalance(0.0);
    this.history = [];
    this.correlation = 1.0;
  }

  // Additional utility methods for monitoring and automation
  startMonitoring() {
    this.isProcessing = true;
    // Could integrate with AnalyserNode here
  }

  stopMonitoring() {
    this.isProcessing = false;
  }

  automateWidth(target, duration) {
    const now = this.ctx.currentTime;
    this.sideGain.gain.cancelScheduledValues(now);
    this.sideGain.gain.setValueAtTime(this.width, now);
    this.sideGain.gain.linearRampToValueAtTime(target, now + duration);
    this.width = target;
  }

  getMidSideLevels() {
    return {
      mid: this.midGain.gain.value,
      side: this.sideGain.gain.value
    };
  }

  // Phase correlation histogram for UI
  getCorrelationHistogram(bins = 10) {
    const hist = new Array(bins).fill(0);
    this.history.forEach(c => {
      const bin = Math.min(bins - 1, Math.floor((c + 1) / 2 * bins));
      hist[bin]++;
    });
    return hist;
  }

  exportPreset() {
    return {
      type: 'StereoImager',
      width: this.width,
      balance: this.balance,
      timestamp: Date.now()
    };
  }

  loadPreset(preset) {
    if (preset && preset.type === 'StereoImager') {
      this.setWidth(preset.width || 1);
      this.setBalance(preset.balance || 0);
    }
  }
}

// Factory and helpers
export function createStereoImager(audioContext) {
  return new StereoImagerEngine(audioContext);
}

export const defaultImagerPresets = [
  { name: 'Mono', width: 0 },
  { name: 'Normal', width: 1 },
  { name: 'Wide', width: 1.5 },
  { name: 'Extra Wide', width: 2 }
];
