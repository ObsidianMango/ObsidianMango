import { MATERIALS, TRAY, clamp } from "../physics.js";

export const BALLS = MATERIALS.map(material => ({
  ...material,
  radius: material.radius * 0.213,
  drag: material.drag * 0.6,
}));

export const SHOTS = 10;
export const VALUES = [100, 250, 1000, 250, 100];
export const LANE = 2.30;
export const START = -2.93;
const LANE_TOP = 2.08;
const GUIDE_LENGTH = 1.02;
const BOARD_RIGHT = 1.91;
const LEFT = -2.78;
const WIDTH = (BOARD_RIGHT - LEFT) / VALUES.length;
const MOUTH = -2.14;
const DRAIN = -3.10;
const PEG_HEIGHT = 0.15;
const BRASS = "#e6bb6d";

// Each row is viewed from the launcher end. Gold studs count once per ball.
export const LEVELS = [
  {name: "Walnut Arcade", goal: "Score 800 points", target: 800, balls: 6, color: "#f3cf84",
    rows: ["o.o.o.o.o", ".o.o.o.o.", "o.G...G.o", ".o.o.o.o.", "o.o.G.o.o", ".o.o.o.o."]},
  {name: "Gold Rush", goal: "Hit 4 gold bumpers", target: 4, balls: 8, color: "#f2ae60",
    rows: [".G.....G.", "..o...o..", "o..G.G..o", ".o.....o.", "..G.o.G..", "o..o.o..o"]},
  {name: "Switchback", goal: "Land in 3 different pockets", target: 3, balls: 9, color: "#8edac5",
    rows: ["o.o.G....", ".o.o...o.", "....G.o.o", ".o...o.o.", "o.o.G....", ".o.o...o."]},
  {name: "Crown Jewels", goal: "Collect the left, center and right pockets", target: 3, balls: 12, color: "#d9aff8",
    rows: ["....G....", "..o...o..", "G...o...G", ".o.G.G.o.", "..o...o..", "o...G...o"]},
];

function makePegs(rows) {
  return rows.flatMap((row, index) => [...row].flatMap((symbol, column) => {
    if (symbol === ".") return [];
    const gold = symbol === "G";
    return [{x: -2.40 + column * 0.465, y: 1.99 - index * 0.71,
      radius: gold ? 0.16 : 0.085, gold, flash: 0, lit: false}];
  }));
}

function slotLeft(index) {
  return LEFT + WIDTH * index;
}

export class Pachinko {
  constructor(ball, onPeg, onScore) {
    this.ball = ball;
    this.onPeg = onPeg;
    this.onScore = onScore;
    this.setLevel(0);
  }

  setLevel(index) {
    this.level = LEVELS[index];
    this.pegs = makePegs(this.level.rows);
    this.collected = new Set();
    this.boardPixels = null;
    this.load();
  }

  load() {
    this.phase = "ready";
    this.time = 0;
    this.stalled = 0;
    this.progressY = Infinity;
    this.bonus = 0;
    this.slot = -1;
    this.plunger = 0;
    this.ballOpacity = 1;
    this.hideBall = false;
    this.ball.x = LANE;
    this.ball.y = START;
    this.ball.vx = this.ball.vy = this.ball.rollingX = this.ball.rollingY = 0;
    for (const peg of this.pegs) {
      peg.flash = 0;
      peg.lit = false;
    }
  }

  launch(power) {
    this.power = clamp(power, 0, 1);
    this.phase = "rail";
    this.distance = 0;
  }

  step(dt, motion) {
    this.time += dt;
    for (const peg of this.pegs) peg.flash = Math.max(0, peg.flash - dt * 3.2);
    const ball = this.ball;
    if (this.phase === "rail") {
      const oldX = ball.x;
      const oldY = ball.y;
      const ramp = LANE_TOP - START;
      const speed = 8 + this.power * 9;
      this.distance = Math.min(ramp + GUIDE_LENGTH, this.distance + speed * dt);
      const bend = clamp((this.distance - ramp) / GUIDE_LENGTH, 0, 1);
      ball.x = LANE - 0.59 * bend * bend;
      ball.y = START + Math.min(this.distance, ramp) + 0.79 * Math.sin(bend * Math.PI * 0.5);
      ball.roll(ball.x - oldX, ball.y - oldY);
      if (this.distance >= ramp + GUIDE_LENGTH) {
        ball.vx = -2.45 - 5.0 * this.power;
        ball.vy = 0.1 + 1.15 * this.power;
        this.phase = "field";
      }
    } else if (this.phase === "field" || this.phase === "slot") {
      const side = clamp(motion.tiltX * 7 + motion.shakeX * 0.11, -5.8, 5.8);
      const gravity = -15 + clamp(motion.tiltY * 4, -3, 3);
      ball.step(dt, {tiltX: 0, tiltY: 0, shakeX: this.phase === "field" ? side : 0, shakeY: gravity});
      if (this.phase === "field") this.collide(dt);
      if (this.phase === "slot") this.drain();
    } else if (this.phase === "scored") {
      this.ballOpacity = clamp(1 - this.time * 3, 0, 1);
      this.hideBall = this.ballOpacity === 0;
    }
  }

  collide(dt) {
    const ball = this.ball;
    const radius = ball.material.radius;
    if (ball.y < LANE_TOP && ball.x > BOARD_RIGHT - radius) {
      ball.x = BOARD_RIGHT - radius;
      ball.vx = -Math.abs(ball.vx) * 0.64;
    }
    for (const peg of this.pegs) this.hitPeg(peg);
    for (let index = 1; index < VALUES.length; index++) {
      this.hitPeg({x: slotLeft(index), y: MOUTH, radius: 0.045, divider: true});
    }

    // A centered ball can balance on a peg. A small sideways roll frees it.
    if (ball.y < this.progressY - 0.035) {
      this.stalled = 0;
      this.progressY = ball.y;
    } else if (Math.hypot(ball.vx, ball.vy) < 0.70) {
      this.stalled += dt;
      if (this.stalled > 0.20) {
        ball.nudge(ball.x < -0.45 ? 2.4 : -2.4, 3.35);
        this.stalled = 0;
      }
    }

    if (ball.y < MOUTH - 0.14) {
      this.slot = clamp(Math.floor((ball.x - LEFT) / WIDTH), 0, VALUES.length - 1);
      this.phase = "slot";
    }
  }

  hitPeg(peg) {
    const ball = this.ball;
    const dx = ball.x - peg.x;
    const dy = ball.y - peg.y;
    const distance = Math.hypot(dx, dy);
    const reach = ball.material.radius + peg.radius;
    if (distance >= reach) return;
    const nx = distance > 0.00001 ? dx / distance : 0.16;
    const ny = distance > 0.00001 ? dy / distance : 0.987117;
    ball.x = peg.x + nx * reach;
    ball.y = peg.y + ny * reach;
    const approach = -(ball.vx * nx + ball.vy * ny);
    if (approach <= 0) return;
    const bounce = approach > 0.75 ? ball.material.bounce * 0.82 + (peg.gold ? 0.15 : 0) : 0;
    ball.vx += nx * approach * (1 + bounce);
    ball.vy += ny * approach * (1 + bounce);
    if (approach < 0.65) return;
    ball.axisX = nx;
    ball.axisY = ny;
    ball.squish = Math.max(ball.squish, clamp(0.052 + approach * 0.025, 0, 0.32) * ball.material.softness);
    ball.squishSpeed = ball.squish * 2.8;
    if (!peg.divider) peg.flash = 1;
    if (peg.gold && !peg.lit) {
      peg.lit = true;
      this.bonus += 150;
    }
    this.onPeg(approach, peg.x, Boolean(peg.gold));
  }

  drain() {
    const ball = this.ball;
    const margin = ball.material.radius + 0.045;
    const left = slotLeft(this.slot) + margin;
    const right = slotLeft(this.slot + 1) - margin;
    const limit = clamp(ball.x, left, right);
    if (ball.x !== limit) {
      ball.x = limit;
      ball.vx *= -0.5;
    }
    if (ball.y > DRAIN) return;
    this.phase = "scored";
    this.time = 0;
    this.onScore(this.slot, VALUES[this.slot], this.bonus);
  }

  drawBase(ctx, pixels, cos, sin) {
    const size = Math.ceil(pixels * 8);
    if (this.boardPixels !== pixels) {
      this.boardPixels = pixels;
      this.background ??= document.createElement("canvas");
      this.background.width = size;
      this.background.height = size;
      const ink = this.background.getContext("2d");
      ink.translate(size / 2, size / 2);
      ink.scale(pixels, pixels);
      this.paintHardware(ink, cos, sin);
    }
    ctx.drawImage(this.background, -size / 2, -size / 2);
    ctx.save();
    ctx.scale(pixels, pixels);
    for (const peg of this.pegs) {
      if (!peg.flash && !peg.lit) continue;
      const y = -peg.y * cos - PEG_HEIGHT * sin;
      const color = peg.gold ? "255,192,88" : "146,247,214";
      const strength = Math.max(peg.lit ? 0.40 : 0, peg.flash * 0.72);
      const glow = ctx.createRadialGradient(peg.x, y, peg.radius * 0.33, peg.x, y, peg.radius * 3.4);
      glow.addColorStop(0, `rgba(${color},${strength})`);
      glow.addColorStop(1, `rgba(${color},0)`);
      disk(ctx, peg.x, y, peg.radius * 3.4, glow);
    }
    if (this.phase === "scored") {
      const x = slotLeft(this.slot);
      const glow = ctx.createLinearGradient(x, -MOUTH * cos, x, 3.44);
      glow.addColorStop(0, "#e9ad3d15");
      glow.addColorStop(1, this.slot === 2 ? "#ffcc79b9" : "#77edbc87");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.roundRect(x + 0.07, 2.18, WIDTH - 0.14, 1.25, 0.13);
      ctx.fill();
    }
    const compression = this.phase === "ready" ? this.plunger : 0;
    const stemY = 3.08 + compression * 0.23;
    const metal = ctx.createLinearGradient(LANE - 0.18, 0, LANE + 0.18, 0);
    metal.addColorStop(0, "#40352b");
    metal.addColorStop(0.28, "#ad8951");
    metal.addColorStop(0.53, "#f5ce88");
    metal.addColorStop(0.83, "#926839");
    metal.addColorStop(1, "#36291e");
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.roundRect(LANE - 0.16, stemY, 0.32, 0.39, 0.075);
    ctx.fill();
    ctx.restore();
  }

  paintHardware(ctx, cos, sin) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-TRAY.x + 0.04, -TRAY.y * cos + 0.04, 2 * TRAY.x - 0.08,
      2 * TRAY.y * cos - 0.08, TRAY.corner * cos - 0.03);
    ctx.clip();
    const floor = y => -y * cos;
    const rail = (offset, inner) => {
      ctx.beginPath();
      ctx.moveTo(LANE + offset, floor(-3.47));
      ctx.lineTo(LANE + offset, floor(inner ? LANE_TOP - 0.26 : LANE_TOP));
      if (!inner) {
        ctx.quadraticCurveTo(2.77, floor(2.98), 1.45, floor(3.47));
        ctx.quadraticCurveTo(0.43, floor(3.70), -0.79, floor(3.51));
      }
    };
    ctx.lineCap = "round";
    rail(0.38, false);
    brassEdge(ctx, 0.105);
    rail(-0.38, true);
    brassEdge(ctx, 0.125);

    for (let index = 0; index < VALUES.length; index++) {
      const x = slotLeft(index);
      const center = x + WIDTH / 2;
      const pocket = ctx.createLinearGradient(x, 2.13, x, 3.49);
      pocket.addColorStop(0, "#0d211c26");
      pocket.addColorStop(1, index === 2 ? "#151009f2" : "#0d1515ed");
      ctx.fillStyle = pocket;
      ctx.beginPath();
      ctx.roundRect(x + 0.032, 2.13, WIDTH - 0.064, 1.37, 0.13);
      ctx.fill();
      ctx.strokeStyle = index === 2 ? "#cc9b53b5" : "#adb7a044";
      ctx.lineWidth = 0.018;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 0.235px system-ui";
      ctx.fillStyle = index === 2 ? "#ffe4a3" : "#dbe0ce";
      if (this.level === LEVELS[2] || (this.level === LEVELS[3] && index % 2 === 0)) {
        const collected = this.collected.has(index);
        disk(ctx, center, 2.67, 0.1, collected ? "#80e2ac" : this.level.color);
        if (!collected) disk(ctx, center, 2.67, 0.069, "#283731");
      }
      ctx.fillText(VALUES[index].toLocaleString("en-US"), center, 3.15);
      if (index > 0) {
        ctx.beginPath();
        ctx.moveTo(x, floor(MOUTH) - 0.02);
        ctx.lineTo(x, 3.37);
        brassEdge(ctx, 0.088);
      }
    }

    for (const peg of this.pegs) {
      disk(ctx, peg.x + 0.047, floor(peg.y) + 0.035, peg.radius * 1.4, "#10140f84");
      const y = floor(peg.y) - PEG_HEIGHT * sin;
      const metal = ctx.createLinearGradient(peg.x - peg.radius, y - peg.radius,
        peg.x + peg.radius, y + peg.radius);
      metal.addColorStop(0, peg.gold ? "#fff1b3" : "#f5f6dd");
      metal.addColorStop(0.28, peg.gold ? BRASS : "#bab7a1");
      metal.addColorStop(0.66, peg.gold ? "#a26c37" : "#7c7b70");
      metal.addColorStop(1, "#342d23");
      disk(ctx, peg.x, y, peg.radius, metal);
      disk(ctx, peg.x - peg.radius * 0.13, y - peg.radius * 0.13, peg.radius * 0.44,
        peg.gold ? "#f4d082" : "#dedccb");
      if (peg.gold) {
        ctx.strokeStyle = "#624b32";
        ctx.lineWidth = 0.015;
        ctx.beginPath();
        ctx.arc(peg.x, y, peg.radius * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function disk(ctx, x, y, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function brassEdge(ctx, width) {
  ctx.lineWidth = width + 0.05;
  ctx.strokeStyle = "#312922bd";
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = "#936b43";
  ctx.stroke();
  ctx.lineWidth = width * 0.35;
  ctx.strokeStyle = "#e9ca91";
  ctx.stroke();
}
