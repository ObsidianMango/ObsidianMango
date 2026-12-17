const pierCenters = [-24, 0, 24];
const coast = { x: 0, z: 11.9, w: 66.2, d: 41.8 };
const piers = pierCenters.map(x => ({ x, z: -20.15, w: 15.75, d: 25.7 }));
const bridges = [-12, 12].map(x => ({ x, z: -24.2, w: 12.8, d: 5.8 }));
const harbor = [coast, ...piers, ...bridges];
const footClearance = 0.43;
const tau = Math.PI * 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

const banks = harbor.map(({ x, z, w, d }) => ({
  left: x - w / 2 + footClearance, right: x + w / 2 - footClearance,
  top: z - d / 2 + footClearance, bottom: z + d / 2 - footClearance
}));

export function harborWalkable(x, z) {
  return banks.some(b => x >= b.left && x <= b.right && z >= b.top && z <= b.bottom);
}

export function nearestHarborGround(x, z) {
  if (harborWalkable(x, z)) return { x, z };
  let best = Infinity, point;
  for (const b of banks) {
    const px = clamp(x, b.left + 0.17, b.right - 0.17);
    const pz = clamp(z, b.top + 0.17, b.bottom - 0.17);
    const distance = Math.hypot(x - px, z - pz);
    if (distance < best) {
      best = distance;
      point = { x: px, z: pz };
    }
  }
  return point;
}

function axisInterval(start, delta, low, high) {
  if (Math.abs(delta) < 0.0001) return start >= low && start <= high ? [0, 1] : null;
  const a = (low - start) / delta, b = (high - start) / delta;
  return delta > 0 ? [a, b] : [b, a];
}

// Every part of the segment must lie in the union of the usable decks.
function crossedOnLand(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const spans = [];
  for (const b of banks) {
    const x = axisInterval(from.x, dx, b.left, b.right);
    const z = axisInterval(from.z, dz, b.top, b.bottom);
    if (!x || !z) continue;
    const start = Math.max(0, x[0], z[0]), end = Math.min(1, x[1], z[1]);
    if (start <= end) spans.push([start, end]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let covered = 0;
  for (const [start, end] of spans) {
    if (start > covered + 0.00001) return false;
    covered = Math.max(covered, end);
    if (covered >= 0.99999) return true;
  }
  return false;
}

const junctions = [];
for (const [i, a] of banks.entries()) {
  for (const b of banks.slice(i + 1)) {
    const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
    if (left < right && top < bottom) junctions.push({ x: (left + right) / 2, z: (top + bottom) / 2 });
  }
}
const distanceBetween = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const connections = junctions.map(a => junctions.map(b => crossedOnLand(a, b) ? distanceBetween(a, b) : Infinity));

export function harborRoute(from, to) {
  if (crossedOnLand(from, to)) return null;
  const distances = junctions.map(node => crossedOnLand(from, node) ? distanceBetween(from, node) : Infinity);
  const firstSteps = junctions.slice();
  const visited = new Set();
  let best = Infinity, direction = null;
  while (visited.size < junctions.length) {
    let node = -1, cost = Infinity;
    for (const [i, distance] of distances.entries()) {
      if (!visited.has(i) && distance < cost) {
        node = i;
        cost = distance;
      }
    }
    if (node < 0 || cost >= best) break;
    visited.add(node);
    if (crossedOnLand(junctions[node], to)) {
      const total = cost + distanceBetween(junctions[node], to);
      if (total < best) {
        best = total;
        direction = firstSteps[node];
      }
    }
    for (const [i, span] of connections[node].entries()) {
      if (cost + span < distances[i]) {
        distances[i] = cost + span;
        firstSteps[i] = firstSteps[node];
      }
    }
  }
  return direction;
}

const garden = (x, z) => Math.abs(x) === 2 && Math.abs(z) === 2;
const market = (x, z) => Math.abs(x) === 1 && Math.abs(z) === 1;

function town(district, { add, building, tree, rng, between }) {
  for (let ix = -3; ix <= 3; ix++) {
    for (let iz = -3; iz <= 3; iz++) {
      const x = ix * 9.5, z = iz * 9.5;
      const plaza = ix === 0 && iz === 0;
      const park = garden(ix, iz);
      add("box", district.wall, x, 0.045, z, 7.86, 0.12, 7.86);
      add("box", plaza || park ? district.parks : district.trim, x, 0.106, z, 7.68, 0.082, 7.68);
      for (const sign of [-1, 1]) {
        add("box", 0xe9d399, x + sign * 3.7, 0.149, z, 0.05, 0.015, 6.6);
        add("box", 0xe9d399, x, 0.149, z + sign * 3.7, 6.6, 0.015, 0.05);
      }
      for (let mark = -2.7; mark <= 2.7; mark += 1.8) {
        add("box", 0xf0ceb7, x + mark, 0.006, z + 4.75, 0.55, 0.017, 0.065);
        add("box", 0xf0ceb7, x + 4.75, 0.006, z + mark, 0.065, 0.017, 0.55);
      }
      if (plaza) {
        building(-2.98, 2.87, "house", district.colors[0]);
        building(2.05, -2, "house", district.colors[1]);
        tree(1.23, -3.46, 0.86);
      } else if (park) {
        add("box", district.trim, x, 0.15, z, 6.7, 0.03, 1.02);
        add("box", district.trim, x, 0.15, z, 1.02, 0.03, 6.7);
        for (const sign of [-1, 1]) {
          tree(x + sign * 2.3, z + 2.2, 1.18);
          tree(x + sign * 2.3, z - 2.2, 1.02);
        }
      } else if (market(ix, iz)) {
        for (const side of [-1, 1]) {
          for (const row of [-1, 1]) {
            const landmark = ix === 1 && iz === 1 && side === 1 && row === 1;
            building(x + side * 1.92, z + row * 1.89, landmark ? "landmark" : row > 0 && side < 0 ? "clock" : "house");
          }
        }
      } else {
        const outer = Math.abs(ix) === 3 || Math.abs(iz) === 3;
        for (const side of [-1, 1]) {
          const choice = rng();
          let type = choice < 0.12 ? "clock" : choice < 0.38 && !outer ? "tower" : "house";
          if (ix === 0 && iz === -1 && side === -1) type = "landmark";
          building(x + side * 1.77, z + between(-0.89, 0.89), type);
        }
        tree(x + between(-2.6, 2.6), z + 2.52, between(0.74, 1.1));
        add("cylinder", 0x526175, x + 3.17, 0.85, z - 2.85, 0.09, 1.48, 0.09);
        add("ball", 0xffe7b3, x + 3.17, 1.6, z - 2.85, 0.31, 0.3, 0.31);
      }
    }
  }
  return [[2.89, 1.16], [-4.74, -5], [5.1, 10], [13.9, -13], [-15, 4.8], [-18.5, -19], [5, -23], [23, 0], [-4.7, 22]];
}

const promenade = z => 5.6 * Math.sin(z / 10.4);
const openPlazas = [-12.6, 12.6];

function boardwalk(district, { add, building, tree, rng }) {
  add("box", 0x83c9db, 0, -0.39, 0, 160, 0.46, 160);
  add("round", 0xe8b27b, 0, -0.09, 0, 68.4, 0.28, 67.9);
  add("box", 0xffda9e, 0, 0.055, 0, 66.4, 0.15, 66.4);
  for (let z = -32.7; z <= 33; z += 0.61) {
    const x = promenade(z);
    const yaw = Math.atan2(promenade(z + 0.3) - promenade(z - 0.3), 0.6);
    add("box", Math.round(z / 0.61) % 3 ? 0xe3ae72 : 0xedc78e, x, 0.14, z, 6.4, 0.075, 0.60, yaw);
    for (const side of [-1, 1]) {
      add("box", 0xffefd1, x + side * 3.12 * Math.cos(yaw), 0.185, z - side * 3.12 * Math.sin(yaw),
        0.16, 0.016, 0.62, yaw);
    }
  }
  for (const z of openPlazas) {
    const x = promenade(z);
    add("cylinder", 0xfaf1be, x, 0.18, z, 9.4, 0.12, 9.4);
    add("cylinder", 0xf39b9c, x, 0.247, z, 8.5, 0.024, 8.5);
    add("cylinder", 0xffebb9, x, 0.261, z, 7.6, 0.018, 7.6);
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16;
      add("box", i % 2 ? 0xff97ac : 0xfdca80, x + Math.sin(a) * 3.41, 0.279, z + Math.cos(a) * 3.41,
        0.66, 0.014, 0.48, a);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const z = (i - 7) * 4.25;
      const nearCourt = openPlazas.some(center => Math.abs(center - z) < 3);
      const offset = nearCourt ? 6.1 : 4.5;
      const type = nearCourt && (i === 4 || i === 10) ? "landmark" : i % 5 === 2 ? "clock" : "house";
      building(promenade(z) + side * offset, z, type);
    }
    for (let court = -2; court <= 2; court++) {
      const cz = court * 12;
      const cx = promenade(cz) + side * 13.5;
      add("round", district.wall, cx, 0.15, cz, 10.4, 0.11, 9.7);
      add("round", court % 2 ? 0xf9c8b8 : 0xf8e5be, cx, 0.215, cz, 9.7, 0.058, 9.05);
      tree(cx + side * 0.35, cz, 1.34);
      for (const row of [-1, 1]) {
        for (const dx of [10.65, 16.3]) {
          const z = cz + row * 2.49;
          building(promenade(cz) + side * dx, z, rng() < 0.24 ? "tower" : "house");
        }
      }
    }
    for (let i = 0; i < 14; i++) {
      const z = (i - 6.5) * 4.45;
      const x = promenade(z) * 0.36 + side * (26.95 + 0.56 * Math.sin(i * 1.7));
      building(x, z, i % 5 === 1 ? "clock" : "house");
      if (i % 2 === 0) {
        add("cylinder", 0x6e6078, side * 31.31, 0.66, z - 1.72, 0.12, 1.29, 0.12);
        add("cone", i % 4 === 0 ? 0xff6d96 : 0x74dcc7, side * 31.31, 1.42, z - 1.72, 1.39, 0.38, 1.39);
      }
    }
  }
  return [[-2.45, 1.72], [1.4, -6.2], [-4.6, -14.0], [6.05, 13.15], [18.2, -4.8], [21.4, 17.4],
    [-18.9, 6.0], [19.1, -20.4], [-23.6, 15.2]];
}

function dockyard(district, { add, building, rng }) {
  add("box", 0x2686a5, 0, -0.45, 0, 169, 0.3, 169);
  for (const { x, z, w, d } of harbor) {
    add("box", 0x47586a, x, -0.08, z, w, 0.35, d);
    const bridge = z < -23;
    add("box", bridge ? 0xbe883f : district.road, x, bridge ? 0.14 : 0.127, z, w - 0.05, 0.064, d - 0.05);
  }
  for (const x of pierCenters) {
    for (const side of [-1, 1]) {
      for (let z = -32; z <= -9.4; z += 1.14) {
        if (Math.abs(z - bridges[0].z) < 3.15 && (x === 0 || x * side < 0)) continue;
        add("box", Math.round(z / 1.14) % 2 ? 0xffc65c : 0x304457, x + side * 7.46, 0.205, z, 0.48, 0.12, 1.09);
      }
    }
    for (const z of [-29.65, -19.24, -14.4, -10.25]) {
      for (const side of [-1, 1]) {
        const landmark = z < -29 && ((x === -24 && side < 0) || (x === 24 && side > 0));
        building(x + side * 4.25, z, landmark ? "landmark" : rng() < 0.35 ? "tower" : "house");
      }
    }
    for (let z = -31.8; z < -10; z += 1.85) add("box", 0xe6ba73, x, 0.176, z, 0.11, 0.013, 0.8);
  }
  for (const bridge of bridges) {
    for (let x = bridge.x - 5.7; x <= bridge.x + 5.7; x += 0.62) {
      add("box", 0xd09d58, x, 0.176, bridge.z, 0.54, 0.035, bridge.d - 0.24);
    }
    for (const side of [-1, 1]) add("box", 0xffcb71, bridge.x, 0.208, bridge.z + side * 2.74, bridge.w, 0.12, 0.17);
  }
  const rows = [-5.8, -0.45, 6.5, 12.0, 22.1, 27.8];
  for (const [i, z] of rows.entries()) {
    for (const side of [-1, 1]) {
      for (const [col, offset] of [6.2, 10.7, 15.2, 19.6, 24.13, 28.8].entries()) {
        const x = side * offset;
        const type = (col + i * 2) % 8 === 2 ? "clock" : ((col + i) % 3 === 0 ? "tower" : "house");
        building(x, z, type);
      }
    }
  }
  building(-3.12, 2.53, "house", district.colors[0]);
  building(3.18, -2.98, "house", district.colors[1]);
  for (let z = -8; z <= 32; z += 2.35) {
    for (const side of [-1, 1]) add("box", 0xeabd78, side * 2.23, 0.172, z, 0.12, 0.019, 1.08);
  }
  for (const side of [-1, 1]) {
    for (const z of [15.1, 18.75]) {
      for (let x = 5.8; x < 31; x += 4.05) {
        add("box", 0x617e91, side * x, 0.16, z, 2.91, 0.035, 2.62);
        add("box", 0xf8c47b, side * x, 0.186, z - 1.37, 2.89, 0.015, 0.085);
      }
    }
    const craneX = side * 21.5;
    for (const leg of [-1, 1]) {
      const x = craneX + leg * 3.45;
      add("box", 0xc08143, x, 0.34, 17.38, 0.93, 0.28, 0.91);
      add("box", 0xf3ae58, x, 4.26, 17.38, 0.39, 8.11, 0.49);
      add("box", 0x7d8f97, x, 4.15, 17.38, 0.52, 0.13, 0.61);
    }
    add("box", 0xeaae54, craneX, 8.31, 17.38, 8.38, 0.48, 0.62);
    add("box", 0x5c7589, craneX - side * 0.93, 8.04, 17.38, 1.12, 0.34, 0.83);
    for (const cable of [-1, 1]) {
      add("box", 0x344758, craneX - side * 0.93 + cable * 0.59, 7.38, 17.38, 0.045, 1.35, 0.045);
    }
    add("round", side > 0 ? 0xe57868 : 0x62a8a8, craneX - side * 0.93, 6.33, 17.38, 2.28, 1.02, 1.04);
    for (let rib = -2; rib <= 2; rib++) {
      add("box", 0xf3d6a9, craneX - side * 0.93 + rib * 0.34, 6.33, 17.91, 0.065, 0.8, 0.047);
    }
    for (const z of [-29.6, -16.1]) {
      add("round", 0xf1a64d, side * 12, -0.06, z, 3.9, 0.5, 5.5);
      add("round", 0xefd59e, side * 12, 0.23, z - 0.24, 3.12, 0.21, 4.49);
      add("round", 0x53899d, side * 12, 0.72, z - 0.9, 2.14, 0.83, 1.57);
      add("box", 0x2a5467, side * 12, 0.83, z - 0.10, 1.6, 0.26, 0.06);
    }
    for (let i = 0; i < 26; i++) {
      const z = -31 + i * 0.82;
      add("box", i % 3 === 0 ? 0x79c8cc : 0x479cba, side * (12.1 + Math.sin(i * 4.1) * 2.5),
        -0.289, z, 0.77 + Math.sin(i * 1.4) * 0.22, 0.015, 0.18);
    }
  }
  return [[1.95, 1.48], [-0.43, -16.73], [0.38, 16.72], [-14.0, 16.81], [23.0, 17.07],
    [-23.78, -20.54], [23.69, -18.62], [-0.48, 30.14], [24.2, -28.24]];
}

const builders = { button: town, sundae: boardwalk, gear: dockyard };
export function layOutDistrict(district, drawing) {
  return builders[district.landmark](district, drawing);
}

export function chartSurface(context, kind) {
  if (kind === "gear") {
    context.fillStyle = "#10546b";
    context.fillRect(-33, -33, 66, 66);
    for (const deck of harbor) {
      context.fillStyle = deck.z < -23 ? "#e9ad65" : "#355573";
      context.fillRect(deck.x - deck.w / 2, deck.z - deck.d / 2, deck.w, deck.d);
    }
  } else if (kind === "sundae") {
    context.fillStyle = "#50466a";
    context.fillRect(-33, -33, 66, 66);
    context.beginPath();
    context.moveTo(promenade(-33), -33);
    for (let z = -32; z <= 33; z += 1) context.lineTo(promenade(z), z);
    context.strokeStyle = "#d5ad75";
    context.lineWidth = 6.3;
    context.stroke();
  } else {
    for (const x of [-19, 19]) {
      for (const z of [-19, 19]) {
        context.fillStyle = "#3a8372";
        context.fillRect(x - 3.84, z - 3.84, 7.68, 7.68);
      }
    }
  }
}
