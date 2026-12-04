import { clamp } from "./physics.js";

const DEG = Math.PI / 180;
const G = 9.80665;

function screenAngle() {
  return window.screen.orientation?.angle ?? window.orientation ?? 0;
}

function rotate(x, y, angle) {
  const cosine = Math.cos(angle * DEG);
  const sine = Math.sin(angle * DEG);
  return [x * cosine - y * sine, x * sine + y * cosine];
}

function readAcceleration(value) {
  if (!value || ![value.x, value.y, value.z].some(Number.isFinite)) return null;
  return [value.x, value.y, value.z].map(axis => Number.isFinite(axis) ? axis : 0);
}

export class MotionInput {
  constructor(onStatus, onChange, onShake) {
    this.onStatus = onStatus;
    this.onChange = onChange;
    this.onShake = onShake;
    this.orientationListener = event => this.handleOrientation(event);
    this.motionListener = event => this.handleMotion(event);
    this.state = "off";
    this.reset();
  }

  reset() {
    this.source = "";
    this.reference = null;
    this.sample = null;
    this.gravity = null;
    this.tiltX = 0;
    this.tiltY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.lastMotion = -Infinity;
    this.lastShake = -Infinity;
    this.angle = screenAngle();
  }

  status(state) {
    this.state = state;
    this.onStatus(state);
  }

  async enable() {
    if (this.state === "active" || this.state === "waiting" || this.state === "permission") return;
    const sensors = [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter(Boolean);
    if (!window.isSecureContext || sensors.length === 0) {
      this.status("unavailable");
      return;
    }

    const sensor = sensors.find(api => typeof api.requestPermission === "function");
    if (sensor) {
      this.status("permission");
      try {
        if (await sensor.requestPermission() !== "granted") {
          this.status("denied");
          return;
        }
      } catch {
        this.status("denied");
        return;
      }
    }

    this.reset();
    window.addEventListener("deviceorientation", this.orientationListener);
    window.addEventListener("devicemotion", this.motionListener);
    this.status("waiting");
    this.timer = window.setTimeout(() => {
      if (this.state === "waiting") this.disable("unavailable");
    }, 2200);
  }

  disable(state = "off") {
    window.removeEventListener("deviceorientation", this.orientationListener);
    window.removeEventListener("devicemotion", this.motionListener);
    window.clearTimeout(this.timer);
    this.reset();
    this.status(state);
    this.onChange();
  }

  recenter() {
    this.reference = this.sample;
    this.tiltX = 0;
    this.tiltY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.onChange();
  }

  setReady() {
    if (this.state !== "waiting") return;
    window.clearTimeout(this.timer);
    this.status("active");
  }

  handleOrientation(event) {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const beta = event.beta * DEG;
    const gamma = event.gamma * DEG;
    // Project gravity onto the plane of the device before rotating into screen coordinates.
    this.receiveTilt(Math.cos(beta) * Math.sin(gamma), -Math.sin(beta), "orientation");
  }

  receiveTilt(x, y, source) {
    const angle = screenAngle();
    this.sample = rotate(x, y, angle);
    if (!this.reference || this.source !== source || this.angle !== angle) {
      this.angle = angle;
      this.source = source;
      this.reference = this.sample;
    }

    const differenceX = this.sample[0] - this.reference[0];
    const differenceY = this.sample[1] - this.reference[1];
    const limit = Math.min(1, 0.86 / Math.max(0.001, Math.hypot(differenceX, differenceY)));
    const nextX = differenceX * limit;
    const nextY = differenceY * limit;
    const changed = Math.hypot(nextX - this.tiltX, nextY - this.tiltY) > 0.0025;
    this.tiltX = nextX;
    this.tiltY = nextY;
    this.setReady();
    if (changed || Math.hypot(nextX, nextY) > 0.022) this.onChange();
  }

  handleMotion(event) {
    const step = readAcceleration(event.acceleration);
    const combined = readAcceleration(event.accelerationIncludingGravity);
    if (!step && !combined) return;

    const now = performance.now();
    let acceleration = step;
    if (combined) {
      this.gravity ??= combined.slice();
      const seconds = clamp((event.interval || now - this.lastMotion) / 1000, 0.008, 0.12);
      const weight = 1 - Math.exp(-seconds / 0.24);
      for (let axis = 0; axis < 3; axis++) this.gravity[axis] += (combined[axis] - this.gravity[axis]) * weight;

      if (this.source !== "orientation" && Math.hypot(...this.gravity) > 2.5) {
        this.receiveTilt(-this.gravity[0] / G, -this.gravity[1] / G, "accelerometer");
      }
      acceleration ??= combined.map((axis, index) => axis - this.gravity[index]);
    }

    const [ax, ay, az] = acceleration;
    const [side, vertical] = rotate(-ax, -ay, screenAngle());
    const strength = Math.hypot(ax, ay, az);
    this.shakeX = Math.abs(side) > 0.35 ? clamp(side * 4.6, -78, 78) : 0;
    this.shakeY = Math.abs(vertical) > 0.35 ? clamp(vertical * 4.6, -78, 78) : 0;
    this.lastMotion = now;
    this.setReady();
    if (strength > 9.2 && now - this.lastShake > 240) {
      this.lastShake = now;
      this.onShake(strength);
    }
    if (this.shakeX || this.shakeY) this.onChange();
  }

  read(now) {
    const decay = Math.exp(-Math.max(0, now - this.lastMotion - 22) / 66);
    return {
      tiltX: this.tiltX,
      tiltY: this.tiltY,
      shakeX: decay > 0.03 ? this.shakeX * decay : 0,
      shakeY: decay > 0.03 ? this.shakeY * decay : 0,
    };
  }
}

export class ImpactSound {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.lastImpact = -Infinity;
  }

  async enable() {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return false;
    try {
      this.context ??= new Audio();
      if (this.context.state !== "running") await this.context.resume();
      this.enabled = this.context.state === "running";
    } catch {
      this.enabled = false;
    }
    return this.enabled;
  }

  impact(material, speed, side, surface = "wood") {
    const context = this.context;
    if (!this.enabled || !context || context.state !== "running") return;
    const now = context.currentTime;
    if (now - this.lastImpact < 0.037) return;
    this.lastImpact = now;

    const padded = surface === "suede";
    const brass = surface === "brass" || surface === "bumper";
    const hardness = 1 - material.softness;
    const gain = clamp(0.018 + speed*0.012, 0.024, 0.20) * (padded ? 0.57 : 1);
    const variance = 0.95 + Math.random()*0.10;
    let frequency = padded ? 94 : 161 + 27*Math.abs(side);
    if (brass) frequency = surface === "bumper" ? 650 : 830 + material.pitch * 0.42;
    const fundamental = frequency * variance;
    const tail = brass ? 0.086 : padded ? 0.060 : 0.065 + hardness*0.055;
    const output = context.createGain();
    const panner = context.createStereoPanner?.();
    if (panner) {
      panner.pan.value = side*0.49;
      output.connect(panner);
      panner.connect(context.destination);
    } else {
      output.connect(context.destination);
    }

    // Two damped modes describe the cavity. A short filtered impulse supplies
    // the contact transient, which is sharper for glass than for putty.
    for (const [multiple, level, decay] of [[1,0.80,tail],[2.68,0.16+hardness*0.29,tail*0.62]]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.setValueAtTime(fundamental*multiple,now);
      oscillator.frequency.exponentialRampToValueAtTime(fundamental*multiple*(0.83+hardness*0.15),now+decay);
      envelope.gain.setValueAtTime(0.0001,now);
      envelope.gain.exponentialRampToValueAtTime(gain*level,now+0.002);
      envelope.gain.exponentialRampToValueAtTime(0.0001,now+decay);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillator.start(now);
      oscillator.stop(now+decay+0.004);
    }
    if (!this.contactNoise) {
      this.contactNoise = context.createBuffer(1, Math.ceil(context.sampleRate*0.13), context.sampleRate);
      const noise = this.contactNoise.getChannelData(0);
      for (let i=0;i<noise.length;i++) noise[i]=(Math.random()*2-1)*Math.exp(-i/(context.sampleRate*0.011));
    }
    const noise = context.createBufferSource();
    noise.buffer = this.contactNoise;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = (padded ? 580 : 1050 + hardness*3800) * variance;
    const envelope = context.createGain();
    envelope.gain.value = gain*(0.45+hardness*0.8);
    noise.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    noise.onended = () => {
      output.disconnect();
      panner?.disconnect();
    };
    noise.start(now);
  }
}
