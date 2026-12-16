// Bake the painted pieces on each moving joint into one mesh per joint.
export function toyWorkshop(T, shapes) {
  const halfPi = Math.PI / 2;
  const ink = 0x10182b, midnight = 0x233350, steel = 0x506879, enamel = 0x226679;
  const red = 0xed3444, maroon = 0x902032, trim = 0xffbd3a, brass = 0xb95823;
  const white = 0xfff5d7, black = 0x0b1120, skin = 0xffcc8f;
  const finish = new T.MeshPhongMaterial({ vertexColors: true, shininess: 35, specular: 0x454045 });
  const disc = new T.CylinderGeometry(0.5, 0.5, 1, 32);
  const ball = new T.SphereGeometry(0.5, 24, 14);
  const ring = new T.TorusGeometry(0.43, 0.07, 8, 32);
  const bell = new T.CylinderGeometry(0.5, 0.4, 1, 36);
  const parts = [];
  const transform = new T.Object3D();
  const tint = new T.Color();
  function paint(geometry, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    const block = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    block.applyMatrix4(transform.matrix);
    parts.push({ block, color });
  }
  function pipe(path, radius, color) {
    const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)));
    const tube = new T.TubeGeometry(curve, 20, radius, 7, false);
    paint(tube, color, 0, 0, 0, 1, 1, 1);
    tube.dispose();
  }
  function joint(parent, x = 0, y = 0, z = 0) {
    const count = parts.reduce((sum, p) => sum + p.block.attributes.position.count, 0);
    const vertices = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    let start = 0;
    for (const { block, color } of parts) {
      const { position, normal } = block.attributes;
      vertices.set(position.array, start);
      normals.set(normal.array, start);
      tint.setHex(color);
      for (let i = 0; i < position.count; i++) {
        tint.toArray(colors, start);
        start += 3;
      }
      block.dispose();
    }
    parts.length = 0;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(vertices, 3));
    geometry.setAttribute("normal", new T.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    const piece = new T.Mesh(geometry, finish);
    piece.position.set(x, y, z);
    piece.receiveShadow = true;
    piece.castShadow = true;
    parent.add(piece);
    return piece;
  }
  function cog(x, y, z, size) {
    for (let i = 0; i < 4; i++) {
      paint(shapes.box, trim, x, y, z, size, size * 0.19, 0.065, 0, 0, i * Math.PI / 4);
    }
    paint(disc, trim, x, y, z, size * 0.79, 0.1, size * 0.79, halfPi);
    paint(disc, maroon, x, y, z + 0.058, size * 0.42, 0.04, size * 0.42, halfPi);
  }

  function flexibleSpring(parent) {
    const turns = 5.5;
    const segments = 104, sides = 6;
    const coil = new T.Curve();
    coil.getPoint = (u, point = new T.Vector3()) => {
      const angle = u * turns * Math.PI * 2;
      return point.set(Math.cos(angle) * 0.29, Math.sin(angle) * 0.29, u);
    };
    const geometry = new T.TubeGeometry(coil, segments, 0.053, sides, false);
    const { position, normal } = geometry.attributes;
    const originalPosition = position.array.slice();
    const originalNormal = normal.array.slice();
    position.setUsage(T.DynamicDrawUsage);
    normal.setUsage(T.DynamicDrawUsage);
    const anchor = new T.Vector3(0, 1.45, 1.14);
    const mesh = new T.Mesh(geometry, new T.MeshPhongMaterial({ color: 0xffbf36, shininess: 72 }));
    mesh.position.copy(anchor);
    mesh.frustumCulled = false;
    parent.add(mesh);
    const a = new T.Vector3();
    const b = new T.Vector3();
    const center = new T.Vector3();
    const forward = new T.Vector3();
    const right = new T.Vector3();
    const up = new T.Vector3();
    const tip = new T.Vector3();

    function bend(x, y, z, bow) {
      a.set(x * 0.12, 0.09, z * 0.32);
      b.set(x * 0.55 + bow, y * 0.72 - 0.25, z * 0.73);
      tip.set(x, y, z);
      for (let row = 0; row <= segments; row++) {
        const u = row / segments;
        const v = 1 - u;
        center.copy(a).multiplyScalar(3 * v * v * u)
          .addScaledVector(b, 3 * v * u * u).addScaledVector(tip, u * u * u);
        forward.copy(a).multiplyScalar(v * v - 2 * v * u)
          .addScaledVector(b, 2 * v * u - u * u).addScaledVector(tip, u * u).normalize();
        right.set(forward.z, 0, -forward.x).normalize();
        up.crossVectors(forward, right);
        for (let j = 0; j <= sides; j++) {
          const index = row * (sides + 1) + j, start = index * 3;
          const px = originalPosition[start], py = originalPosition[start + 1], pz = originalPosition[start + 2] - u;
          position.setXYZ(index, center.x + px * right.x + py * up.x + pz * forward.x,
            center.y + py * up.y + pz * forward.y, center.z + px * right.z + py * up.z + pz * forward.z);
          const nx = originalNormal[start], ny = originalNormal[start + 1], nz = originalNormal[start + 2];
          normal.setXYZ(index, nx * right.x + ny * up.x + nz * forward.x,
            ny * up.y + nz * forward.y, nx * right.z + ny * up.z + nz * forward.z);
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
      tip.add(anchor);
    }
    return { bend, tip, forward };
  }

  function buildBaron(scene) {
    const mech = new T.Group();
    scene.add(mech);
    const sides = [-1, 1];
    const { round, box, cylinder } = shapes;
    paint(round, ink, 0, 1.36, 0, 1.85, 0.62, 1.4);
    paint(round, enamel, 0, 2.22, 0, 2.22, 1.47, 1.56);
    paint(round, midnight, 0, 2.9, 0, 1.77, 0.27, 1.5);
    paint(round, ink, 0, 1.66, 0, 2.29, 0.37, 1.63);
    paint(round, brass, 0, 1.5, 0, 2.12, 0.11, 1.6);
    paint(round, red, 0, 2.39, 0.79, 0.27, 0.79, 0.14);
    paint(round, maroon, 0, 2, -0.78, 2.16, 1.98, 0.22, 0.16);
    paint(round, red, 0, 2.87, -0.67, 2.34, 0.31, 0.5);
    for (const s of sides) {
      paint(round, midnight, s * 0.38, 2.44, 0.78, 0.46, 1.07, 0.16, 0, 0, -s * 0.48);
      paint(round, trim, s * 0.22, 2.45, 0.87, 0.045, 0.89, 0.045, 0, 0, -s * 0.48);
      for (let k = 0; k < 3; k++) {
        paint(shapes.ball, trim, s * 0.78, 1.98 + k * 0.31, 0.79, 0.14, 0.14, 0.12);
      }
      paint(round, red, s * 0.64, 2.05, -0.9, 0.55, 1.72, 0.12, 0.16);
    }
    pipe([[0.98, 2.69, 0.68], [0.88, 2.26, 0.95], [0.57, 2.22, 0.94], [0.42, 2.55, 0.93]], 0.041, trim);
    for (let k = 0; k < 3; k++) {
      paint(box, [red, white, trim][k], -0.83 + k * 0.13, 2.58, 0.88, 0.12, 0.23, 0.08);
    }
    paint(disc, trim, -0.7, 2.4, 0.9, 0.28, 0.09, 0.28, halfPi);
    paint(disc, brass, 0, 1.45, 0.91, 1.07, 0.29, 1.07, halfPi);
    paint(disc, trim, 0, 1.45, 1.055, 0.98, 0.12, 0.98, halfPi);
    paint(disc, black, 0, 1.45, 1.13, 0.82, 0.13, 0.82, halfPi);
    const body = joint(mech);
    const arms = [], legs = [];
    for (const s of sides) {
      paint(cylinder, midnight, 0, -0.23, 0, 0.74, 0.89, 0.74);
      paint(cylinder, brass, 0, -0.31, 0, 0.83, 0.16, 0.83);
      paint(round, ink, 0, -0.68, 0.16, 0.99, 0.58, 1.44);
      paint(round, steel, 0, -0.73, 0.58, 0.96, 0.29, 0.68);
      paint(round, black, 0, -0.98, 0.15, 1.06, 0.17, 1.51);
      paint(ring, trim, 0, -0.34, 0.407, 0.38, 0.38, 0.45);
      legs.push(joint(mech, s * 0.61, 1.08, 0));

      paint(ball, midnight, 0, -0.04, 0, 0.96, 1.04, 1.03);
      paint(round, brass, 0, 0.16, 0, 0.96, 0.27, 1.11);
      paint(round, trim, 0, 0.28, 0, 0.98, 0.2, 1.13);
      paint(round, red, 0, 0.34, 0, 0.72, 0.11, 0.88);
      for (let k = -2; k <= 2; k++) {
        paint(cylinder, trim, k * 0.17, 0.06, 0.51, 0.105, 0.31, 0.105);
      }
      paint(cylinder, enamel, 0, -0.66, 0.04, 0.72, 0.96, 0.72, -0.18);
      paint(cylinder, trim, 0, -0.87, 0.11, 0.8, 0.13, 0.8, -0.18);
      paint(round, black, 0, -1.22, 0.22, 0.8, 0.59, 0.86);
      for (let k = -1; k <= 1; k++) paint(round, midnight, k * 0.224, -1.23, 0.56, 0.196, 0.45, 0.3);
      paint(ball, ink, -s * 0.39, -1.14, 0.38, 0.32, 0.42, 0.44);
      arms.push(joint(body, s * 1.38, 2.66, 0));
    }

    // Porcelain faceplate and wind-up ears.
    paint(round, midnight, 0, 0, 0, 1.99, 1.57, 1.65);
    paint(round, skin, 0, -0.03, 0.54, 1.87, 1.41, 0.77);
    paint(round, ink, 0, -0.51, 0.93, 0.67, 0.22, 0.1);
    for (let i = -2; i <= 2; i++) paint(box, white, i * 0.109, -0.51, 0.986, 0.088, 0.114, 0.038);
    for (const s of sides) {
      paint(disc, brass, s * 1.02, -0.03, 0.06, 0.76, 0.24, 0.76, 0, 0, halfPi);
      paint(disc, trim, s * 1.15, -0.03, 0.06, 0.51, 0.06, 0.51, 0, 0, halfPi);
      paint(disc, ink, s * 1.2, -0.03, 0.06, 0.28, 0.05, 0.28, 0, 0, halfPi);
      paint(ball, 0xf68e6c, s * 0.67, -0.21, 0.93, 0.44, 0.26, 0.12);
      paint(ball, white, s * 0.42, 0.095, 0.92, 0.51, 0.5, 0.19);
      paint(ball, black, s * 0.36, 0.08, 1.02, 0.17, 0.256, 0.09);
      paint(shapes.ball, white, s * 0.36 - 0.034, 0.13, 1.074, 0.056, 0.068, 0.034);
    }
    paint(ball, 0xf18b58, 0, -0.11, 1.09, 0.4, 0.46, 0.52);
    paint(ring, trim, 0.421, 0.065, 1.09, 0.75, 0.75, 0.59);
    pipe([[0.73, -0.05, 1.11], [0.9, -0.45, 0.98], [1.06, -0.6, 0.46], [1.1, -0.33, 0.16]], 0.024, brass);

    // The crooked cap carries the wind-up workshop's cog.
    paint(disc, ink, 0, 0.71, 0, 2.26, 0.48, 2.08);
    paint(ball, black, 0, 0.574, 0.78, 2.3, 0.19, 1.41, 0.045);
    paint(disc, trim, 0, 0.78, 0, 2.31, 0.087, 2.13);
    paint(bell, enamel, 0, 1.02, -0.05, 2.8, 0.57, 2.43, -0.11, 0, -0.048);
    paint(disc, red, 0, 1.29, -0.075, 2.84, 0.092, 2.47, -0.11, 0, -0.048);
    paint(ball, midnight, 0, 1.31, -0.08, 2.74, 0.42, 2.38, -0.11, 0, -0.048);
    paint(disc, maroon, 0, 1.15, 1.13, 0.68, 0.14, 0.68, halfPi);
    cog(0, 1.15, 1.22, 0.54);
    const head = joint(body, 0, 3.86, 0.035);

    const whiskers = [], brows = [];
    for (const s of sides) {
      paint(round, ink, 0, 0, 0, 0.695, 0.178, 0.156, 0, 0, s * 0.32);
      brows.push(joint(head, s * 0.41, 0.325, 1.12));
      paint(ball, ink, s * 0.32, 0, 0, 0.81, 0.339, 0.24, 0, 0, -s * 0.13);
      pipe([[s * 0.21, 0, 0], [s * 0.56, -0.087, 0], [s * 0.88, -0.04, 0.04],
        [s * 0.968, 0.155, 0.1], [s * 0.863, 0.23, 0.11], [s * 0.79, 0.15, 0.1]], 0.079, ink);
      whiskers.push(joint(head, s * 0.042, -0.265, 1.121));
    }

    paint(disc, brass, 0, 0, 0, 0.51, 0.64, 0.51, halfPi);
    for (const s of sides) paint(ring, trim, s * 0.39, 0, -0.33, 0.9, 0.9, 1.4);
    paint(round, trim, 0, 0, -0.35, 0.44, 0.29, 0.16);
    const key = joint(body, 0, 2.19, -1.19);
    const spring = flexibleSpring(body);
    paint(disc, maroon, 0, 0, 0, 1.03, 0.5, 1.03, halfPi);
    paint(disc, white, 0, 0, -0.1, 1.052, 0.16, 1.052, halfPi);
    paint(ball, red, 0, 0.084, 0.55, 1.43, 1.33, 1.35);
    paint(ball, red, 0.516, -0.19, 0.44, 0.64, 0.7, 0.9, 0.28, -0.4);
    paint(ball, 0xff8b78, -0.29, 0.53, 0.85, 0.3, 0.17, 0.27);
    const glove = joint(body, 0, 1.45, 1.62);
    const gloveAxis = new T.Vector3(0, 0, 1);
    const wobble = new T.Vector3();
    const velocity = new T.Vector3();
    const rest = new T.Vector3();
    const force = new T.Vector3();
    const contactCenter = new T.Vector3();
    let lastHit = 0, wasMenu = true;

    function pose(player, elapsed, menu, motion, deckHeight, dt) {
      const speed = motion ? Math.min(player.speed / 8, 1) : 0;
      const t = motion ? elapsed : 0;
      const ext = player.extension;
      const stomp = Math.sin(player.walk);
      mech.position.set(player.x, 0.15 + deckHeight, player.z);
      mech.rotation.y = menu ? 0.03 + 0.075 * Math.sin(t * 0.79) : player.visualAngle;
      body.position.y = Math.sin(t * 3.3) * 0.046 + Math.abs(stomp) * speed * 0.135;
      body.rotation.set(-0.08 * ext, 0, 0.057 * speed * stomp);
      head.rotation.set(menu ? -0.046 : -0.17, menu ? 0.22 + 0.12 * Math.sin(t * 1.4) : 0, Math.sin(t * 2) * 0.054);
      key.rotation.z = -player.walk * 0.71 + t * (player.charged ? 5.2 : 0.61);
      for (let i = 0; i < 2; i++) {
        const s = sides[i];
        const swing = s * stomp * speed;
        legs[i].rotation.x = swing * 0.67;
        legs[i].position.y = 1.08 + Math.max(0, swing) * 0.19;
        arms[i].rotation.x = -swing * 0.67 - 0.33 * ext - (menu && i === 1 ? 0.93 + Math.sin(t * 3) * 0.09 : 0.08);
        arms[i].rotation.z = s * (0.21 + 0.27 * ext);
        whiskers[i].rotation.z = s * (Math.sin(t * 4.5) * 0.08 + ext * 0.29);
        brows[i].position.y = 0.325 - ext * 0.064 + (i === 1 ? Math.max(0, Math.cos(t * 2.1)) * 0.09 : 0);
      }
      if (menu !== wasMenu || player.hitId < lastHit || !motion) {
        wobble.set(0, 0, 0);
        velocity.set(0, 0, 0);
      }
      if (motion && player.hitId > lastHit) {
        velocity.x += player.whipSide * (player.heavy ? 15.1 : 11.7);
        velocity.y -= player.heavy ? 8.0 : 6.1;
        velocity.z += 3.6;
      }
      wasMenu = menu;
      lastHit = player.hitId;
      if (motion && dt > 0) {
        const turn = Math.sin(player.angle - player.visualAngle);
        rest.set(menu ? Math.sin(t * 2.4) * 0.69 : -(1.53 + player.turnFlex * 0.69) * turn + 0.72 * speed * stomp,
          menu ? Math.cos(t * 3.6) * 0.15 : 0.24 * speed * Math.sin(player.walk * 2.12),
          0.12 * speed * stomp);
        const steps = Math.ceil(dt / 0.009);
        for (let i = 0; i < steps; i++) {
          force.subVectors(rest, wobble).multiplyScalar(116).addScaledVector(velocity, -4.35);
          velocity.addScaledVector(force, dt / steps);
          wobble.addScaledVector(velocity, dt / steps);
        }
      }
      const arc = motion ? player.whipArc : 0;
      const braced = 1 - Math.max(0, ext) ** 2;
      const length = (menu ? 1.02 : 1.23) + 0.68 * player.turnFlex
        + ext * (player.heavy ? 2.66 : 2.03) + wobble.z * braced;
      const sway = Math.min(3.55, Math.max(-3.55, arc + wobble.x * braced));
      spring.bend(sway, Math.max(-0.67, -0.33 + 0.42 * ext + wobble.y * braced),
        Math.max(0.58, length), arc * 0.29 - wobble.x * 0.36);
      glove.position.copy(spring.tip);
      glove.quaternion.setFromUnitVectors(gloveAxis, spring.forward);
      glove.rotateZ(-0.35 + arc * 0.24 + wobble.x * 0.31);
      glove.scale.setScalar(1 + Math.max(0, ext) * (player.heavy ? 0.71 : 0.16));
    }
    let castsShadow = true;
    function animate(player, elapsed, menu, motion, deckHeight, dt, sample) {
      if (menu !== castsShadow) {
        castsShadow = menu;
        mech.traverse(part => { part.castShadow = menu; });
      }
      pose(player, elapsed, menu, motion, deckHeight, dt);
      if (sample) return glove.localToWorld(contactCenter.set(0, 0.084, 0.55));
    }
    function deflect(x, z) {
      velocity.x += x;
      velocity.y += 1.8;
      velocity.z += z;
    }
    return { animate, deflect };
  }

  function buildDuck(parent) {
    const orange = 0xff732a, lemon = 0xffd62b;
    paint(ball, lemon, 0, 0, -0.08, 1.51, 1.21, 1.87);
    paint(ball, lemon, 0, 0.65, 0.43, 1.32, 1.34, 1.31);
    paint(ball, orange, 0, 0.5, 1.037, 0.84, 0.25, 0.67);
    paint(ball, 0xde4a1a, 0, 0.397, 1.05, 0.68, 0.183, 0.55);
    paint(ball, lemon, 0, 0.27, -0.8, 0.54, 0.51, 0.97, 0.6);
    for (const s of [-1, 1]) {
      paint(ball, ink, s * 0.375, 0.784, 0.933, 0.166, 0.228, 0.137);
      paint(shapes.ball, white, s * 0.366, 0.827, 0.99, 0.069, 0.076, 0.056);
      paint(ball, 0xffad16, s * 0.675, 0, -0.14, 0.32, 0.61, 1.11, 0.27);
    }
    return joint(parent);
  }
  function buildRat(parent, rank, { copy = false, bowler = false } = {}) {
    const royal = rank >= 0;
    const coat = royal ? [0xb94b2a, 0xa225c1, 0x2853a1][rank] : bowler ? 0x181e2a : 0x413466;
    const fur = royal ? [0x73688e, 0xb48d81, 0x47475f][rank] : 0x94889f;
    const pink = 0xff829f;
    const { round, cone, box } = shapes;
    pipe([[0, 0.61, -0.4], [0.27, 0.31, -1.27], [1.04, 0.18, -1.44],
      [1.55, 0.24, -1.04], [1.71, 0.55, -0.49]], 0.087, pink);
    paint(ball, coat, 0, 0.89, 0, 1.78, 1.62, 1.51);
    paint(ball, bowler ? 0x191c29 : maroon, 0, 0.76, -0.47, 1.94, 1.32, 1.08);
    paint(disc, royal ? trim : ink, 0, 1.14, 0, 1.78, 0.18, 1.54);
    if (!bowler) paint(shapes.gem, royal ? 0x6affbb : red, 0, 1.12, 0.81, 0.51, 0.58, 0.32);
    paint(ball, fur, 0, 1.89, 0.12, 2.06, 1.67, 1.66);
    paint(ball, ink, 0, 1.95, 0.69, 1.95, 0.79, 0.79);
    for (const side of [-1, 1]) {
      paint(ball, fur, side * 0.97, 2.41, -0.07, 0.96, 1.03, 0.52, 0, side * 0.21);
      paint(ball, pink, side * 0.99, 2.434, 0.083, 0.69, 0.73, 0.38, 0, side * 0.21);
      paint(ball, 0xffed9c, side * 0.46, 1.97, 1.02, 0.432, 0.325, 0.16, 0, 0, side * 0.32);
      paint(ball, red, side * 0.411, 1.952, 1.098, 0.147, 0.235, 0.067);
      paint(round, black, side * 0.482, 2.126, 1.07, 0.65, 0.152, 0.18, 0, 0, side * 0.4);
      paint(ball, 0xdad0dc, side * 0.242, 1.615, 1.047, 0.718, 0.5, 0.746);
      paint(box, white, side * 0.125, 1.325, 1.277, 0.21, 0.399, 0.141);
      for (const offset of [-1, 1]) {
        paint(box, ink, side * 0.875, 1.63 + offset * 0.12, 1.12, 1.01, 0.043, 0.052, 0, side * 0.22, side * offset * 0.15);
      }
      paint(ball, pink, side * 0.53, 0.194, 0.245, 0.64, 0.39, 0.94);
      paint(ball, coat, side * 0.845, 0.777, 0.396, 0.45, 0.65, 0.863, 0.6);
      paint(ball, pink, side * 0.732, 0.686, 0.727, 0.399, 0.38, 0.44);
    }
    paint(ball, 0xe73f6a, 0, 1.77, 1.431, 0.427, 0.353, 0.29);
    if (rank === 0) {
      for (const side of [-1, 1]) {
        paint(round, steel, side * 0.87, 1.05, 0, 1.05, 0.72, 1.24, 0, 0, side * 0.22);
        paint(round, trim, side * 0.88, 1.06, 0.58, 0.87, 0.46, 0.38);
        for (let i = 0; i < 3; i++) {
          paint(box, ink, side * 0.88 + (i - 1) * 0.22, 1.055, 0.774, 0.105, 0.46, 0.027, 0, 0, 0.48);
        }
      }
      paint(round, steel, 0, 0.71, 0.83, 1.47, 0.42, 0.41);
      paint(round, brass, 0, 0.69, 1.026, 1.12, 0.21, 0.12);
    }
    if (rank === 1) {
      paint(ball, 0x171328, 0, 0.84, -0.82, 2.16, 1.67, 1.13, 0.25);
      paint(ball, 0x9347a8, 0, 0.85, -0.7, 1.84, 1.43, 0.98, 0.25);
      for (const side of [-1, 1]) {
        paint(cone, 0xf6b536, side * 0.72, 1.33, 0.19, 0.79, 0.46, 0.59, 0, 0, -side * 0.83);
        paint(shapes.gem, 0xe782fc, side * 0.42, 1.26, 0.83, 0.19, 0.21, 0.13);
      }
    }
    if (rank === 2) {
      for (const side of [-1, 1]) {
        paint(disc, brass, side * 0.59, 1.02, -0.85, 0.81, 1.6, 0.82);
        paint(disc, trim, side * 0.59, 1.45, -0.85, 0.88, 0.23, 0.88);
        paint(ball, 0x4bc9ef, side * 0.59, 1.84, -0.85, 0.58, 0.29, 0.61);
        pipe([[side * 0.68, 1.66, -0.93], [side * 1.08, 1.37, -0.65],
          [side * 1.12, 1, -0.02], [side * 0.82, 0.83, 0.68]], 0.12, 0xefaa45);
      }
      paint(disc, steel, 0, 0.76, 0.88, 0.63, 0.25, 0.63, halfPi);
      paint(disc, 0x8cd8ff, 0, 0.76, 1.02, 0.5, 0.071, 0.5, halfPi);
      paint(box, ink, 0.068, 0.833, 1.064, 0.052, 0.201, 0.039, 0, 0, -0.82);
    }
    if (royal) {
      paint(bell, trim, 0, 2.69, 0, 1.34, 0.384, 1.24);
      paint(disc, brass, 0, 2.553, 0, 1.24, 0.105, 1.18);
      for (let i = 0; i < 6; i++) {
        const x = Math.sin(i * Math.PI / 3) * 0.5;
        const z = Math.cos(i * Math.PI / 3) * 0.5;
        paint(cone, trim, x, 3.02, z, 0.46, 0.5, 0.46);
        paint(shapes.ball, trim, x, 3.27, z, 0.17, 0.17, 0.17);
      }
      if (rank === 1) {
        if (copy) paint(ball, 0xff7f8c, 0, 3.88, 0.04, 0.65, 0.59, 0.65);
        else paint(shapes.gem, 0x91ffdc, 0, 4.25, 0.04, 0.89, 1.2, 0.85);
      }
      paint(shapes.gem, rank === 2 ? 0x56e5ff : red, 0, 2.796, 0.638, 0.35, 0.43, 0.24);
    } else if (bowler) {
      paint(disc, ink, 0, 2.63, 0.035, 1.38, 0.14, 1.14, 0, 0, -0.15);
      paint(ball, 0x2a3548, 0.035, 2.82, 0.031, 1.06, 0.57, 0.89, 0, 0, -0.15);
      paint(disc, 0x238b90, 0.02, 2.71, 0.031, 1.06, 0.11, 0.91, 0, 0, -0.15);
      paint(round, white, 0, 0.99, 0.78, 0.42, 0.53, 0.16);
      for (const side of [-1, 1]) {
        paint(round, coat, side * 0.61, 0.44, -0.38, 0.67, 0.84, 1.17, 0.24, 0, side * 0.13);
        paint(round, 0x465369, side * 0.27, 0.99, 0.873, 0.157, 0.57, 0.13, 0, 0, -side * 0.40);
        paint(shapes.gem, 0x38beb6, side * 0.146, 1.16, 0.91, 0.285, 0.24, 0.14, 0, 0, -side * 0.25);
      }
      paint(ball, trim, 0, 1.16, 1, 0.14, 0.14, 0.13);
      paint(ball, trim, 0, 0.66, 0.821, 0.11, 0.11, 0.10);
    } else {
      paint(ball, coat, 0, 2.544, 0, 1.44, 0.62, 1.27, 0, 0, 0.16);
      paint(ball, ink, 0, 2.385, 0.65, 1.39, 0.128, 0.82);
    }
    return joint(parent);
  }

  function buildStreetRat(parent) {
    const pebble = shapes.ball;
    paint(pebble, 0x95808d, 0, 0.39, -0.13, 1.03, 0.7, 1.45);
    paint(pebble, 0xb49ba0, 0, 0.44, 0.6, 0.84, 0.67, 0.92);
    paint(pebble, 0xd7bec0, 0, 0.35, 0.94, 0.52, 0.38, 0.56);
    paint(pebble, 0xf14f75, 0, 0.41, 1.2, 0.24, 0.21, 0.18);
    for (const side of [-1, 1]) {
      paint(pebble, 0x91758c, side * 0.34, 0.72, 0.5, 0.43, 0.47, 0.27);
      paint(pebble, 0xf39fb0, side * 0.34, 0.74, 0.595, 0.3, 0.33, 0.16);
      paint(pebble, ink, side * 0.321, 0.49, 0.845, 0.135, 0.168, 0.131);
      paint(pebble, white, side * 0.326, 0.54, 0.887, 0.063, 0.069, 0.052);
    }
    const body = joint(parent);
    pipe([[0, 0.33, 0], [0.17, 0.19, -0.39], [0.48, 0.16, -0.72],
      [0.51, 0.23, -1.03], [0.35, 0.31, -1.2]], 0.061, 0xec96a5);
    const tail = joint(parent);
    return { body, tail };
  }

  return { buildBaron, buildDuck, buildRat, buildStreetRat };
}
