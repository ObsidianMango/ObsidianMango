import { denLimit } from "./cabal.js?v=4";

const tau = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const floodHalf = 12.85;
export const laneWidth = floodHalf * 2 / 3;

export function waypoint(x, z) {
  return { type: "waypoint", x, z, h: 0.12, w: 1.9, d: 1.9, hp: 1 };
}

export function beginFight(rank, [boss, ...rats]) {
  const fight = {
    rank, boss, copies: rats.filter(rat => rat.type === "decoy"),
    phase: "rest", left: 2.5, span: 2.5, landed: 0, serial: 0,
    passed: 0, clipped: false, lane: null, line: null, escape: null
  };
  boss.lean = 0;
  return fight;
}

function phase(fight, name, seconds) {
  fight.phase = name;
  fight.left = fight.span = seconds;
}

function clearCopies(fight) {
  for (const copy of fight.copies) {
    copy.active = false;
    copy.hp = 0;
  }
}

export function struckBoss(fight) {
  clearCopies(fight);
  fight.landed++;
  fight.passed = 0;
  fight.boss.shield = fight.boss.hp > 0;
  fight.boss.lean = -0.3;
  fight.escape = null;
  phase(fight, "rest", 2.55);
}

export function vulnerable(fight) {
  return fight?.phase === "open" || fight?.phase === "decoys";
}

export function breakMirror(fight) {
  if (fight.phase !== "decoys" || fight.landed < 2 || fight.passed) return false;
  fight.passed = 1;
  clearCopies(fight);
  fight.boss.lean = -0.33;
  phase(fight, "mirror-break", 1.65);
  return true;
}

export function progress(fight) {
  return 1 - fight.left / fight.span;
}

function face(rat, x, z) {
  rat.yaw = Math.atan2(x - rat.x, z - rat.z);
}

function walk(rat, x, z, speed, dt) {
  const length = Math.hypot(x - rat.x, z - rat.z);
  if (length < 0.06) return;
  face(rat, x, z);
  const step = Math.min(length, speed * dt);
  rat.x += Math.sin(rat.yaw) * step;
  rat.z += Math.cos(rat.yaw) * step;
}

function open(fight, seconds) {
  fight.boss.shield = false;
  fight.boss.lean = -0.32;
  fight.escape = null;
  phase(fight, "open", seconds);
  return "open";
}

function charge(fight, player) {
  const { boss } = fight;
  face(boss, player.x, player.z);
  if (Math.hypot(player.x - boss.x, player.z - boss.z) < 0.7) boss.yaw = fight.serial * 2.4;
  const dx = Math.sin(boss.yaw), dz = Math.cos(boss.yaw);
  const bound = (position, direction) =>
    Math.abs(direction) < 0.001 ? Infinity : (Math.sign(direction) * denLimit - position) / direction;
  const length = Math.min(bound(boss.x, dx), bound(boss.z, dz));
  fight.line = { x: boss.x, z: boss.z, dx, dz, length, yaw: boss.yaw };
  const slide = side => waypoint(
    clamp(player.x - side * dz * 6.1, -11.45, 11.45),
    clamp(player.z + side * dx * 6.1, -11.45, 11.45)
  );
  const clearance = p => Math.abs((p.x - boss.x) * dz - (p.z - boss.z) * dx);
  const a = slide(-1), b = slide(1);
  if (clearance(a) >= 3 && clearance(b) >= 3) {
    const distance = p => Math.hypot(p.x - player.x, p.z - player.z);
    fight.escape = distance(a) <= distance(b) ? a : b;
  } else {
    fight.escape = clearance(a) >= clearance(b) ? a : b;
  }
  fight.serial++;
  fight.clipped = false;
  boss.lean = 0.12;
  phase(fight, "charge", fight.landed < 2 ? 2.6 : 2.15);
  return "warning";
}

function chargesNeeded(fight) {
  return Math.min(3, 1 + Math.floor(fight.landed / 2));
}

function advanceGouda(fight, player, dt) {
  const { boss, left } = fight;
  if (fight.phase === "open") {
    if (left > 0) return;
    fight.passed = Math.max(0, fight.passed - 1);
    boss.shield = true;
    phase(fight, "rest", 2.1);
    return;
  }
  if (fight.phase === "rest") {
    const angle = fight.serial * 2.1 + 3.6;
    walk(boss, Math.sin(angle) * 5.6, Math.cos(angle) * 5.6, 9, dt);
    boss.lean = 0;
    if (left <= 0) return charge(fight, player);
  } else if (fight.phase === "charge" && left <= 0) {
    boss.lean = 0.46;
    phase(fight, "rush", fight.line.length / 23 + 0.16);
    return "rush";
  } else if (fight.phase === "rush") {
    const { x, z, dx, dz, length } = fight.line;
    const slide = length * progress(fight);
    boss.x = x + dx * slide;
    boss.z = z + dz * slide;
    if (!fight.clipped && Math.hypot(player.x - boss.x, player.z - boss.z) < 2.35) {
      fight.clipped = true;
      return "rammed";
    }
    if (left <= 0) {
      if (!fight.clipped) fight.passed++;
      if (fight.passed >= chargesNeeded(fight)) return open(fight, 8.3);
      fight.escape = null;
      phase(fight, "rest", 2.45);
      return "crash";
    }
  }
}

function castCopies(fight) {
  const count = fight.landed < 2 ? 3 : 4;
  const cast = [fight.boss, ...fight.copies.slice(0, count)];
  for (let i = cast.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cast[i], cast[j]] = [cast[j], cast[i]];
  }
  for (const rat of cast) {
    rat.active = true;
    rat.shield = false;
    rat.tumble = 0;
    rat.lean = 0;
    if (rat.type === "decoy") rat.hp = 1;
  }
  fight.cast = cast;
  fight.serial++;
  fight.orbit = Math.random() * tau;
  phase(fight, "shuffle", 3.55);
  return "shuffle";
}

function advanceBrie(fight, player, dt) {
  if (fight.phase === "rest" || fight.phase === "mirror-break") {
    face(fight.boss, player.x, player.z);
    if (fight.left <= 0) return castCopies(fight);
    return;
  }
  const shuffling = fight.phase === "shuffle";
  if (fight.left <= 0) {
    if (shuffling) {
      phase(fight, "decoys", 16);
      return "reveal";
    }
    clearCopies(fight);
    return castCopies(fight);
  }
  fight.orbit += dt * (shuffling ? 1.23 : 0.22) * (fight.landed % 2 === 0 ? 1 : -1);
  const { cast } = fight;
  for (const [i, rat] of cast.entries()) {
    const angle = fight.orbit + i * tau / cast.length;
    const radius = 5.75 + Math.sin(angle * 2.2) * 1.2;
    rat.angle = angle;
    rat.x = Math.sin(angle) * radius;
    rat.z = Math.cos(angle) * radius;
    face(rat, player.x, player.z);
  }
}

function chooseLane(axis, player, serial) {
  const current = clamp(Math.floor((player[axis] + floodHalf) / laneWidth), 0, 2);
  const safe = (current + (serial % 3 === 1 ? 2 : 1)) % 3;
  return { axis, direction: serial % 2 === 0 ? 1 : -1, safe, center: (safe - 1) * laneWidth };
}

function warnFlood(fight, player) {
  const axis = (fight.landed + fight.passed) % 2 === 0 ? "x" : "z";
  fight.lane = chooseLane(axis, player, fight.serial);
  fight.cross = fight.landed >= 3 ? chooseLane(axis === "x" ? "z" : "x", player, fight.serial + 1) : null;
  const escape = { x: player.x, z: player.z, [axis]: fight.lane.center };
  if (fight.cross) escape[fight.cross.axis] = fight.cross.center;
  fight.escape = waypoint(escape.x, escape.z);
  fight.clipped = false;
  fight.serial++;
  phase(fight, "flood-warning", fight.cross ? 4.35 : fight.landed < 2 ? 3.8 : 3.35);
  return "warning";
}

function wet(lane, player, fraction) {
  const { axis, direction, center } = lane;
  const along = axis === "x" ? player.z : player.x;
  const lateral = player[axis];
  return Math.abs(lateral - center) > laneWidth / 2 - 0.18
    && direction * along + floodHalf <= 2 * floodHalf * fraction;
}

function wavesNeeded(fight) {
  return fight.landed < 2 ? 2 : fight.landed < 4 ? 3 : 4;
}

function advanceRoquefort(fight, player, dt) {
  const { boss, left } = fight;
  if (fight.phase === "open") {
    if (left > 0) return;
    fight.passed = Math.max(0, fight.passed - 1);
    boss.shield = true;
    phase(fight, "rest", 1.65);
    return;
  }
  if (fight.phase === "rest") {
    const anchor = fight.landed % 2 ? 7.8 : -7.8;
    walk(boss, 0, anchor, 10, dt);
    boss.lean = 0;
    if (left <= 0) return warnFlood(fight, player);
  } else if (fight.phase === "flood-warning" && left <= 0) {
    phase(fight, "pour", 1.66);
    return "pour";
  } else if (fight.phase === "pour" || fight.phase === "drain") {
    const pouring = fight.phase === "pour";
    const fraction = pouring ? progress(fight) : 1 - progress(fight);
    if (!fight.clipped && (wet(fight.lane, player, fraction) || (fight.cross && wet(fight.cross, player, fraction)))) {
      fight.clipped = true;
      return "soaked";
    }
    if (left <= 0) {
      if (pouring) phase(fight, "drain", 1.25);
      else {
        fight.escape = null;
        if (!fight.clipped) fight.passed++;
        if (fight.passed >= wavesNeeded(fight)) return open(fight, 9.3);
        phase(fight, "rest", 1.4);
        return "settle";
      }
    }
  }
}

const advance = [advanceGouda, advanceBrie, advanceRoquefort];

export function tickFight(fight, player, dt) {
  if (!fight.boss.hp) return;
  fight.left = Math.max(0, fight.left - dt);
  return advance[fight.rank](fight, player, dt);
}

export function fightHint(fight) {
  switch (fight.phase) {
    case "charge": return "Step out of the orange lane!";
    case "rush": return "Stay clear of Gouda’s charge.";
    case "shuffle": return "Watch the crowns as they shuffle.";
    case "decoys": return fight.passed ? "She switched places! Find the mint diamond again." : "Bonk the crown with the tall mint diamond.";
    case "mirror-break": return "Mirror cracked! Watch for her new disguise.";
    case "flood-warning": return fight.cross ? "Two gates open! Get to the dry square." : "Cheese incoming! Get to the marked dry lane.";
    case "pour":
    case "drain": return "Stay on dry floor until the cheese drains.";
    case "open": return fight.rank === 0 ? "Wall slam! Bonk Gouda while he’s stunned." : "Pipes drained! Bonk Roquefort.";
    default:
      if (fight.rank === 0) return fight.passed
        ? "Charges dodged " + fight.passed + " / " + chargesNeeded(fight) : "Gouda is lining up a charge.";
      if (fight.rank === 1) return "Brie is cooking up more copies.";
      return "Safe waves " + fight.passed + " / " + wavesNeeded(fight);
  }
}
