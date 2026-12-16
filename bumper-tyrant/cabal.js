export const dens = [
  {
    name: "The Curd Works", boss: "Duke Gouda", time: 130, hp: 6, vats: 3, guards: 2,
    stone: 0x334561, glow: 0x52ffbc, trim: 0x137e81,
    tactic: "Step out of the charge lane. When Gouda hits the wall, smash him while he’s stunned."
  },
  {
    name: "Fondue Falls", boss: "Duchess Brie", time: 135, hp: 5, vats: 4, guards: 3,
    stone: 0x503750, glow: 0xff966e, trim: 0xc55565,
    tactic: "Watch the copies shuffle. Tap the rat with the tall mint diamond. Hitting a copy costs 5 seconds."
  },
  {
    name: "The Grand Vault", boss: "King Roquefort", time: 190, hp: 5, vats: 4, guards: 4,
    stone: 0x353062, glow: 0x89caff, trim: 0x7259bd,
    tactic: "Move into the marked dry lane before each pour. Dodge several waves, then smash the king."
  }
];
export const denLimit = 12;
const tau = Math.PI * 2;

// The factory is a raised island inside a flooded brick culvert.
export function buildDen(rank, add, buildings) {
  const { stone, trim, glow } = dens[rank];
  const black = 0x111227, iron = 0x24283f, brass = 0xe78b37;
  add("box", black, 0, -1.32, 0, 150, 0.5, 150);
  add("box", trim, 0, -0.82, 0, 39, 0.6, 39);
  add("box", black, 0, -0.54, 0, 26.1, 1.14, 26.1);
  for (let x = -12; x <= 12; x += 2) {
    for (let z = -12; z <= 12; z += 2) {
      const color = (x + z) % 4 ? stone : stone + 0x08090a;
      add("box", color, x, 0.06, z, 1.961, 0.16, 1.961);
    }
  }
  for (let wall = 0; wall < 4; wall++) {
    const yaw = wall * Math.PI / 2;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    function part(shape, color, x, y, z, w, h, d) {
      add(shape, color, cos * x + sin * z, y, cos * z - sin * x, w, h, d, yaw);
    }
    const back = wall === 2 || wall === 3;
    for (let i = -18; i <= 18; i += 3) {
      for (let row = 0; row < (back ? 8 : 2); row++) {
        part("box", row % 2 ? stone : iron, i + 1.5 * (row % 2), row - 0.39, 18.4, 2.94, 0.95, 1.5);
      }
      part("box", iron, i, 0.13, 12.93, 2.96, 0.22, 0.43);
      part("box", glow, i, 0.25, 12.93, 2.55, 0.036, 0.14);
      if (rank === 0 && Math.abs(i) <= 12) {
        part("box", 0xc85e37, i, 0.55, 12.96, 2.64, 0.64, 0.55);
        part("box", 0xffae48, i, 0.75, 12.64, 2.3, 0.2, 0.21);
      }
      if (i % 6 === 0) {
        part("box", black, i, back ? 2.7 : 0, 17.21, 1.09, back ? 8 : 1.55, 1.3);
        part("cylinder", brass, i, back ? 2.6 : 0, 16.47, 0.71, back ? 7.1 : 1.7, 0.71);
        part("cylinder", glow, i, back ? 4.3 : 0.59, 16.47, 0.88, 0.31, 0.88);
      }
      part("box", glow, i, -0.5, 14.68 + 0.61 * Math.sin(i * 21), 1.17, 0.03, 0.081);
    }
    if (!back) continue;
    for (const x of [-9, 3, 9]) {
      part("clockFace", trim, x, 2.63, 17.32, 4.8, 4.8, 0.9);
      part("clockFace", black, x, 2.63, 16.85, 4.15, 4.15, 0.18);
      for (let j = -2; j <= 2; j++) {
        part("box", stone, x + j * 0.77, 2.63, 16.694, 0.17, 4.13 - j * j * 0.34, 0.2);
      }
      for (const sign of [-1, 1]) part("ball", 0xff4055, x + sign * 0.36, 2.31, 16.72, 0.41, 0.29, 0.18);
    }
    if (rank === 1) {
      for (const x of [-7.3, 0, 7.3]) {
        part("round", brass, x, 2.32, 15.3, 2.13, 3.82, 0.48);
        part("round", 0xc35cd9, x, 2.36, 14.99, 1.79, 3.38, 0.28);
        part("box", 0xf9b4f6, x - 0.33, 2.38, 14.83, 0.12, 2.95, 0.065);
      }
    }
    if (rank === 2) {
      for (const x of [-8, 0, 8]) {
        part("cylinder", 0xbb893d, x, 2.43, 15.47, 1.9, 4.8, 1.9);
        part("box", black, x, 0.92, 14.19, 2.35, 1.48, 2.29);
        part("clockFace", 0xffa641, x, 1.02, 12.98, 1.26, 1.32, 0.18);
      }
    }
  }
  for (const [x, z] of [[-10, 0], [10, 0], [0, 10], [0, -10]]) {
    for (let j = -3; j <= 3; j++) add("box", black, x + j * 0.24, 0.146, z, 0.13, 0.008, 1.47);
  }
  // Vats sit outside the circular rat patrol lanes.
  const points = [[-5.9, 6.2], [5.9, -6.2], [-6.7, -6], [6.7, 6]];
  for (const [x, z] of points.slice(0, dens[rank].vats)) {
    const vat = { type: "vat", x, z, w: 3, d: 3, h: 3.25, color: 0xffbd26, hp: 1, parts: [] };
    buildings.push(vat);
    const place = (kind, color, dx, y, dz, w, h, d, yaw = 0) =>
      add(kind, color, x + dx, y, z + dz, w, h, d, yaw, vat);
    place("cylinder", black, 0, 0.47, 0, 3.22, 0.67, 3.22);
    place("cylinder", 0xa943e4, 0, 1.42, 0, 2.84, 1.83, 2.84);
    for (const y of [0.83, 2.36]) place("cylinder", 0xf8ad3b, 0, y, 0, 3.05, 0.24, 3.05);
    for (let i = 0; i < 10; i++) {
      const yaw = tau * i / 10;
      place("box", black, Math.sin(yaw) * 1.42, 1.57, Math.cos(yaw) * 1.42, 0.21, 1.38, 0.13, yaw);
    }
    place("cylinder", 0xffda24, 0, 2.47, 0, 2.81, 0.19, 2.81);
    place("round", 0xffaf16, 0, 2.97, 0, 1.69, 0.93, 1.29);
    for (const [dx, dz, size] of [[0.4, 0.22, 0.38], [-0.38, -0.26, 0.45], [-0.39, 0.39, 0.22]]) {
      place("cylinder", 0xb7651e, dx, 3.45, dz, size, 0.024, size);
    }
    place("clockFace", 0xbf6e18, 0.22, 3, 0.65, 0.36, 0.36, 0.04);
    for (const side of [-1, 1]) place("ball", 0xffed60, side, 2.6, -0.16, 0.48, 0.58, 0.48);
  }
}

export function patrol(rats, player, dt, fighting, caught) {
  for (const rat of rats) {
    const boss = rat.type === "boss";
    if (rat.hp <= 0 || rat.type === "decoy" || (boss && fighting)) continue;
    rat.cooldown = Math.max(0, rat.cooldown - dt);
    const close = Math.hypot(rat.x - player.x, rat.z - player.z) < 4;
    const speed = boss ? 0.41 : 0.79;
    rat.angle += rat.direction * speed * dt * (rat.cooldown > 0 ? 1.78 : 1);
    const radius = boss ? 4.7 + Math.sin(rat.angle * 3) * 0.49 : 2.85 + Math.sin(rat.angle * 2) * 1.46;
    rat.x = Math.sin(rat.angle) * radius;
    rat.z = Math.cos(rat.angle) * radius;
    rat.yaw = close ? Math.atan2(player.x - rat.x, player.z - rat.z) : rat.angle + rat.direction * Math.PI / 2;
    if (!boss && rat.cooldown <= 0 && Math.hypot(rat.x - player.x, rat.z - player.z) < 1.65) {
      rat.cooldown = 4;
      caught(rat);
    }
  }
}
