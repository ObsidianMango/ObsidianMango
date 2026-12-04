export const TRAY = Object.freeze({ x: 3.04, y: 3.90, corner: 1.04 });
export const STEP = 1 / 120;

export const MATERIALS = [
  {
    id: "jelly", label: "Jelly", feel: "Soft and wobbly", radius: 0.84,
    color: [1.0, 0.39, 0.28], accent: "#ff9d80", glow: "255, 109, 76",
    bounce: 0.61, drag: 1.34, softness: 0.88, stiffness: 162, damping: 13, pitch: 176,
  },
  {
    id: "rubber", label: "Rubber", feel: "Light and springy", radius: 0.75,
    color: [0.77, 0.94, 0.28], accent: "#d6f581", glow: "178, 228, 66",
    bounce: 0.91, drag: 0.68, softness: 0.54, stiffness: 252, damping: 16, pitch: 252,
  },
  {
    id: "putty", label: "Putty", feel: "Slow and squishy", radius: 0.89,
    color: [0.71, 0.54, 0.99], accent: "#cfb2ff", glow: "168, 120, 255",
    bounce: 0.24, drag: 3.8, softness: 1, stiffness: 95, damping: 14, pitch: 123,
  },
  {
    id: "marble", label: "Marble", feel: "Firm and fast", radius: 0.71,
    color: [0.31, 0.83, 1.0], accent: "#8ce2ff", glow: "67, 194, 255",
    bounce: 0.76, drag: 0.49, softness: 0.10, stiffness: 345, damping: 24, pitch: 590,
  },
];

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const approach = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);

export class Ball {
  constructor(material, onImpact) {
    this.material = material;
    this.onImpact = onImpact;
    this.x = 0.04;
    this.y = 0.30;
    this.vx = 0;
    this.vy = 0;
    this.hop = 0;
    this.verticalSpeed = 0;
    this.flatten = 0;
    this.squish = 0;
    this.squishSpeed = 0;
    this.axisX = 1;
    this.axisY = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.grab = null;
    this.spin = [0, 0, 0, 1];
    this.flattenSpeed = 0;
    this.rollingX = 0;
    this.rollingY = 0;
    this.pressX = 0;
    this.pressY = 0;
  }

  swap(material, animate) {
    this.material = material;
    this.spin = [0, 0, 0, 1];
    this.squish = 0;
    this.squishSpeed = 0;
    this.flatten = 0;
    this.flattenSpeed = 0;
    this.vx *= 0.63;
    this.vy *= 0.63;
    this.hop = 0;
    this.verticalSpeed = animate ? 2.3 : 0;
    this.contain(false);
  }

  nudge(x, y) {
    this.vx += x;
    this.vy += y;
    this.limitSpeed();
  }

  shake(strength) {
    this.verticalSpeed = Math.max(this.verticalSpeed, clamp(1.5 + strength * 0.145, 2.2, 5.25));
  }

  // A squeeze along one axis displaces volume into the other two.
  get compressionZ() {
    const restingLoad = this.material.softness * 0.045 * Math.exp(-this.hop * 16);
    return clamp(this.flatten + restingLoad, -0.12, 0.59);
  }

  get scaleX() {
    return (1 - this.squish) / Math.sqrt(1 - this.compressionZ);
  }

  get scaleY() {
    return 1 / Math.sqrt((1 - this.compressionZ) * (1 - this.squish));
  }

  get scaleZ() {
    return (1 - this.compressionZ) / Math.sqrt(1 - this.squish);
  }

  get height() {
    return this.hop + this.material.radius * this.scaleZ;
  }

  get active() {
    return Boolean(this.grab || this.hop > 0 || this.verticalSpeed > 0
      || Math.hypot(this.vx, this.vy) > 0.012
      || Math.hypot(this.tiltX, this.tiltY) > 0.025
      || Math.abs(this.squish) > 0.0004 || Math.abs(this.squishSpeed) > 0.009
      || Math.abs(this.flatten) > 0.0005 || Math.abs(this.flattenSpeed) > 0.007
      || Math.hypot(this.rollingX, this.rollingY) > 0.015);
  }

  step(dt, input) {
    const material = this.material;
    this.tiltX = approach(this.tiltX, input.tiltX, 12, dt);
    this.tiltY = approach(this.tiltY, input.tiltY, 12, dt);
    const tiltMagnitude = Math.hypot(this.tiltX, this.tiltY);
    const gravity = tiltMagnitude > 0.025 ? 34 * (1 - 0.025 / tiltMagnitude) : 0;
    const startX = this.x;
    const startY = this.y;
    let pressTarget = 0;

    if (this.grab) {
      const dx = this.grab.x - this.x;
      const dy = this.grab.y - this.y;
      this.vx += (dx * 121 - this.vx * 17) * dt;
      this.vy += (dy * 121 - this.vy * 17) * dt;
      const closing = Math.hypot(dx, dy);
      pressTarget = (0.075 + material.softness * 0.39) * clamp(1 - (closing - 0.12) / 0.75, 0, 1);
    } else {
      const drag = Math.exp(-material.drag * dt * (this.hop > 0.02 ? 0.23 : 1));
      this.vx = (this.vx + (this.tiltX * gravity + input.shakeX) * dt) * drag;
      this.vy = (this.vy + (this.tiltY * gravity + input.shakeY) * dt) * drag;
      if (gravity === 0 && !input.shakeX && !input.shakeY && Math.hypot(this.vx, this.vy) < 0.012) {
        this.vx = 0;
        this.vy = 0;
      }
    }

    const stiffness = material.stiffness * (this.grab ? 1.65 : 1);
    this.flattenSpeed += ((pressTarget - this.flatten) * stiffness - material.damping * this.flattenSpeed) * dt;
    this.flatten = clamp(this.flatten + this.flattenSpeed * dt, -0.13, 0.55);
    if (!this.grab && Math.abs(this.flatten) < 0.0005 && Math.abs(this.flattenSpeed) < 0.007) {
      this.flatten = 0;
      this.flattenSpeed = 0;
    }
    this.squishSpeed += (-this.squish * material.stiffness - this.squishSpeed * material.damping) * dt;
    this.squish = clamp(this.squish + this.squishSpeed * dt, -0.14, 0.49);
    if (Math.abs(this.squish) < 0.0004 && Math.abs(this.squishSpeed) < 0.009) {
      this.squish = 0;
      this.squishSpeed = 0;
    }

    this.limitSpeed();
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.updateHeight(dt);
    this.contain(true);
    // Friction transfers translation to spin on the liner. In flight the spin coasts.
    if (this.hop < 0.008) {
      const coupling = this.grab ? 8 : 16 + material.drag;
      this.rollingX = approach(this.rollingX, (this.x - startX) / dt, coupling, dt);
      this.rollingY = approach(this.rollingY, (this.y - startY) / dt, coupling, dt);
    }
    this.roll(this.rollingX * dt, this.rollingY * dt);
  }

  limitSpeed() {
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 27) {
      this.vx *= 27 / speed;
      this.vy *= 27 / speed;
    }
  }

  contain(react) {
    const radius = this.material.radius;
    const axial = this.scaleX * radius;
    const lateral = this.scaleY * radius;
    const extentX = Math.hypot(axial * this.axisX, lateral * this.axisY);
    const extentY = Math.hypot(axial * this.axisY, lateral * this.axisX);
    const cornerX = Math.max(0.025, TRAY.corner - extentX);
    const cornerY = Math.max(0.025, TRAY.corner - extentY);
    const coreX = TRAY.x - extentX - cornerX;
    const coreY = TRAY.y - extentY - cornerY;
    const qx = Math.max(0, (Math.abs(this.x) - coreX) / cornerX);
    const qy = Math.max(0, (Math.abs(this.y) - coreY) / cornerY);
    const distance = Math.hypot(qx, qy);
    if (distance <= 1) return;

    const gradient = Math.hypot(qx / cornerX, qy / cornerY);
    const nx = Math.sign(this.x) * qx / (cornerX * gradient);
    const ny = Math.sign(this.y) * qy / (cornerY * gradient);
    if (qx > 0) this.x = Math.sign(this.x) * (coreX + cornerX * qx / distance);
    if (qy > 0) this.y = Math.sign(this.y) * (coreY + cornerY * qy / distance);
    const speed = this.vx * nx + this.vy * ny;
    if (speed <= 0) return;

    const bounce = react && speed > 0.65 && !this.grab ? this.material.bounce : 0;
    this.vx -= (1 + bounce) * speed * nx;
    this.vy -= (1 + bounce) * speed * ny;
    if (react && speed > 1.25) {
      const previousSupport = Math.hypot(
        axial * (nx*this.axisX + ny*this.axisY),
        lateral * (-nx*this.axisY + ny*this.axisX)
      );
      this.axisX = nx;
      this.axisY = ny;
      this.squish = Math.max(this.squish, clamp(0.06 + speed * 0.021, 0, 0.47) * this.material.softness);
      this.squishSpeed = this.squish * 2.8;
      const shift = Math.max(0, previousSupport - radius*this.scaleX);
      this.x += nx*shift;
      this.y += ny*shift;
      this.contain(false);
      this.onImpact(this.material, speed, nx, "wood");
    }
  }

  updateHeight(dt) {
    if (this.hop === 0 && this.verticalSpeed === 0) return;
    this.verticalSpeed -= 16 * dt;
    this.hop += this.verticalSpeed * dt;
    if (this.hop > 1.03) {
      this.hop = 1.03;
      this.verticalSpeed = 0;
    }
    if (this.hop >= 0) return;

    const speed = -this.verticalSpeed;
    this.hop = 0;
    this.verticalSpeed = speed > 2.35 ? speed * this.material.bounce * 0.59 : 0;
    if (speed > 1.5) {
      this.flattenSpeed += this.material.softness * Math.min(3.9, speed * 0.62);
      this.onImpact(this.material, speed * 0.86, this.x / TRAY.x, "suede");
    }
  }

  roll(dx, dy) {
    const distance = Math.hypot(dx, dy);
    if (distance < 0.00002) return;
    const angle = distance / (2 * this.material.radius);
    const ratio = Math.sin(angle) / distance;
    const ax = -dy * ratio;
    const ay = dx * ratio;
    const aw = Math.cos(angle);
    const [bx, by, bz, bw] = this.spin;
    const x = aw * bx + ax * bw + ay * bz;
    const y = aw * by + ay * bw - ax * bz;
    const z = aw * bz + ax * by - ay * bx;
    const w = aw * bw - ax * bx - ay * by;
    const length = Math.hypot(x, y, z, w);
    this.spin[0] = x / length;
    this.spin[1] = y / length;
    this.spin[2] = z / length;
    this.spin[3] = w / length;
  }
}
