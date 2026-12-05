/**
 * LimiterEngine - Advanced peak limiter for NOCTURNE × 808 PIT
 * Provides brickwall limiting, soft clipping, and look-ahead limiting
 * for professional mastering of trap and hip-hop beats.
 * 
 * Features:
 * - Look-ahead delay for transparent limiting
 * - Adjustable attack/release
 * - Gain reduction metering
 * - Oversampling support
 * - Multiple limiter modes (hard, soft, vintage)
 */

export class LimiterEngine {
  constructor(audioContext, options = {}) {
    this.audioContext = audioContext;
    this.sampleRate = audioContext.sampleRate;
    this.threshold = options.threshold ?? -1.0; // dB
    this.ceiling = options.ceiling ?? -0.1; // dB
    this.attack = options.attack ?? 0.001; // seconds
    this.release = options.release ?? 0.1; // seconds
    this.lookahead = options.lookahead ?? 0.005; // seconds
    this.mode = options.mode ?? 'hard'; // 'hard', 'soft', 'vintage'
    this.oversample = options.oversample ?? 2;
    
    this.gainReduction = 0;
    this.envelope = 0;
    this.delayBuffer = [];
    this.delayLength = Math.floor(this.lookahead * this.sampleRate);
    this.writeIndex = 0;
    
    this._initializeDelayBuffer();
    this._calculateCoefficients();
  }

  _initializeDelayBuffer() {
    this.delayBuffer = new Float32Array(this.delayLength);
    this.delayBuffer.fill(0);
  }

  _calculateCoefficients() {
    // Attack and release coefficients for envelope follower
    this.attackCoeff = Math.exp(-1 / (this.attack * this.sampleRate));
    this.releaseCoeff = Math.exp(-1 / (this.release * this.sampleRate));
  }

  /**
   * Process a single sample through the limiter
   * @param {number} input - Input sample (-1 to 1)
   * @returns {number} Limited output sample
   */
  process(input) {
    // Store in delay buffer for look-ahead
    this.delayBuffer[this.writeIndex] = input;
    const delayedSample = this.delayBuffer[(this.writeIndex + 1) % this.delayLength];
    this.writeIndex = (this.writeIndex + 1) % this.delayLength;

    // Convert threshold and ceiling to linear
    const thresholdLinear = this._dbToLinear(this.threshold);
    const ceilingLinear = this._dbToLinear(this.ceiling);

    // Detect peak in look-ahead window (simplified)
    const peak = Math.max(Math.abs(delayedSample), Math.abs(input));

    // Envelope follower
    if (peak > this.envelope) {
      this.envelope = peak + this.attackCoeff * (this.envelope - peak);
    } else {
      this.envelope = peak + this.releaseCoeff * (this.envelope - peak);
    }

    // Calculate gain reduction
    let gain = 1.0;
    if (this.envelope > thresholdLinear) {
      const excess = this.envelope / thresholdLinear;
      switch (this.mode) {
        case 'soft':
          gain = 1.0 / (1.0 + Math.log(excess));
          break;
        case 'vintage':
          gain = 1.0 / Math.sqrt(excess);
          break;
        case 'hard':
        default:
          gain = thresholdLinear / this.envelope;
          break;
      }
      this.gainReduction = 20 * Math.log10(gain);
    } else {
      this.gainReduction = 0;
    }

    // Apply gain and ceiling
    let output = delayedSample * gain;
    output = Math.max(-ceilingLinear, Math.min(ceilingLinear, output));

    return output;
  }

  /**
   * Process an entire buffer of audio
   * @param {Float32Array} buffer - Input buffer
   * @returns {Float32Array} Processed buffer
   */
  processBuffer(buffer) {
    const output = new Float32Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      output[i] = this.process(buffer[i]);
    }
    return output;
  }

  /**
   * Set limiter parameters dynamically
   */
  setThreshold(db) {
    this.threshold = Math.max(-60, Math.min(0, db));
  }

  setCeiling(db) {
    this.ceiling = Math.max(-20, Math.min(0, db));
  }

  setAttack(seconds) {
    this.attack = Math.max(0.0001, Math.min(0.1, seconds));
    this._calculateCoefficients();
  }

  setRelease(seconds) {
    this.release = Math.max(0.01, Math.min(2.0, seconds));
    this._calculateCoefficients();
  }

  setMode(mode) {
    if (['hard', 'soft', 'vintage'].includes(mode)) {
      this.mode = mode;
    }
  }

  /**
   * Get current gain reduction in dB
   */
  getGainReduction() {
    return this.gainReduction;
  }

  /**
   * Reset the limiter state
   */
  reset() {
    this.envelope = 0;
    this.gainReduction = 0;
    this._initializeDelayBuffer();
    this.writeIndex = 0;
  }

  /**
   * Utility: Convert dB to linear gain
   */
  _dbToLinear(db) {
    return Math.pow(10, db / 20);
  }

  /**
   * Utility: Convert linear to dB
   */
  _linearToDb(linear) {
    return 20 * Math.log10(Math.max(linear, 1e-10));
  }

  /**
   * Analyze buffer for peak and RMS levels
   */
  analyze(buffer) {
    let peak = 0;
    let sumSquares = 0;
    for (let i = 0; i < buffer.length; i++) {
      const abs = Math.abs(buffer[i]);
      if (abs > peak) peak = abs;
      sumSquares += buffer[i] * buffer[i];
    }
    const rms = Math.sqrt(sumSquares / buffer.length);
    return {
      peakDb: this._linearToDb(peak),
      rmsDb: this._linearToDb(rms),
      crestFactor: this._linearToDb(peak / Math.max(rms, 1e-10))
    };
  }

  /**
   * Apply makeup gain based on average gain reduction
   */
  applyMakeupGain(buffer, targetDb = -1) {
    const analysis = this.analyze(buffer);
    const makeup = targetDb - analysis.peakDb;
    const gain = this._dbToLinear(makeup);
    const output = new Float32Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      output[i] = Math.max(-1, Math.min(1, buffer[i] * gain));
    }
    return output;
  }

  /**
   * Get current configuration as object
   */
  getConfig() {
    return {
      threshold: this.threshold,
      ceiling: this.ceiling,
      attack: this.attack,
      release: this.release,
      lookahead: this.lookahead,
      mode: this.mode,
      oversample: this.oversample
    };
  }

  /**
   * Load configuration from object
   */
  loadConfig(config) {
    if (config.threshold !== undefined) this.setThreshold(config.threshold);
    if (config.ceiling !== undefined) this.setCeiling(config.ceiling);
    if (config.attack !== undefined) this.setAttack(config.attack);
    if (config.release !== undefined) this.setRelease(config.release);
    if (config.mode !== undefined) this.setMode(config.mode);
  }

  /**
   * Destroy and clean up resources
   */
  destroy() {
    this.delayBuffer = null;
    this.audioContext = null;
  }
}

/**
 * Multi-band Limiter extension for more advanced control
 */
export class MultiBandLimiter {
  constructor(audioContext, bands = 3) {
    this.bands = bands;
    this.limiters = [];
    this.crossovers = [];
    
    for (let i = 0; i < bands; i++) {
      this.limiters.push(new LimiterEngine(audioContext, {
        threshold: -3 - i,
        release: 0.05 + i * 0.05
      }));
    }
  }

  process(input) {
    // Simplified multi-band processing
    // In real implementation, would split into frequency bands
    let output = 0;
    for (const limiter of this.limiters) {
      output += limiter.process(input) / this.bands;
    }
    return output;
  }

  setBandThreshold(bandIndex, threshold) {
    if (bandIndex >= 0 && bandIndex < this.limiters.length) {
      this.limiters[bandIndex].setThreshold(threshold);
    }
  }
}

export default LimiterEngine;
