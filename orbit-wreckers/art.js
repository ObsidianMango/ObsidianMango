import { BLAST_RADIUS, HEIGHT, HOME, PUCK_RADIUS, RAIL, WIDTH, clamp, traceShot } from "./physics.js";

export const COLORS = {
  scrap: "#82eae2",
  shield: "#c1b1ff",
  reactor: "#ffad73",
  bumper: "#adbed7"
};

function rounded(context, x, y, width, height, radius) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function circle(context, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
}

function polygon(context, sides, radius, offset = 0) {
  context.beginPath();
  for (let i = 0; i < sides; i++) {
    const angle = i * Math.PI * 2 / sides + offset;
    context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  context.closePath();
}

function light(context, x, y, radius, color) {
  const halo = context.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, color);
  halo.addColorStop(1, "transparent");
  context.fillStyle = halo;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawPlanet(context, hue) {
  const size = 184;
  const planet = document.createElement("canvas");
  planet.width = size;
  planet.height = size;
  const surface = planet.getContext("2d");
  const tile = surface.createImageData(size, size);
  const angle = hue * Math.PI / 180;
  const palette = [119 + 51 * Math.cos(angle), 137 + 42 * Math.cos(angle - 2.1), 157 + 32 * Math.cos(angle + 2.1)];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column - size / 2) / (size / 2);
      const y = (row - size / 2) / (size / 2);
      const radius = x * x + y * y;
      if (radius >= 1) continue;
      const z = Math.sqrt(1 - radius);
      const latitude = y + .021 * Math.sin(x * 10 + z * 5) + .043 * Math.sin(x * 3 - z * 5);
      const strata = .75 + .15 * Math.sin(latitude * 30) + .075 * Math.sin(latitude * 75) + .045 * Math.cos(latitude * 160 + x * 4);
      const sunshine = Math.max(0, -.45 * x - .54 * y + .6 * z);
      const bright = strata * (.1 + .96 * sunshine) + .12 * (1 - z) ** 3;
      const offset = (row * size + column) * 4;
      tile.data[offset] = palette[0] * bright + 6;
      tile.data[offset + 1] = palette[1] * bright + 10;
      tile.data[offset + 2] = palette[2] * bright + 23;
      tile.data[offset + 3] = 221 * clamp((1 - radius) * size / 3, 0, 1);
    }
  }
  surface.putImageData(tile, 0, 0);

  context.save();
  context.translate(300, 115);
  context.rotate(-.29);
  const rings = (start, end) => {
    for (let i = 0; i < 28; i++) {
      const alpha = .045 + (Math.sin(i * 1.4) + 1) * .025;
      context.strokeStyle = "hsla(" + (hue + 12) + ", 38%, 73%, " + alpha + ")";
      context.lineWidth = i % 5 === 0 ? 1.4 : .65;
      context.beginPath();
      context.ellipse(0, 0, 96 + i * 1.46, 32 + i * .64, 0, start, end);
      context.stroke();
    }
  };
  rings(Math.PI, Math.PI * 2);
  light(context, 0, 0, 92, "hsla(" + hue + ", 61%, 58%, .19)");
  context.drawImage(planet, -81, -81, 162, 162);
  rings(0, Math.PI);
  context.restore();
}

function makeBackdrop(hue) {
  const bitmap = document.createElement("canvas");
  bitmap.width = WIDTH * 2;
  bitmap.height = HEIGHT * 2;
  const context = bitmap.getContext("2d");
  context.scale(2, 2);
  const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#08111e");
  sky.addColorStop(.55, "#101827");
  sky.addColorStop(1, "#080d18");
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  light(context, 264, 104, 229, "hsla(" + hue + ", 64%, 40%, .36)");
  light(context, 98, 281, 170, "hsla(" + (hue + 53) + ", 59%, 42%, .18)");
  let seed = hue * 293 + 31;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 248; i++) {
    const x = 16 + random() * 368;
    const y = 18 + random() * 468;
    const size = random() ** 5 * 1.45 + .22;
    context.fillStyle = "rgba(185,216,250," + (.14 + random() * .34) + ")";
    circle(context, x, y, size);
    context.fill();
    if (size > 1.55) {
      context.fillRect(x - 3.8, y - .28, 7.6, .56);
      context.fillRect(x - .28, y - 3.8, .56, 7.6);
    }
  }
  drawPlanet(context, hue);

  context.lineWidth = .6;
  context.strokeStyle = "#b2d8ff1d";
  for (let x = 40; x < WIDTH; x += 20) {
    context.beginPath();
    context.moveTo(x, 26);
    context.lineTo(x, 478);
    context.stroke();
  }
  for (let y = 42; y < RAIL.bottom; y += 20) {
    context.beginPath();
    context.moveTo(24, y);
    context.lineTo(376, y);
    context.stroke();
  }
  context.setLineDash([3, 4]);
  for (const radius of [52, 98, 161]) {
    circle(context, HOME.x, HOME.y, radius);
    context.stroke();
  }
  context.setLineDash([]);

  context.lineWidth = 6;
  rounded(context, RAIL.left, RAIL.top, RAIL.right - RAIL.left, RAIL.bottom - RAIL.top, 11);
  context.strokeStyle = "#060a14";
  context.stroke();
  context.lineWidth = 1;
  context.strokeStyle = "#6d819b";
  context.stroke();
  rounded(context, RAIL.left - 5, RAIL.top - 5, RAIL.right - RAIL.left + 10, RAIL.bottom - RAIL.top + 10, 14);
  context.strokeStyle = "#8299b22e";
  context.stroke();

  for (let y = 44; y <= 462; y += 11) {
    const length = y % 33 === 11 ? 7 : 4;
    context.fillStyle = length === 7 ? "#abd2e69c" : "#697a9470";
    context.fillRect(18 - length, y, length, .8);
    context.fillRect(382, y, length, .8);
  }
  for (const x of [29, 371]) {
    for (const y of [11, 493]) {
      circle(context, x, y, 2.1);
      context.fillStyle = "#7285a3";
      context.fill();
      context.fillStyle = "#071222";
      context.fillRect(x - 1.05, y - .4, 2.1, .8);
    }
  }
  return bitmap;
}

function drawScrap(context, time, id) {
  context.rotate(.16 * Math.sin(time * 1.47 + id) + Math.PI / 4);
  rounded(context, -12, -12, 24, 24, 4);
  context.fillStyle = "#112f3e";
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = "#86eae1";
  context.stroke();
  rounded(context, -8, -8, 16, 16, 2.5);
  context.fillStyle = "#3b8a91";
  context.fill();
  context.fillStyle = "#aefff0";
  context.fillRect(-7, -8, 14, 2);
  context.fillStyle = "#142f42";
  context.fillRect(-6, -1, 12, 4);
  context.fillStyle = "#aafee7";
  context.fillRect(-2, -.5, 4, 2);
  context.fillStyle = "#67bebc";
  context.fillRect(-5, 6, 10, 2);
}

function drawShield(context, piece) {
  polygon(context, 8, 19, Math.PI / 8);
  context.fillStyle = "#261e48";
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = "#b6a3ef";
  context.stroke();
  polygon(context, 8, 13.5, Math.PI / 8);
  context.fillStyle = piece.hp === 2 ? "#584784" : "#352b51";
  context.fill();
  context.strokeStyle = "#9381ce";
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = "#e7ddff";
  if (piece.hp === 2) {
    context.fillRect(-5, -5, 4, 10);
    context.fillRect(1, -5, 4, 10);
  } else {
    context.beginPath();
    context.moveTo(-7, -10);
    context.lineTo(-2, -2);
    context.lineTo(2, -3);
    context.lineTo(1, 4);
    context.lineTo(6, 10);
    context.strokeStyle = "#e7ddff";
    context.stroke();
  }
}

function drawReactor(context, time, id, armed) {
  const pulse = .5 + .5 * Math.sin(time * 4.2 + id);
  light(context, 0, 0, armed ? 45 : 31, armed ? "#fff19dbb" : "#fe8b4355");
  circle(context, 0, 0, 21);
  context.fillStyle = "#4b2129";
  context.fill();
  context.lineWidth = 1.4;
  context.strokeStyle = armed ? "#fff4ba" : "#ef9d63";
  context.stroke();
  context.save();
  context.rotate(time * .42 + id);
  for (let i = 0; i < 6; i++) {
    context.rotate(Math.PI / 3);
    context.fillStyle = "#da7648";
    context.fillRect(-2, -18, 4, 4);
  }
  context.restore();
  const core = context.createRadialGradient(-2, -2, 1, 0, 0, 13);
  core.addColorStop(0, "#fff1be");
  core.addColorStop(.4, armed ? "#fff3b2" : "#ffd08a");
  core.addColorStop(1, "hsl(14, 83%, " + (38 + pulse * 10) + "%)");
  circle(context, 0, 0, 11 + pulse * 1.5);
  context.fillStyle = core;
  context.fill();
  circle(context, 0, 0, 5);
  context.strokeStyle = "#fff0c6ba";
  context.stroke();
}

function drawBumper(context, time, id) {
  circle(context, 0, 0, 21);
  context.fillStyle = "#26364d";
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = "#aebfd6";
  context.stroke();
  circle(context, 0, 0, 15.5);
  context.fillStyle = "#131c2c";
  context.fill();
  context.strokeStyle = "#51647e";
  context.stroke();
  context.save();
  context.rotate(time * -.6 + id);
  for (let i = 0; i < 4; i++) {
    context.rotate(Math.PI / 2);
    context.fillStyle = "#9dafc9";
    context.fillRect(-1.5, -12.5, 3, 5);
  }
  context.restore();
  circle(context, 0, 0, 4.8);
  context.fillStyle = "#ccd9ef";
  context.fill();
  circle(context, -1, -1, 2);
  context.fillStyle = "#f8f8ff";
  context.fill();
}

function drawPuck(context, x, y, rotation) {
  light(context, x, y, 23, "#ffc2736b");
  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  const metal = context.createLinearGradient(-6, -9, 7, 10);
  metal.addColorStop(0, "#ffefcb");
  metal.addColorStop(.5, "#ffb870");
  metal.addColorStop(1, "#ae603f");
  circle(context, 0, 0, PUCK_RADIUS);
  context.fillStyle = metal;
  context.fill();
  context.lineWidth = 1.25;
  context.strokeStyle = "#fff0c4";
  context.stroke();
  circle(context, 0, 0, 5.2);
  context.strokeStyle = "#7b4d46";
  context.stroke();
  context.fillStyle = "#fff0ca";
  context.fillRect(-4.5, -.8, 9, 1.6);
  context.restore();
}

function drawLauncher(context, time, state, aim) {
  const ready = state.phase === "ready";
  const pulse = .7 + .3 * Math.sin(time * 4);
  circle(context, HOME.x, HOME.y, 18);
  context.lineWidth = 1;
  context.strokeStyle = ready ? "#d4b890af" : "#6b7a9666";
  context.stroke();

  context.setLineDash([6, 3]);
  circle(context, HOME.x, HOME.y, 25);
  context.strokeStyle = ready ? "#a4c1d36b" : "#5362815c";
  context.stroke();
  context.setLineDash([]);
  if (!ready) return;

  const dots = traceShot(state, aim.angle, aim.power, aim.active ? 34 : 12);
  dots.forEach((dot, index) => {
    const alpha = (aim.active ? .78 : .3) * (1 - index / (dots.length + 5));
    context.globalAlpha = dot.hit && aim.active ? .87 : alpha;
    circle(context, dot.x, dot.y, dot.hit ? 3.2 : 1.6);
    context.fillStyle = dot.hit ? "#ffdaa3" : "#b4f7e5";
    context.fill();
  });
  context.globalAlpha = 1;
  const shift = aim.pulling ? 17 * aim.power : 0;
  const x = HOME.x - Math.sin(aim.angle) * shift;
  const y = HOME.y + Math.cos(aim.angle) * shift;
  if (aim.pulling) {
    context.beginPath();
    context.moveTo(HOME.x - 17, HOME.y + 3);
    context.lineTo(x, y);
    context.lineTo(HOME.x + 17, HOME.y + 3);
    context.strokeStyle = "#ffce8ca9";
    context.stroke();
  } else {
    context.globalAlpha = pulse;
  }
  drawPuck(context, x, y, aim.angle);
  context.globalAlpha = 1;
}

export function createRenderer(canvas, reducedMotion) {
  const context = canvas.getContext("2d", { alpha: false });
  let backdrop;
  let particles = [];
  let waves = [];
  let labels = [];
  let trail = [];
  let shake = 0;
  let impactTime = 0;
  let lastPuck = null;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2.2);
    canvas.width = Math.max(1, Math.round(bounds.width * scale));
    canvas.height = Math.max(1, Math.round(bounds.height * scale));
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  function reset(hue) {
    backdrop = makeBackdrop(hue);
    particles = [];
    waves = [];
    labels = [];
    trail = [];
    shake = 0;
    lastPuck = null;
  }

  function burst(x, y, color, count, force, debris = false) {
    if (reducedMotion) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = force * (.2 + Math.random() * .8);
      particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: .7 + Math.random() * (debris ? 3.1 : 1.6), color, age: 0,
        lifespan: .16 + Math.random() * .61, debris
      });
    }
    if (particles.length > 460) particles.splice(0, particles.length - 460);
  }

  function effect(event) {
    const piece = event.piece;
    const color = COLORS[piece?.type] || "#ffc887";
    const x = piece?.x ?? event.x;
    const y = piece?.y ?? event.y;
    switch (event.type) {
      case "launch":
        burst(x, y, color, 16, 80);
        shake = 1.7;
        break;
      case "recall":
        burst(x, y, color, 10, 77);
        break;
      case "rail":
        burst(x, y, "#b5d6ef", 8, 100);
        break;
      case "chip":
        burst(x, y, color, 19, 142, true);
        break;
      case "bumper":
        burst(x, y, color, 15, 160);
        waves.push({ x, y, color, reach: 37, age: 0, lifespan: .25 });
        break;
      case "break":
        burst(x, y, color, 26, 166, true);
        labels.push({ x, y, text: "+" + event.points, color, age: 0 });
        break;
      case "blast":
        burst(x, y, color, 44, 246, true);
        waves.push({ x, y, color: "#ffbe79", reach: BLAST_RADIUS, age: 0, lifespan: .43 });
        shake = 4.2;
        break;
    }
  }

  function draw(state, aim, time, elapsed) {
    context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    context.drawImage(backdrop, 0, 0, WIDTH, HEIGHT);
    context.save();
    if (!reducedMotion && shake > .03) {
      impactTime += elapsed * 95;
      context.translate(Math.sin(impactTime) * shake, Math.cos(impactTime * .81) * shake * .65);
      shake *= Math.exp(-14 * elapsed);
    }
    for (const piece of state.pieces) {
      const armed = piece.hp === 0 && state.blasts.some(blast => blast.piece === piece);
      if (piece.hp <= 0 && !armed) continue;
      const animationTime = reducedMotion ? 0 : time;
      context.save();
      context.translate(piece.x, piece.y);
      switch (piece.type) {
        case "scrap": drawScrap(context, animationTime, piece.id); break;
        case "shield": drawShield(context, piece); break;
        case "reactor": drawReactor(context, animationTime, piece.id, armed); break;
        case "bumper": drawBumper(context, animationTime, piece.id); break;
      }
      context.restore();
    }
    drawLauncher(context, reducedMotion ? 0 : time, state, aim);
    const puck = state.puck;
    if (puck && (!lastPuck || Math.hypot(puck.x - lastPuck.x, puck.y - lastPuck.y) > 4)) {
      lastPuck = { x: puck.x, y: puck.y, time };
      trail.push(lastPuck);
    } else if (!puck) {
      lastPuck = null;
    }
    trail = trail.filter(point => time - point.time < (reducedMotion ? .095 : .24));
    for (const point of trail) {
      const life = 1 - (time - point.time) / .24;
      context.globalAlpha = life * .39;
      context.fillStyle = "#ffae72";
      circle(context, point.x, point.y, life * 5);
      context.fill();
    }
    context.globalAlpha = 1;
    if (puck) drawPuck(context, puck.x, puck.y, reducedMotion ? 0 : time * 17);

    waves = waves.filter(wave => (wave.age += elapsed) < wave.lifespan);
    for (const wave of waves) {
      const progress = wave.age / wave.lifespan;
      const radius = 8 + wave.reach * (1 - (1 - progress) ** 2);
      context.globalAlpha = (1 - progress) * (reducedMotion ? .35 : .82);
      context.lineWidth = 1 + 4 * (1 - progress);
      context.strokeStyle = wave.color;
      circle(context, wave.x, wave.y, radius);
      context.stroke();
      context.globalAlpha *= .18;
      context.fillStyle = wave.color;
      context.fill();
    }

    particles = particles.filter(particle => (particle.age += elapsed) < particle.lifespan);
    for (const particle of particles) {
      particle.x += particle.vx * elapsed;
      particle.y += particle.vy * elapsed;
      particle.vy += 52 * elapsed;
      context.globalAlpha = 1 - particle.age / particle.lifespan;
      context.fillStyle = particle.color;
      const size = particle.size;
      if (particle.debris) context.fillRect(particle.x, particle.y, size * 1.48, size);
      else {
        circle(context, particle.x, particle.y, size);
        context.fill();
      }
    }

    labels = labels.filter(label => (label.age += elapsed) < .79);
    context.font = "700 12px ui-monospace, monospace";
    context.textAlign = "center";
    context.lineWidth = 3;
    context.strokeStyle = "#070f1d";
    for (const label of labels) {
      context.globalAlpha = Math.min(1, (1 - label.age / .79) * 2);
      context.fillStyle = label.color;
      const y = label.y - 13 - (reducedMotion ? 0 : label.age * 39);
      context.strokeText(label.text, label.x, y);
      context.fillText(label.text, label.x, y);
    }
    context.restore();
  }

  return { reset, effect, draw };
}

