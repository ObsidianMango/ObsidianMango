export const WIDTH = 400;
export const HEIGHT = 504;
export const HOME = { x: 200, y: 446 };
export const RAIL = { left: 20, right: 380, top: 22, bottom: 482 };
export const PUCK_RADIUS = 9;
export const BLAST_RADIUS = 106;
export const MAX_ANGLE = Math.PI * .44;
export const FLIGHT_LIMIT = 6.4;
export const STEP = 1 / 120;

const BUMPER_RADIUS = 21;
const SHAPES = {
  scrap: { radius: 16, hp: 1, points: 100 },
  shield: { radius: 19, hp: 2, points: 170 },
  reactor: { radius: 21, hp: 1, points: 210 },
  bumper: { radius: BUMPER_RADIUS, hp: Infinity, points: 0 }
};

export const LEVELS = [
  {
    name: "Scrap Belt", shots: 5, gold: 3, hue: 192,
    pieces: [
      ["reactor", 200, 252], ["scrap", 200, 159],
      ["scrap", 132, 202], ["scrap", 268, 202], ["scrap", 127, 302], ["scrap", 273, 302],
      ["scrap", 82, 103], ["scrap", 318, 103],
      ["bumper", 72, 373], ["bumper", 328, 373]
    ]
  },
  {
    name: "Copper Teeth", shots: 6, gold: 4, hue: 23,
    pieces: [
      ["reactor", 119, 238], ["reactor", 281, 238], ["bumper", 200, 214],
      ["shield", 200, 296], ["shield", 200, 88],
      ["scrap", 66, 173], ["scrap", 334, 173], ["scrap", 105, 317], ["scrap", 295, 317],
      ["scrap", 127, 125], ["scrap", 273, 125], ["bumper", 72, 363], ["bumper", 328, 363]
    ]
  },
  {
    name: "Chain Reaction", shots: 5, gold: 3, hue: 269,
    pieces: [
      ["reactor", 200, 306], ["reactor", 126, 250], ["reactor", 274, 250],
      ["reactor", 179, 166], ["reactor", 252, 167], ["reactor", 210, 94],
      ["shield", 200, 233], ["shield", 142, 108], ["shield", 284, 98],
      ["scrap", 86, 165], ["scrap", 314, 188], ["scrap", 102, 324], ["scrap", 298, 324],
      ["bumper", 68, 407], ["bumper", 332, 407]
    ]
  },
  {
    name: "Switchback", shots: 7, gold: 5, hue: 162,
    pieces: [
      ["bumper", 200, 346], ["bumper", 124, 279], ["bumper", 280, 271],
      ["bumper", 171, 199], ["bumper", 230, 148],
      ["reactor", 88, 220], ["reactor", 305, 184], ["scrap", 63, 298], ["scrap", 333, 271],
      ["shield", 281, 348], ["shield", 116, 359],
      ["scrap", 57, 113], ["scrap", 338, 104], ["shield", 167, 97], ["scrap", 230, 74]
    ]
  },
  {
    name: "Ghost Array", shots: 7, gold: 5, hue: 218,
    pieces: [
      ["shield", 65, 107], ["reactor", 128, 123], ["scrap", 199, 101],
      ["reactor", 272, 123], ["shield", 335, 107], ["bumper", 200, 171],
      ["shield", 118, 218], ["shield", 282, 218], ["scrap", 200, 244],
      ["bumper", 81, 268], ["bumper", 319, 268],
      ["reactor", 125, 324], ["reactor", 275, 324], ["shield", 200, 367],
      ["scrap", 68, 353], ["scrap", 332, 353]
    ]
  },
  {
    name: "Ringfall", shots: 7, gold: 5, hue: 346,
    pieces: [
      ["reactor", 200, 343], ["reactor", 110, 294], ["reactor", 290, 294],
      ["reactor", 74, 205], ["reactor", 326, 205], ["reactor", 109, 115], ["reactor", 291, 115],
      ["reactor", 200, 81],
      ["shield", 200, 265], ["shield", 126, 200], ["shield", 274, 200],
      ["shield", 173, 133], ["shield", 227, 133],
      ["scrap", 57, 350], ["scrap", 343, 350], ["scrap", 200, 210],
      ["bumper", 113, 397], ["bumper", 287, 397], ["bumper", 200, 175]
    ]
  }
];

export const clamp = (number, min, max) => Math.max(min, Math.min(number, max));

export function makeSector(index) {
  const level = LEVELS[index];
  const pieces = level.pieces.map(([type, x, y], id) => ({ id, type, x, y, ...SHAPES[type] }));
  return {
    index, pieces, remaining: pieces.filter(piece => piece.type !== "bumper").length,
    phase: "ready", shots: level.shots, puck: null, score: 0, bestCombo: 0,
    combo: 0, age: 0, stars: 0, bonus: 0, blasts: []
  };
}

function shot(angle, power) {
  const direction = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
  const speed = 355 + 505 * clamp(power, 0, 1);
  return { ...HOME, vx: Math.sin(direction) * speed, vy: -Math.cos(direction) * speed };
}

export function launch(state, angle, power, emit) {
  if (state.phase !== "ready") return;
  state.puck = shot(angle, power);
  state.shots -= 1;
  state.age = 0;
  state.combo = 0;
  state.phase = "flying";
  emit({ type: "launch", x: HOME.x, y: HOME.y, power });
}

function strike(state, piece, emit) {
  if (piece.hp <= 0 || piece.type === "bumper") return;
  piece.hp -= 1;
  if (piece.hp > 0) {
    emit({ type: "chip", piece });
    return;
  }

  state.remaining -= 1;
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const points = piece.points * Math.min(state.combo, 6);
  state.score += points;
  emit({ type: "break", piece, combo: state.combo, points });
  if (piece.type === "reactor") state.blasts.push({ piece, delay: .11 });
}

function move(puck, seconds, emit) {
  puck.x += puck.vx * seconds;
  puck.y += puck.vy * seconds;
  const damping = Math.exp(-.39 * seconds);
  puck.vx *= damping;
  puck.vy *= damping;

  const x = clamp(puck.x, RAIL.left + PUCK_RADIUS, RAIL.right - PUCK_RADIUS);
  const y = clamp(puck.y, RAIL.top + PUCK_RADIUS, RAIL.bottom - PUCK_RADIUS);
  if (puck.x !== x || puck.y !== y) {
    if (puck.x !== x) puck.vx *= -.97;
    if (puck.y !== y) puck.vy *= -.97;
    puck.x = x;
    puck.y = y;
    emit?.({ type: "rail", x, y });
  }
}

function collide(state, emit) {
  const puck = state.puck;
  for (const piece of state.pieces) {
    if (piece.hp <= 0) continue;
    const dx = puck.x - piece.x;
    const dy = puck.y - piece.y;
    const radius = PUCK_RADIUS + piece.radius;
    if (dx * dx + dy * dy >= radius * radius) continue;

    const distance = Math.hypot(dx, dy);
    const speed = Math.hypot(puck.vx, puck.vy) || 1;
    const nx = distance > .001 ? dx / distance : -puck.vx / speed;
    const ny = distance > .001 ? dy / distance : -puck.vy / speed;
    const normalSpeed = puck.vx * nx + puck.vy * ny;
    if (normalSpeed >= 0) continue;

    if (piece.type === "bumper") emit({ type: "bumper", piece });
    else strike(state, piece, emit);

    if (piece.hp <= 0) {
      puck.vx *= .92;
      puck.vy *= .92;
      continue;
    }

    puck.x = piece.x + nx * (radius + .15);
    puck.y = piece.y + ny * (radius + .15);
    puck.vx -= 2 * normalSpeed * nx;
    puck.vy -= 2 * normalSpeed * ny;
    const reflectedSpeed = piece.type === "bumper" ? clamp(speed * 1.12, 420, 880) : speed * .86;
    puck.vx *= reflectedSpeed / speed;
    puck.vy *= reflectedSpeed / speed;
  }
}

export function recall(state, emit) {
  if (state.phase !== "flying") return;
  emit({ type: "recall", x: state.puck.x, y: state.puck.y });
  state.puck = null;
  state.phase = "settling";
}

export function advance(state, seconds, emit) {
  if (state.phase === "flying") {
    state.age += seconds;
    move(state.puck, seconds, emit);
    collide(state, emit);
    if (state.age >= FLIGHT_LIMIT || Math.hypot(state.puck.vx, state.puck.vy) < 115) recall(state, emit);
  }

  // Newly triggered reactors wait for their own fuse on later steps.
  const pending = state.blasts;
  state.blasts = [];
  for (const blast of pending) {
    blast.delay -= seconds;
    if (blast.delay > 0) {
      state.blasts.push(blast);
      continue;
    }
    emit({ type: "blast", piece: blast.piece });
    for (const piece of state.pieces) {
      if (Math.hypot(piece.x - blast.piece.x, piece.y - blast.piece.y) <= BLAST_RADIUS) {
        strike(state, piece, emit);
      }
    }
  }

  if (state.phase === "flying" && state.remaining === 0) recall(state, emit);
  if (state.phase !== "settling" || state.blasts.length) return;
  if (state.remaining === 0) {
    const used = LEVELS[state.index].shots - state.shots;
    state.stars = used <= LEVELS[state.index].gold ? 3 : state.shots > 0 ? 2 : 1;
    state.bonus = 175 * state.shots;
    state.score += state.bonus;
    state.phase = "cleared";
  } else {
    state.phase = state.shots > 0 ? "ready" : "exhausted";
  }
  emit({ type: "settled", phase: state.phase });
}

export function traceShot(state, angle, power, count) {
  const puck = shot(angle, power);
  const dots = [];
  for (let step = 1; step <= count * 4; step++) {
    move(puck, STEP);
    const hit = state.pieces.find(piece =>
      piece.hp > 0 && Math.hypot(puck.x - piece.x, puck.y - piece.y) < piece.radius + PUCK_RADIUS
    );
    if (hit) {
      dots.push({ x: puck.x, y: puck.y, hit: true });
      break;
    }
    if (step % 4 === 0) dots.push({ x: puck.x, y: puck.y });
  }
  return dots;
}

