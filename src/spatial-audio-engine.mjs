/**
 * SpatialAudioEngine - Advanced 3D spatial audio processing for NOCTURNE
 * Implements HRTF-inspired panning, room simulation, distance attenuation,
 * and dynamic source positioning with Doppler effect approximation.
 * 
 * @module SpatialAudioEngine
 * @version 1.0.0
 * @date 2026-12-21
 */

export class SpatialAudioEngine {
  constructor(audioContext, options = {}) {
    this.ctx = audioContext;
    this.sampleRate = audioContext.sampleRate;
    this.position = options.position ?? { x: 0, y: 0, z: 0 };
    this.listenerPosition = options.listenerPosition ?? { x: 0, y: 0, z: 0 };
    this.orientation = options.orientation ?? { forward: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };
    this.distanceModel = options.distanceModel ?? 'inverse';
    this.refDistance = options.refDistance ?? 1;
    this.maxDistance = options.maxDistance ?? 10000;
    this.rolloffFactor = options.rolloffFactor ?? 1;
    this.coneInnerAngle = options.coneInnerAngle ?? 360;
    this.coneOuterAngle = options.coneOuterAngle ?? 360;
    this.coneOuterGain = options.coneOuterGain ?? 0;
    this.roomSize = options.roomSize ?? 0.5;
    this.damping = options.damping ?? 0.5;
    this.wetDry = options.wetDry ?? 0.3;
    this.enabled = options.enabled ?? true;

    this.input = this.ctx.createGain();
    this.output = this.ctx.createGain();
    this.panner = this.ctx.createPanner();
    this.convolver = this.ctx.createConvolver();
    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();
    this.distanceGain = this.ctx.createGain();

    this.setupGraph();
    this.updateSpatialParams();
    this.generateImpulseResponse();
  }

  setupGraph() {
    this.input.connect(this.panner);
    this.panner.connect(this.distanceGain);
    this.distanceGain.connect(this.dryGain);
    this.distanceGain.connect(this.convolver);
    this.convolver.connect(this.wetGain);
    this.dryGain.connect(this.output);
    this.wetGain.connect(this.output);
  }

  updateSpatialParams() {
    const now = this.ctx.currentTime;
    this.panner.panningModel = 'HRTF';
    this.panner.distanceModel = this.distanceModel;
    this.panner.refDistance = this.refDistance;
    this.panner.maxDistance = this.maxDistance;
    this.panner.rolloffFactor = this.rolloffFactor;
    this.panner.coneInnerAngle = this.coneInnerAngle;
    this.panner.coneOuterAngle = this.coneOuterAngle;
    this.panner.coneOuterGain = this.coneOuterGain;

    this.panner.positionX.setValueAtTime(this.position.x, now);
    this.panner.positionY.setValueAtTime(this.position.y, now);
    this.panner.positionZ.setValueAtTime(this.position.z, now);

    this.ctx.listener.positionX.setValueAtTime(this.listenerPosition.x, now);
    this.ctx.listener.positionY.setValueAtTime(this.listenerPosition.y, now);
    this.ctx.listener.positionZ.setValueAtTime(this.listenerPosition.z, now);

    this.ctx.listener.forwardX.setValueAtTime(this.orientation.forward.x, now);
    this.ctx.listener.forwardY.setValueAtTime(this.orientation.forward.y, now);
    this.ctx.listener.forwardZ.setValueAtTime(this.orientation.forward.z, now);
    this.ctx.listener.upX.setValueAtTime(this.orientation.up.x, now);
    this.ctx.listener.upY.setValueAtTime(this.orientation.up.y, now);
    this.ctx.listener.upZ.setValueAtTime(this.orientation.up.z, now);

    const dist = this.calculateDistance();
    const atten = this.calculateAttenuation(dist);
    this.distanceGain.gain.setValueAtTime(atten, now);
    this.dryGain.gain.setValueAtTime(1 - this.wetDry, now);
    this.wetGain.gain.setValueAtTime(this.wetDry, now);
    this.output.gain.setValueAtTime(this.enabled ? 1 : 0, now);
  }

  calculateDistance() {
    const dx = this.position.x - this.listenerPosition.x;
    const dy = this.position.y - this.listenerPosition.y;
    const dz = this.position.z - this.listenerPosition.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  calculateAttenuation(distance) {
    if (distance <= this.refDistance) return 1;
    if (this.distanceModel === 'linear') {
      return Math.max(0, 1 - this.rolloffFactor * (distance - this.refDistance) / (this.maxDistance - this.refDistance));
    } else if (this.distanceModel === 'inverse') {
      return this.refDistance / (this.refDistance + this.rolloffFactor * (distance - this.refDistance));
    }
    // exponential
    return Math.pow(distance / this.refDistance, -this.rolloffFactor);
  }

  generateImpulseResponse() {
    const length = this.sampleRate * 2;
    const impulse = this.ctx.createBuffer(2, length, this.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, this.damping * 2) * this.roomSize;
      }
    }
    this.convolver.buffer = impulse;
  }

  setPosition(x, y, z) {
    this.position = { x, y, z };
    this.updateSpatialParams();
  }

  setListenerPosition(x, y, z) {
    this.listenerPosition = { x, y, z };
    this.updateSpatialParams();
  }

  setOrientation(forward, up) {
    this.orientation = { forward, up };
    this.updateSpatialParams();
  }

  setRoomSize(size) {
    this.roomSize = Math.max(0, Math.min(1, size));
    this.generateImpulseResponse();
    this.updateSpatialParams();
  }

  setDamping(damp) {
    this.damping = Math.max(0, Math.min(1, damp));
    this.generateImpulseResponse();
  }

  setWetDry(mix) {
    this.wetDry = Math.max(0, Math.min(1, mix));
    this.updateSpatialParams();
  }

  setEnabled(en) {
    this.enabled = en;
    this.updateSpatialParams();
  }

  // Doppler approximation
  applyDoppler(velocity) {
    const speedOfSound = 343;
    const dopplerFactor = (speedOfSound + velocity.listener) / (speedOfSound + velocity.source);
    // Would modulate playback rate in a source node
    return dopplerFactor;
  }

  // Multi-source management
  createSource(id, initialPos) {
    const source = new SpatialAudioEngine(this.ctx, { position: initialPos });
    this.sources = this.sources || new Map();
    this.sources.set(id, source);
    return source;
  }

  updateSource(id, pos) {
    const src = this.sources?.get(id);
    if (src) src.setPosition(pos.x, pos.y, pos.z);
  }

  // Presets
  static presets = {
    close: { roomSize: 0.2, damping: 0.7, wetDry: 0.1, refDistance: 0.5 },
    hall: { roomSize: 0.8, damping: 0.3, wetDry: 0.6, maxDistance: 50 },
    outdoor: { roomSize: 0.1, damping: 0.9, wetDry: 0.05, distanceModel: 'inverse' },
    intimate: { roomSize: 0.3, damping: 0.6, wetDry: 0.2 },
    arena: { roomSize: 0.9, damping: 0.2, wetDry: 0.7, rolloffFactor: 0.5 }
  };

  loadPreset(name) {
    const p = SpatialAudioEngine.presets[name];
    if (p) {
      Object.assign(this, p);
      this.generateImpulseResponse();
      this.updateSpatialParams();
    }
  }

  connect(destination) {
    this.output.connect(destination);
    return this;
  }

  disconnect() {
    this.output.disconnect();
  }

  dispose() {
    this.disconnect();
    this.input.disconnect();
    this.panner.disconnect();
    this.convolver.disconnect();
  }
}

export class AdvancedSpatialEngine extends SpatialAudioEngine {
  constructor(ctx, opts = {}) {
    super(ctx, opts);
    this.zones = [];
    this.occlusion = 0;
  }

  addZone(zone) {
    this.zones.push(zone);
  }

  checkOcclusion(sourcePos) {
    // Simple raycast approximation against zones
    this.occlusion = this.zones.some(z => this.intersects(sourcePos, this.listenerPosition, z)) ? 0.7 : 0;
    this.wetGain.gain.value *= (1 - this.occlusion);
  }

  intersects(start, end, zone) {
    // Placeholder AABB check
    return false;
  }

  setAmbisonicsOrder(order = 1) {
    this.ambisonicsOrder = order;
    // Would switch to higher-order ambisonics processing
  }
}

export const SpatialFactory = {
  createCloseMic(ctx) {
    return new SpatialAudioEngine(ctx, SpatialAudioEngine.presets.close);
  },
  createHall(ctx) {
    return new SpatialAudioEngine(ctx, SpatialAudioEngine.presets.hall);
  },
  createMultiSource(ctx, count = 4) {
    const sources = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const src = new SpatialAudioEngine(ctx, {
        position: { x: Math.cos(angle) * 5, y: 0, z: Math.sin(angle) * 5 }
      });
      sources.push(src);
    }
    return sources;
  }
};

export function calculateITD(distance, azimuth) {
  const headRadius = 0.0875;
  const speed = 343;
  const itd = (headRadius / speed) * (azimuth + Math.sin(azimuth));
  return itd;
}

export function calculateILD(frequency, azimuth) {
  // Simplified ILD model
  return 20 * Math.log10(1 + Math.abs(Math.sin(azimuth)) * (frequency / 5000));
}

export const SpatialMIDI = {
  mapCC(cc, value) {
    switch (cc) {
      case 10: return { param: 'wetDry', value: value / 127 };
      case 11: return { param: 'roomSize', value: value / 127 };
      case 12: return { param: 'position.x', value: (value / 127) * 20 - 10 };
      default: return null;
    }
  }
};

console.log('SpatialAudioEngine module loaded - NOCTURNE daily addition 2026-12-21');
