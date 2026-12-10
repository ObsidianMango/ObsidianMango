import { GHOST_COLORS, TILE_SIZE as tile } from "./scenes.js";

const floorColor = "#ffb876";

function polygon(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function rounded(ctx, x, y, w, h, radius, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function radial(ctx, x, y, range, color, alpha) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, range);
  light.addColorStop(0, color);
  light.addColorStop(1, "transparent");
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = light;
  ctx.fillRect(x - range, y - range, range * 2, range * 2);
  ctx.restore();
}

function makeNoise(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function floor(ctx, stage, width, height, noise) {
  const { palette } = stage;
  ctx.fillStyle = palette.floor;
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < height; y += 13) {
    let x = (y % 39) * 2 - 110;
    while (x < width) {
      const length = 66 + Math.floor(noise() * 108);
      ctx.fillStyle = noise() < 0.45 ? palette.edge : palette.seam;
      ctx.globalAlpha = 0.09 + noise() * 0.18;
      ctx.fillRect(x, y + 1, length - 1, 12);
      ctx.globalAlpha = 0.46;
      line(ctx, x, y, x, y + 12, palette.seam);
      line(ctx, x, y, x + length, y, palette.seam);
      ctx.globalAlpha = 0.2;
      line(ctx, x + 2, y + 2, x + length - 2, y + 2, palette.edge);
      for (let s = 0; s < 8; s += 1) {
        const streakX = x + noise() * length;
        const streakY = y + 3 + noise() * 8;
        line(ctx, streakX, streakY, Math.min(x + length, streakX + noise() * 48), streakY + noise() * 1.6, palette.seam, 0.7);
      }
      x += length;
    }
  }
  ctx.globalAlpha = 1;
  radial(ctx, width * 0.26, height * 0.43, width * 0.52, palette.edge, 0.49);
  radial(ctx, stage.exit.x * tile, stage.exit.y * tile, tile * 4.6, palette.light, 0.26);
  radial(ctx, width * 0.65, height * 0.28, width * 0.32, palette.trim, 0.22);

  for (let i = 0; i < 2400; i += 1) {
    const x = noise() * width;
    const y = noise() * height;
    ctx.fillStyle = i % 2 ? "#edd0a70d" : "#07040326";
    ctx.fillRect(x, y, 1 + noise() * 1.4, 0.65);
  }
}

function wall(ctx, stage, col, row) {
  const { palette, map } = stage;
  const x = col * tile;
  const y = row * tile;
  const left = map[row][col - 1] === "#";
  const right = map[row][col + 1] === "#";
  const above = map[row - 1]?.[col] === "#";
  const below = map[row + 1]?.[col] === "#";
  const top = y - 8;

  ctx.fillStyle = "#09070539";
  ctx.fillRect(x + 3, y + 9, tile + 3, tile - (below ? 4 : 0));
  ctx.fillStyle = below ? "#2b211d" : "#251a15";
  ctx.fillRect(x, top, tile, tile + 2);
  ctx.fillStyle = palette.wall;
  ctx.fillRect(x + (left ? 0 : 2), top, tile - (left ? 0 : 2) - (right ? 0 : 2), tile - 13);

  for (let offset = 4; offset < tile - 14; offset += 8) {
    line(ctx, x + 1, top + offset, x + tile - 1, top + offset, "#21151042");
    const seam = (offset / 8 + col + row) % 3;
    line(ctx, x + 9 + seam * 11, top + offset, x + 9 + seam * 11, top + offset + 7, "#2115103b");
  }

  if (!above) line(ctx, x, top + 1, x + tile, top + 1, palette.trim, 2);
  if (!below) {
    ctx.fillStyle = "#1d1512";
    ctx.fillRect(x, y + 29, tile, 13);
    ctx.fillStyle = palette.trim;
    ctx.globalAlpha = 0.78;
    ctx.fillRect(x, y + 30, tile, 2);
    ctx.globalAlpha = 1;
    line(ctx, x, y + 38, x + tile, y + 38, "#b7835732");
  }
  if (!left) line(ctx, x + 2, top, x + 2, y + 34, palette.trim, 2);
  if (!right) line(ctx, x + tile - 2, top + 1, x + tile - 2, y + 35, "#221711", 2);
}

function prop(ctx, x, y, variant) {
  ellipse(ctx, x + 4, y + 15, 20, 11, "#0c08056e");
  if (variant % 2 === 0) {
    for (const [dx, dy, radius] of [[-8, 4, 10], [10, 8, 9], [1, -6, 12]]) {
      const baseX = x + dx;
      const baseY = y + dy;
      ellipse(ctx, baseX, baseY + 2, radius, radius * 0.66, "#211a16");
      ellipse(ctx, baseX, baseY, radius, radius * 0.65, "#786c55");
      ellipse(ctx, baseX, baseY, radius - 2, radius * 0.51, "#504737");
      ellipse(ctx, baseX, baseY, radius * 0.2, radius * 0.12, "#a79270");
    }
    return;
  }
  polygon(ctx, [[x - 19, y - 4], [x - 9, y - 14], [x + 20, y - 14], [x + 12, y - 4]], "#8a6247");
  polygon(ctx, [[x + 12, y - 4], [x + 20, y - 14], [x + 20, y + 6], [x + 12, y + 15]], "#472f22");
  ctx.fillStyle = "#65442f";
  ctx.fillRect(x - 19, y - 4, 31, 19);
  ctx.strokeStyle = "#a67a53";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 19, y - 4, 31, 19);
  line(ctx, x - 18, y + 14, x + 11, y - 3, "#98704d", 3);
  line(ctx, x - 18, y - 4, x + 9, y - 12, "#c492634d");
}

function guideMark(ctx, x, y) {
  ctx.strokeStyle = "#eccf9780";
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  line(ctx, x - 5, y - 5, x + 5, y + 5, "#eccf9780");
  line(ctx, x + 5, y - 5, x - 5, y + 5, "#eccf9780");
}

function bakedStage(stage, sceneIndex, width, height) {
  const image = document.createElement("canvas");
  image.width = width;
  image.height = height;
  const ctx = image.getContext("2d");
  const noise = makeNoise(1053 + sceneIndex * 193);
  floor(ctx, stage, width, height, noise);

  for (const [row, contents] of stage.map.entries()) {
    for (const [col, symbol] of [...contents].entries()) {
      if (symbol === "#") wall(ctx, stage, col, row);
      if (symbol === "o") prop(ctx, (col + 0.5) * tile, (row + 0.5) * tile, row + col + sceneIndex);
    }
  }

  guideMark(ctx, stage.start.x * tile, stage.start.y * tile);
  const margin = 23;
  const corners = [[margin, margin, 1, 1], [width - margin, margin, -1, 1],
    [margin, height - margin, 1, -1], [width - margin, height - margin, -1, -1]];
  for (const [x, y, dirX, dirY] of corners) {
    line(ctx, x, y, x + dirX * 14, y, "#d4a5767a");
    line(ctx, x, y, x, y + dirY * 14, "#d4a5767a");
  }

  return image;
}

function drawPlate(ctx, plate, active, time) {
  const x = plate.x * tile;
  const y = plate.y * tile;
  const color = active ? "#99ecda" : "#f8bb77";
  if (active) radial(ctx, x, y, 42 + Math.sin(time * 5) * 4, "#50d9b67d", 0.61);
  rounded(ctx, x - 19, y - 16, 38, 33, 5, "#171311");
  rounded(ctx, x - 18, y - 15, 36, 30, 4, active ? "#3e7163" : "#865c3b");
  rounded(ctx, x - 14, y - 12, 28, 24, 3, active ? "#294d43" : "#453120");
  for (const dx of [-14, 14]) {
    for (const dy of [-11, 11]) circle(ctx, x + dx, y + dy, 1.4, color);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillStyle = color;
  ctx.fillText(plate.label, x, y + 0.4);
}

function drawDoor(ctx, door, time) {
  const x = door.x * tile;
  const y = door.y * tile;
  const color = door.open ? "#83e2cf" : "#f1a46f";
  ctx.save();
  ctx.translate(x, y);
  if (!door.horizontal) ctx.rotate(Math.PI / 2);
  rounded(ctx, -25, -12, 50, 24, 3, "#1b1510");
  rounded(ctx, -23, -9, 46, 18, 1, door.open ? "#26302a" : "#663d2b");
  if (door.open) {
    line(ctx, -17, 0, 17, 0, "#83e2cf80", 1.5);
  } else {
    for (let i = -18; i < 17; i += 8) {
      polygon(ctx, [[i, 7], [i + 5, 7], [i + 12, -7], [i + 7, -7]], "#b5794c9b");
    }
    line(ctx, -21, 8, 21, 8, "#2b1912", 2);
  }
  for (const ending of [-1, 1]) {
    rounded(ctx, ending * 22 - 3.5, -14, 7, 28, 2, "#a78360");
    circle(ctx, ending * 22, 0, 2.25, color);
  }
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 9px Consolas, monospace";
  ctx.fillStyle = color;
  ctx.fillText(door.label, x, y + (door.horizontal ? 18 : 17));
  if (door.open) radial(ctx, x, y, 36, "#63cfb78c", 0.33 + Math.sin(time * 6) * 0.05);
}

function drawExit(ctx, exit, time, canReach) {
  const x = exit.x * tile;
  const y = exit.y * tile;
  radial(ctx, x, y, 67, "#ffe2a6", (canReach ? 0.46 : 0.23) + Math.cos(time * 3) * 0.036);
  ellipse(ctx, x, y + 19, 27, 10, "#fed89038");
  rounded(ctx, x - 17, y - 22, 34, 42, 3, "#221713");
  rounded(ctx, x - 14, y - 20, 28, 39, 2, "#9e6945");
  rounded(ctx, x - 11, y - 17, 22, 35, 2, canReach ? "#ffcf82" : "#d49a62");
  const glow = ctx.createLinearGradient(0, y - 15, 0, y + 18);
  glow.addColorStop(0, "#6c3c26");
  glow.addColorStop(1, "#ffd591");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 9, y - 14, 18, 31);
  line(ctx, x - 18, y + 21, x + 18, y + 21, "#dbaa78", 2);
  line(ctx, x - 22, y + 24, x + 22, y + 24, "#977154", 1.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.font = "bold 9px Consolas, monospace";
  ctx.fillStyle = "#ffe3a9";
  ctx.fillText("EXIT", x, y - 25);
}

function drawPerson(ctx, pose, color, ghost, time) {
  const x = pose.x * tile;
  const y = pose.y * tile;
  const swing = pose.moving ? Math.sin(pose.stride) * 5.3 : 0;
  const bounce = pose.moving ? Math.abs(Math.sin(pose.stride)) * 1.8 : 0;
  const face = pose.facing;
  if (ghost) radial(ctx, x, y - 12, 32, color, 0.24);
  ellipse(ctx, x + 1, y + 2, 12 + Math.abs(swing) * 0.25, 5.7, ghost ? color + "4d" : "#0c0906b8");
  ctx.save();
  ctx.translate(x, y - bounce);
  ctx.globalAlpha = ghost ? 0.76 + 0.07 * Math.sin(time * 4.5) : 1;

  line(ctx, -3, -10, -3 - swing * 0.55, -1 + swing * 0.19, ghost ? color : "#362921", 4.3);
  line(ctx, 4, -10, 4 + swing * 0.55, -1 - swing * 0.19, ghost ? color : "#544135", 4.3);
  ellipse(ctx, -2.5 - swing * 0.55 + face * 1.3, swing * 0.19, 3.9, 1.8, ghost ? color : "#1e1814");
  ellipse(ctx, 4 + swing * 0.55 + face * 1.3, -swing * 0.19, 3.6, 1.8, ghost ? color : "#1e1814");

  const sleeve = ghost ? color : "#c7a47b";
  line(ctx, -6, -20, -9 + swing * 0.53, -10, sleeve, 3.8);
  line(ctx, 5, -20, 9 - swing * 0.53, -10, sleeve, 3.8);
  rounded(ctx, -6.4, -24, 13, 14.8, 3.3, "#15110e");
  rounded(ctx, -5.7, -23.4, 11.5, 13.5, 3.2, ghost ? color : "#e9cf9e");
  line(ctx, -3, -22, -2.7, -11, ghost ? "#305e53b0" : "#705443", 1.4);
  line(ctx, 3, -22, 2.7, -11, ghost ? "#305e53b0" : "#705443", 1.4);
  line(ctx, -5.3, -12, 5.3, -12, ghost ? "#305e53b0" : "#533d30", 2.2);
  circle(ctx, face * 1.2, -27.2, 5.5, "#1d140e");
  circle(ctx, face * 1.2, -27.1, 4.7, ghost ? color : "#eabe94");
  ellipse(ctx, face * 1, -31, 6.5, 3.3, ghost ? "#c2fae8" : "#b77945");
  line(ctx, face * 1 - 5, -28.9, face * 1 + 6 + face, -28.9, ghost ? "#c2fae8" : "#704925", 1.6);
  ctx.restore();
}

function drawTrail(ctx, tape, color) {
  ctx.save();
  ctx.strokeStyle = color + "90";
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  const mark = tape[0];
  ctx.moveTo(mark.x * tile, mark.y * tile);
  let last = mark;
  for (let i = 5; i < tape.length; i += 5) {
    const frame = tape[i];
    if (Math.hypot(frame.x - last.x, frame.y - last.y) < 0.045) continue;
    ctx.lineTo(frame.x * tile, frame.y * tile);
    last = frame;
  }
  const end = tape.at(-1);
  ctx.lineTo(end.x * tile, end.y * tile);
  ctx.stroke();
  circle(ctx, end.x * tile, end.y * tile, 3, color);
  ctx.restore();
}

export function createStage(canvas, reducedMotion) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const width = canvas.width;
  const height = canvas.height;
  let image;
  const vignette = ctx.createRadialGradient(width / 2, height * 0.47, height * 0.28, width / 2, height * 0.47, width * 0.58);
  vignette.addColorStop(0, "#0d080400");
  vignette.addColorStop(0.75, "#0c080732");
  vignette.addColorStop(1, "#0c0807b8");
  const noise = makeNoise(1903);
  const dust = Array.from({ length: 48 }, () => ({
    x: noise() * width,
    y: noise() * height,
    angle: noise() * Math.PI * 2,
    size: 0.3 + noise() * 1.25,
  }));

  function draw(stage, player, ghosts, held, trails, time) {
    ctx.drawImage(image, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    radial(ctx, player.x * tile, player.y * tile - 10, 105, floorColor, 0.155);
    ctx.restore();
    if (trails) {
      for (const [index, ghost] of ghosts.entries()) drawTrail(ctx, ghost.tape, GHOST_COLORS[index]);
    }

    for (const plate of stage.plates) drawPlate(ctx, plate, held.has(plate.id), time);
    for (const door of stage.doors) drawDoor(ctx, door, time);
    drawExit(ctx, stage.exit, time, stage.doors.every((door) => door.open));

    const actors = ghosts.map((ghost, index) => ({ ...ghost.pose, color: GHOST_COLORS[index], ghost: true }));
    actors.push({ ...player, color: stage.palette.light, ghost: false });
    actors.sort((a, b) => a.y - b.y);
    for (const actor of actors) drawPerson(ctx, actor, actor.color, actor.ghost, time);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    if (!reducedMotion.matches) {
      for (const mote of dust) {
        const x = (mote.x + time * 7) % width;
        const y = mote.y + Math.cos(time * 0.45 + mote.angle) * 11;
        const opacity = ((Math.sin(time * 0.7 + mote.angle) + 1) * 0.14).toFixed(2);
        circle(ctx, x, y, mote.size, "rgba(248,208,155," + opacity + ")");
      }
    }
  }

  return {
    draw,
    setScene: (stage, index) => { image = bakedStage(stage, index, width, height); },
  };
}
